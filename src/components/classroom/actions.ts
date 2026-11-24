"use server";

import { getUserId } from "@/lib/auth/dal";
import { getClassroom } from "@/lib/classroom";
import { checkFeedback } from "@/lib/classroom-rules";
import { createAdminClient } from "@/lib/supabase/admin";

/** The learner's rating after class. Only the learner on the booking can send it; only the teacher sees it. */
export async function sendClassFeedback(bookingId: string, input: { rating: number; tags: string[] }): Promise<{ ok: true } | { error: string }> {
  const { userId } = await getUserId();
  if (!userId) return { error: "Please log in again." };
  const room = await getClassroom(bookingId, userId);
  if (!room || room.role !== "learner") return { error: "This class isn't yours." };
  if (room.state === "early" || room.state === "cancelled") return { error: "You can rate this class once it has happened." };
  const checked = checkFeedback(input ?? {});
  if ("error" in checked) return checked;
  const { error } = await createAdminClient()
    .from("class_feedback")
    .upsert({ booking_id: bookingId, learner_id: room.learner.id, teacher_id: room.teacher.id, rating: checked.rating, tags: checked.tags });
  if (error) return { error: "Couldn't send your feedback. Please try again." };
  return { ok: true };
}
