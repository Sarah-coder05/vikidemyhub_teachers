"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { reconcilePaystack } from "@/lib/payments";

/** Suspend or un-suspend a teacher. The database function checks the admin role again. */
export async function setTeacherSuspended(formData: FormData) {
  const { supabase } = await requireAdmin("/admin/teachers");
  const teacherId = String(formData.get("teacherId") ?? "");
  const suspend = formData.get("suspend") === "1";
  const { error } = await supabase.rpc("admin_set_teacher_suspended", { p_teacher_id: teacherId, p_suspended: suspend });
  if (error) console.error("Suspend teacher failed", error.message);
  revalidatePath("/admin/teachers");
}

export type AdjustState = { ok: true; message: string } | { ok: false; error: string } | undefined;

/** Add or remove a learner's class credits by hand, with a required reason (saved with the admin's name). */
export async function adjustCredits(_prev: AdjustState, formData: FormData): Promise<AdjustState> {
  const { supabase } = await requireAdmin("/admin/learners");
  const studentId = String(formData.get("studentId") ?? "");
  const teacherId = String(formData.get("teacherId") ?? "");
  const direction = formData.get("direction") === "remove" ? -1 : 1;
  const amount = Number(formData.get("amount"));
  const reason = String(formData.get("reason") ?? "").trim();
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) return { ok: false, error: "Enter a whole number of class credits, from 1 to 100." };
  if (reason.length < 3) return { ok: false, error: "Please give a reason. It's saved in the credit history." };

  const { data: left, error } = await supabase.rpc("admin_adjust_credits", {
    p_student_id: studentId,
    p_teacher_id: teacherId,
    p_change: direction * amount,
    p_reason: reason,
  });
  if (error) {
    if (error.hint === "balance") return { ok: false, error: "There aren't that many unused class credits to remove. Booked class credits can't be removed." };
    return { ok: false, error: error.message || "That didn't work. Please try again." };
  }
  revalidatePath("/admin/learners");
  const n = `${amount} ${amount === 1 ? "class credit" : "class credits"}`;
  return { ok: true, message: `${direction > 0 ? "Added" : "Removed"} ${n}. ${left} left.` };
}

/** "Check Paystack now": runs the same reconciliation as the 15-minute job and logs it. */
export async function checkPaystackNow() {
  await requireAdmin("/admin/reconciliation");
  await reconcilePaystack("admin");
  revalidatePath("/admin/reconciliation");
  revalidatePath("/admin/payments");
}
