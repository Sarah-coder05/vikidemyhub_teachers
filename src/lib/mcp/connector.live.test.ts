/**
 * Live connector tests: the real /mcp handler, real Supabase tokens, real row-level security.
 * Off by default (they need the network and the service key). Run with:
 *   MCP_LIVE_TEST=1 npx tsx --test src/lib/mcp/connector.live.test.ts
 * Uses the test teacher Ada (ikesarah5+teacher@gmail.com) and a throwaway second teacher created and deleted here.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";
import { createMcpHandler, withMcpAuth } from "mcp-handler";

const LIVE = process.env.MCP_LIVE_TEST === "1";

function loadEnv() {
  for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const ADA = "ikesarah5+teacher@gmail.com";
const OTHER = `ikesarah5+mcp-test-${Date.now()}@gmail.com`;

describe("Claude/ChatGPT connector (live)", { skip: !LIVE && "set MCP_LIVE_TEST=1" }, () => {
  let url: string, service: string, anon: string;
  let handler: (req: Request) => Promise<Response>;
  let adaToken: string, otherToken: string, otherId: string, graceId: string;

  const admin = (path: string, init: RequestInit = {}) =>
    fetch(`${url}/auth/v1${path}`, { ...init, headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });

  async function tokenFor(email: string) {
    const link = await (await admin("/admin/generate_link", { method: "POST", body: JSON.stringify({ type: "magiclink", email }) })).json();
    const hash = link.hashed_token ?? link.properties?.hashed_token;
    const r = await fetch(`${url}/auth/v1/verify`, { method: "POST", headers: { apikey: anon, "Content-Type": "application/json" }, body: JSON.stringify({ type: "magiclink", token_hash: hash }) });
    const s = await r.json();
    assert.ok(s.access_token, `no token for ${email}: ${r.status}`);
    return s.access_token as string;
  }

  /** One JSON-RPC call through the real handler; answers come back as SSE or JSON. */
  async function rpc(token: string | null, method: string, params: unknown) {
    const res = await handler(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
    const body = await res.text();
    const json = body.includes("data:") ? body.split("\n").find((l) => l.startsWith("data:"))!.slice(5) : body;
    return { status: res.status, json: json ? JSON.parse(json) : null };
  }

  async function call(token: string, name: string, args: Record<string, unknown> = {}) {
    const { json } = await rpc(token, "tools/call", { name, arguments: args });
    assert.ok(json?.result, `${name}: ${JSON.stringify(json).slice(0, 300)}`);
    return { text: json.result.content.map((c: { text: string }) => c.text).join("\n") as string, isError: Boolean(json.result.isError) };
  }

  before(async () => {
    loadEnv();
    url = process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "");
    service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const { verifySupabaseToken } = await import("./auth");
    const { MCP_INSTRUCTIONS, registerTools } = await import("./tools");
    handler = withMcpAuth(createMcpHandler(registerTools, { serverInfo: { name: "test", version: "1" }, instructions: MCP_INSTRUCTIONS }), verifySupabaseToken, {
      required: true,
      resourceUrl: "https://teachers.vikidemyhub.com",
      resourceMetadataPath: "/.well-known/oauth-protected-resource/mcp",
    });

    const created = await (await admin("/admin/users", { method: "POST", body: JSON.stringify({ email: OTHER, email_confirm: true, user_metadata: { full_name: "Connector Test (delete me)" } }) })).json();
    otherId = created.id;
    assert.ok(otherId, "could not create the second teacher");
    [adaToken, otherToken] = await Promise.all([tokenFor(ADA), tokenFor(OTHER)]);

    const rows = await (await fetch(`${url}/rest/v1/students?select=id&first_name=eq.Grace&username=not.is.null`, { headers: { apikey: service, Authorization: `Bearer ${service}` } })).json();
    graceId = rows[0]?.id;
    assert.ok(graceId, "test student Grace not found");
  });

  after(async () => {
    if (otherId) await admin(`/admin/users/${otherId}`, { method: "DELETE" });
  });

  it("refuses requests without a token (401, pointing at the sign-in metadata)", async () => {
    const res = await handler(new Request("http://localhost/mcp", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: "{}" }));
    assert.equal(res.status, 401);
    assert.match(res.headers.get("www-authenticate") ?? "", /oauth-protected-resource\/mcp/);
  });

  it("lists every tool, old and new", async () => {
    const { json } = await rpc(adaToken, "tools/list", {});
    const names = json.result.tools.map((t: { name: string }) => t.name).sort();
    for (const n of ["get_my_schedule", "list_my_students", "get_earnings", "list_class_requests", "respond_to_class_request", "get_my_reviews", "get_booking_link", "get_work_to_mark", "list_assignments", "get_assessment_results", "get_unread_messages", "get_student_overview"]) {
      assert.ok(names.includes(n), `missing ${n}`);
    }
  });

  it("the existing tools still answer for Ada", async () => {
    for (const name of ["get_my_schedule", "list_my_students", "get_earnings", "list_class_requests", "get_my_reviews"]) {
      const r = await call(adaToken, name);
      assert.equal(r.isError, false, `${name}: ${r.text}`);
    }
  });

  it("get_work_to_mark", async () => {
    const r = await call(adaToken, "get_work_to_mark");
    assert.equal(r.isError, false, r.text);
    assert.match(r.text, /to mark|Nothing is waiting/);
    assert.match(r.text, /not handed in yet|Every assignment/);
  });

  it("list_assignments, all and for one student", async () => {
    const all = await call(adaToken, "list_assignments");
    assert.equal(all.isError, false, all.text);
    assert.match(all.text, /Grace/);
    assert.match(all.text, /8\/10/); // the marked test assignment
    const one = await call(adaToken, "list_assignments", { student: graceId });
    assert.equal(one.isError, false, one.text);
    assert.match(one.text, /for Grace/);
  });

  it("get_assessment_results by assessment, by student, and the list", async () => {
    const list = await call(adaToken, "get_assessment_results");
    assert.match(list.text, /Fractions check/);
    const one = await call(adaToken, "get_assessment_results", { assessment: "Fractions check" });
    assert.equal(one.isError, false, one.text);
    assert.match(one.text, /"Fractions check"/);
    const byStudent = await call(adaToken, "get_assessment_results", { student: graceId });
    assert.equal(byStudent.isError, false, byStudent.text);
  });

  it("get_unread_messages", async () => {
    const r = await call(adaToken, "get_unread_messages");
    assert.equal(r.isError, false, r.text);
    assert.match(r.text, /unread/i);
  });

  it("get_student_overview", async () => {
    const r = await call(adaToken, "get_student_overview", { student: graceId });
    assert.equal(r.isError, false, r.text);
    for (const part of ["Class credits", "Next class", "Last class", "Assignments", "Latest assessment", "Unread messages"]) assert.match(r.text, new RegExp(part));
  });

  it("a teacher can't see another teacher's data", async () => {
    const outputs: string[] = [];
    for (const [name, args] of [
      ["get_my_schedule", {}],
      ["list_my_students", {}],
      ["get_earnings", {}],
      ["list_class_requests", { status: "all" }],
      ["get_my_reviews", {}],
      ["get_work_to_mark", {}],
      ["list_assignments", {}],
      ["get_assessment_results", {}],
      ["get_assessment_results", { assessment: "Fractions check" }],
      ["get_unread_messages", {}],
    ] as const) {
      outputs.push((await call(otherToken, name, args)).text);
    }
    const joined = outputs.join("\n");
    assert.doesNotMatch(joined, /Grace|David|Fractions|Edge work|Ada/);

    // Naming Ada's student, by name or by id, finds nothing.
    for (const student of ["Grace", graceId]) {
      for (const name of ["get_student_overview", "list_assignments", "get_assessment_results"]) {
        const r = await call(otherToken, name, { student });
        assert.equal(r.isError, true, `${name}(${student}) should fail: ${r.text}`);
        assert.doesNotMatch(r.text, /David|Fractions|credits to book/);
      }
    }
  });
});
