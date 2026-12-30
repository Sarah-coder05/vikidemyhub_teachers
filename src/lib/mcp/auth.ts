import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuthInfo } from "@modelcontextprotocol/server";

/**
 * Token checks for the Claude/ChatGPT connector (/mcp). Supabase Auth runs as the OAuth 2.1 server and issues
 * ordinary user tokens; every tool query runs as that user, so row-level security limits a tutor to their own rows.
 * No "server-only" import: the connector tests load this file directly.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const SUPABASE_URL = () => requireEnv("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
const SUPABASE_KEY = () => requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

/** Issuer of the OAuth tokens: Supabase Auth acting as an OAuth 2.1 server. */
export const AUTH_ISSUER = () => `${SUPABASE_URL()}/auth/v1`;

const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** A client that acts as the signed-in tutor (every query goes through RLS). */
export function clientForToken(token: string): SupabaseClient {
  return createClient(SUPABASE_URL(), SUPABASE_KEY(), {
    auth: noSession,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

/** For logs when a token is refused: a few claims, never the token or signature. */
function describeToken(token: string) {
  try {
    const [h, p] = token.split(".");
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    const c = JSON.parse(Buffer.from(p, "base64url").toString());
    return JSON.stringify({
      alg: header.alg,
      role: c.role,
      iss: c.iss,
      client_id: c.client_id ? "present" : "missing",
      exp_in_s: typeof c.exp === "number" ? c.exp - Math.floor(Date.now() / 1000) : null,
    });
  } catch {
    return `not a JWT (${token.split(".").length} parts)`;
  }
}

/**
 * Checks the bearer token Claude / ChatGPT sends. Undefined for anything that isn't a valid, signed-in user token;
 * the connector then answers 401 and the client starts the OAuth sign-in.
 */
export async function verifySupabaseToken(_req: Request, bearerToken?: string): Promise<AuthInfo | undefined> {
  if (!bearerToken) return undefined;
  const anon = createClient(SUPABASE_URL(), SUPABASE_KEY(), { auth: noSession });
  const { data, error } = await anon.auth.getClaims(bearerToken);
  if (error || !data?.claims) {
    console.warn("[mcp] token rejected:", error?.name, error?.message, describeToken(bearerToken));
    return undefined;
  }
  const claims = data.claims as Record<string, unknown>;
  if (claims.role !== "authenticated" || typeof claims.sub !== "string") {
    console.warn("[mcp] token rejected: not a signed-in user", describeToken(bearerToken));
    return undefined;
  }
  // The signature alone stays valid for up to an hour; also ask Supabase whether the sign-in still exists,
  // so "Disconnect" in Settings (or signing out everywhere) takes effect straight away.
  const { error: liveError } = await anon.auth.getUser(bearerToken);
  if (liveError) {
    console.warn("[mcp] token rejected: sign-in ended or app disconnected", liveError.code ?? liveError.message);
    return undefined;
  }
  const scope = typeof claims.scope === "string" ? claims.scope : "";
  return {
    token: bearerToken,
    clientId: typeof claims.client_id === "string" ? claims.client_id : "unknown",
    scopes: scope ? scope.split(" ") : [],
    expiresAt: typeof claims.exp === "number" ? claims.exp : undefined,
    extra: { userId: claims.sub },
  };
}
