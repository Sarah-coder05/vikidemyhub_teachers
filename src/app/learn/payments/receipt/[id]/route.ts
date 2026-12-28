import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { PdfPage } from "@/lib/pdf";
import { nairaFromKobo } from "@/lib/pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { methodLabel } from "@/lib/payment-method";
import { siteConfig } from "@/lib/site-config";
import { publicOrigin } from "@/lib/public-origin";

/** A PDF receipt for one of the signed-in learner's own payments. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, userId } = await getUserId();
  if (!userId) return NextResponse.redirect(new URL("/login", publicOrigin(request)));
  const { id } = await params;
  // RLS: a learner only sees their own payments.
  const { data: p } = await supabase.from("payments").select("*").eq("id", id).eq("learner_id", userId).eq("status", "success").maybeSingle();
  if (!p) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { data: teacher } = p.teacher_id
    ? await createAdminClient().from("teachers").select("full_name").eq("id", p.teacher_id).maybeSingle()
    : { data: null };

  const paid = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" }).format(
    new Date(p.paid_at ?? p.created_at),
  );
  const page = new PdfPage();
  const L = 56;
  const R = page.width - 56;
  const teal: [number, number, number] = [0.067, 0.502, 0.624];
  const muted: [number, number, number] = [0.29, 0.333, 0.396];

  page.text(L, 70, "Vikidemy Hub", { size: 16, bold: true });
  page.text(L, 86, "TEACHERS", { size: 9, bold: true, color: teal });
  page.text(R, 70, "Payment receipt", { size: 16, bold: true, align: "right" });
  page.text(R, 86, `Reference ${p.reference}`, { size: 9, color: muted, align: "right" });
  page.line(L, 104, R, 104);

  const rows: [string, string][] = [
    ["Paid by", `${p.payer_name ?? ""}${p.payer_name ? " - " : ""}${p.payer_email}`],
    ["Learner", p.student_name],
    ["Purchase", `${p.credits} class credits - 1 class credit = 1 hour of class`],
    ["Teacher", teacher?.full_name ?? "Your teacher"],
    ["Bundle", `${p.credits} class credits${p.subjects?.length ? ` - ${p.subjects.join(", ")}` : ""}`],
    ["Date", `${paid} (Lagos time)`],
    ["Paid with", methodLabel(p.channel, p.card_last4).replace("••••", "ending") || "Paystack"],
    ["Reference", p.reference],
  ];
  let y = 140;
  for (const [label, value] of rows) {
    page.text(L, y, label, { size: 11, color: muted });
    page.text(L + 130, y, value, { size: 11 });
    y += 26;
  }
  page.rect(L, y, R - L, 54, [0.976, 0.98, 0.984]);
  page.text(L + 16, y + 33, "Total paid", { size: 13, bold: true });
  page.text(R - 16, y + 34, nairaFromKobo(p.amount_kobo), { size: 18, bold: true, color: teal, align: "right" });
  y += 92;

  const notes = [
    "All payments for class credits are final and non-refundable. Class credits never expire while the",
    "teacher's account is open, and unused class credits can move to another child on your account.",
    `Charged twice by mistake? Email ${siteConfig.contactEmail} and we'll fix it through Paystack.`,
  ];
  notes.forEach((n, i) => page.text(L, y + i * 16, n, { size: 10, color: muted }));
  page.line(L, 780, R, 780);
  page.text(L, 800, "Vikidemy Teachers - teachers.vikidemyhub.com - Payments processed securely by Paystack", { size: 9, color: muted });

  return new NextResponse(Buffer.from(page.toBytes()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="vikidemy-receipt-${p.reference}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
