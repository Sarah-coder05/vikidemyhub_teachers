import { NextResponse, type NextRequest } from "next/server";
import { csvCell, loadAdminPayments, readPaymentFilters, requireAdmin } from "@/lib/admin";

/** CSV of the payments on screen (same filters). Admins only; amounts in naira. */
export async function GET(request: NextRequest) {
  const { supabase } = await requireAdmin("/admin/payments");
  const f = readPaymentFilters(Object.fromEntries(request.nextUrl.searchParams));
  const { list } = await loadAdminPayments(supabase, f);
  const naira = (k: number) => (k / 100).toFixed(2);
  const header = ["Date (UTC)", "Learner", "Payer", "Payer email", "Teacher", "Class credits", "Amount paid (NGN)", "Paystack fee (NGN)", "Vikidemy 5% (NGN)", "Teacher's share (NGN)", "Reference", "Status", "Mode", "Trial, no fee", "Class credits added"];
  const lines = [
    header,
    ...list.map((p) => [p.date, p.learner, p.payer, p.payerEmail, p.teacher, p.credits, naira(p.paidKobo), naira(p.paystackFeeKobo), naira(p.vikidemyKobo), naira(p.teacherShareKobo), p.reference, p.status, p.mode, p.trial ? "yes" : "no", p.creditsAdded ? "yes" : "no"]),
  ].map((row) => row.map((c) => csvCell(c)).join(","));
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vikidemy-teachers-payments-${f.from}-to-${f.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
