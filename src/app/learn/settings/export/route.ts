import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/lib/auth/dal";
import { publicOrigin } from "@/lib/public-origin";

/** "Download my data": the account, its learners, classes, class credit history and payments, as JSON. */
export async function GET(request: NextRequest) {
  const { supabase, userId } = await getUserId();
  if (!userId) return NextResponse.redirect(new URL("/login", publicOrigin(request)));
  // The parent downloads the family's data; a child signed in as themselves has no account of their own to download.
  const { data: isParent } = await supabase.from("learners").select("id").eq("id", userId).maybeSingle();
  if (!isParent) return NextResponse.redirect(new URL("/learn", publicOrigin(request)));
  // RLS limits every query to this account's own rows.
  const [account, learners, bookings, ledger, balances, payments] = await Promise.all([
    supabase.from("learners").select("*").eq("id", userId).maybeSingle(),
    supabase.from("students").select("*").eq("learner_id", userId),
    supabase.from("bookings").select("id, student_id, teacher_id, starts_at, ends_at, status, cancelled_by, cancelled_at, credit_returned, cancel_message, created_at").eq("learner_id", userId),
    supabase.from("credit_ledger").select("*"),
    supabase.from("credit_balances").select("*"),
    supabase
      .from("payments")
      .select("reference, student_name, payer_name, payer_email, credits, subjects, amount_kobo, status, channel, card_last4, paid_at, created_at")
      .eq("learner_id", userId),
  ]);
  const body = JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      note: "Your Vikidemy Teachers data. Amounts are in kobo (₦1 = 100 kobo). Session logs will be included once teachers can share them.",
      account: account.data,
      learners: learners.data ?? [],
      classes: bookings.data ?? [],
      credit_history: ledger.data ?? [],
      credits: balances.data ?? [],
      payments: payments.data ?? [],
    },
    null,
    2,
  );
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="vikidemy-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
