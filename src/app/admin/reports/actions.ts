"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/chat";
import { createAdminClient } from "@/lib/supabase/admin";

/** Marks a chat report as dealt with (or opens it again). The chat itself never changes. */
export async function setReportStatus(reportId: string, status: "open" | "closed") {
  await requireAdmin("/admin/reports");
  if (!isUuid(reportId) || (status !== "open" && status !== "closed")) return { ok: false as const, error: "Something didn't look right." };
  const { error } = await createAdminClient()
    .from("chat_reports")
    .update({ status, closed_at: status === "closed" ? new Date().toISOString() : null })
    .eq("id", reportId);
  if (error) return { ok: false as const, error: "We couldn't save that." };
  revalidatePath("/admin/reports");
  revalidatePath(`/admin/reports/${reportId}`);
  return { ok: true as const };
}
