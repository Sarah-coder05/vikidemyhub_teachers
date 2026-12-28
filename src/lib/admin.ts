import "server-only";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Payment, PaymentStatus } from "@/types/database";
import { connection } from "next/server";

/**
 * The admin area. Every read here uses the admin's own session, so the database's RLS decides what
 * comes back: only accounts in public.admins (granted by migration, never from the app) see all rows.
 * Anyone else gets a 404, as if the page didn't exist.
 */
export async function requireAdmin(path = "/admin") {
  // Per-person pages: render at request time, never while prerendering.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect(`/login?next=${encodeURIComponent(path)}`);
  const { data: row } = await supabase.from("admins").select("full_name").eq("user_id", userId).maybeSingle();
  if (!row) notFound();
  return { supabase, userId, name: row.full_name };
}

type Db = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

/** Business dates are Lagos dates. */
export const ADMIN_ZONE = "Africa/Lagos";
const LAGOS_OFFSET = "+01:00"; // Nigeria has no daylight saving.

export const STATUSES: PaymentStatus[] = ["success", "pending", "failed", "reversed", "abandoned"];

export type PaymentFilters = { from: string; to: string; teacher: string; status: PaymentStatus | ""; test: boolean };

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function lagosToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ADMIN_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Reads ?from=&to=&teacher=&status=&test=1. Defaults to the last 30 days, live payments, any status. */
export function readPaymentFilters(sp: Record<string, string | string[] | undefined>): PaymentFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = lagosToday();
  const monthAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10);
  const status = one("status") as PaymentStatus;
  const teacher = one("teacher");
  return {
    from: isDate(one("from")) ? one("from") : monthAgo,
    to: isDate(one("to")) ? one("to") : today,
    teacher: /^[0-9a-f-]{36}$/i.test(teacher) ? teacher : "",
    status: STATUSES.includes(status) ? status : "",
    test: one("test") === "1",
  };
}

export function filtersToQuery(f: PaymentFilters) {
  const q = new URLSearchParams({ from: f.from, to: f.to });
  if (f.teacher) q.set("teacher", f.teacher);
  if (f.status) q.set("status", f.status);
  if (f.test) q.set("test", "1");
  return q.toString();
}

export type AdminPayment = {
  id: string;
  date: string;
  learner: string;
  payer: string;
  payerEmail: string;
  teacherId: string | null;
  teacher: string;
  credits: number;
  paidKobo: number;
  paystackFeeKobo: number;
  vikidemyKobo: number;
  teacherShareKobo: number;
  reference: string;
  status: PaymentStatus;
  mode: "test" | "live";
  /** Made during the teacher's free month: no Vikidemy fee. */
  trial: boolean;
  creditsAdded: boolean;
};

export const PAYMENT_ROW_LIMIT = 1000;

/** Teachers payments for the filters, newest first, with totals (successful payments only). */
export async function loadAdminPayments(supabase: Db, f: PaymentFilters) {
  let q = supabase
    .from("payments")
    .select("*")
    .gte("created_at", `${f.from}T00:00:00${LAGOS_OFFSET}`)
    .lt("created_at", new Date(Date.parse(`${f.to}T00:00:00${LAGOS_OFFSET}`) + 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(PAYMENT_ROW_LIMIT);
  if (!f.test) q = q.eq("paystack_mode", "live");
  if (f.teacher) q = q.eq("teacher_id", f.teacher);
  if (f.status) q = q.eq("status", f.status);
  const { data: payments, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (payments ?? []) as Payment[];

  const teacherIds = [...new Set(rows.map((p) => p.teacher_id).filter((v): v is string => Boolean(v)))];
  const ids = rows.map((p) => p.id);
  const [{ data: teachers }, { data: added }] = await Promise.all([
    teacherIds.length ? supabase.from("teachers").select("id, full_name").in("id", teacherIds) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("credit_ledger").select("payment_id").eq("reason", "bought").in("payment_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const teacherName = new Map((teachers ?? []).map((t) => [t.id, t.full_name ?? "—"]));
  const addedSet = new Set((added ?? []).map((a) => a.payment_id));

  const list: AdminPayment[] = rows.map((p) => ({
    id: p.id,
    date: p.paid_at ?? p.created_at,
    learner: p.student_name,
    payer: p.payer_name ?? "—",
    payerEmail: p.payer_email,
    teacherId: p.teacher_id,
    teacher: p.teacher_id ? (teacherName.get(p.teacher_id) ?? "—") : "Deleted teacher",
    credits: p.credits,
    paidKobo: p.amount_kobo,
    paystackFeeKobo: p.paystack_fee_kobo,
    vikidemyKobo: p.vikidemy_fee_kobo,
    // What actually settles to the teacher: Paystack's fee comes out of their side (bearer: subaccount).
    teacherShareKobo: p.amount_kobo - p.vikidemy_fee_kobo - p.paystack_fee_kobo,
    reference: p.reference,
    status: p.status,
    mode: p.paystack_mode,
    trial: p.trial,
    creditsAdded: addedSet.has(p.id),
  }));

  const ok = list.filter((p) => p.status === "success");
  const totals = {
    count: ok.length,
    paidKobo: ok.reduce((s, p) => s + p.paidKobo, 0),
    vikidemyKobo: ok.reduce((s, p) => s + p.vikidemyKobo, 0),
    teachersKobo: ok.reduce((s, p) => s + p.teacherShareKobo, 0),
    paystackFeeKobo: ok.reduce((s, p) => s + p.paystackFeeKobo, 0),
    trialCount: ok.filter((p) => p.trial).length,
  };
  return { list, totals, truncated: rows.length === PAYMENT_ROW_LIMIT };
}

/** "6 Dec 2026, 4:05 pm" in Lagos time. */
export function adminDateTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ADMIN_ZONE, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export function koboToNaira(kobo: number) {
  return `₦${(kobo / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** One CSV cell, quoted when needed, and never read as a formula by spreadsheets. */
export function csvCell(v: string | number) {
  if (typeof v === "number") return String(v);
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
