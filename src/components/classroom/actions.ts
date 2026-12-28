"use server";

import { updateTag } from "next/cache";
import { getUserId } from "@/lib/auth/dal";
import { getClassroom } from "@/lib/classroom";
import { checkFeedback } from "@/lib/classroom-rules";
import { profileTag } from "@/lib/profile";
import { cleanReview, reviewerName } from "@/lib/reviews";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The learner's rating and optional written review after class. Only the learner on the booking can send it.
 * Stars and review appear on the teacher's profile with the learner's first name; the tags stay private to the teacher.
 */
export async function sendClassFeedback(
  bookingId: string,
  input: { rating: number; tags: string[]; review?: string },
): Promise<{ ok: true } | { error: string }> {
  const { userId } = await getUserId();
  if (!userId) return { error: "Please log in again." };
  const room = await getClassroom(bookingId, userId);
  if (!room || room.role !== "learner") return { error: "This class isn't yours." };
  // Ratings come from the parent (or an adult learner), not a child signed in as themselves.
  if (room.isChild) return { error: "Only your parent can rate classes." };
  if (room.state === "early" || room.state === "cancelled") return { error: "You can rate this class once it has happened." };
  const checked = checkFeedback(input ?? {});
  if ("error" in checked) return checked;
  const review = cleanReview(input?.review);
  if ("error" in review) return review;

  const { error } = await createAdminClient()
    .from("class_feedback")
    .upsert({
      booking_id: bookingId,
      learner_id: room.learner.id,
      teacher_id: room.teacher.id,
      rating: checked.rating,
      tags: checked.tags,
      review: review.review,
      is_public: true,
      reviewer_name: reviewerName(room.learner.firstName, room.student.isSelf),
    });
  if (error) return { error: "Couldn't send your feedback. Please try again." };
  if (room.teacher.slug) updateTag(profileTag(room.teacher.slug));
  return { ok: true };
}
