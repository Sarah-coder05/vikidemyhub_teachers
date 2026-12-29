// Compile-time check that the hand-written types in ./database.ts match the real database.
// The column lists below come from Supabase's generated types (generate_typescript_types, 17 Nov 2026,
// after the classes → credits rename). If a column is added, removed or renamed in one place but not
// the other, `npx tsc` fails here. Update both when the schema changes.

import type { Database } from "./database";

type Tables = Database["public"]["Tables"];
type Cols<T extends keyof Tables> = keyof Tables[T]["Row"];

/** True only when A and B are exactly the same set of keys. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Expect<T extends true> = T;

type Generated = {
  bookings:
    | "cancel_message" | "cancelled_at" | "cancelled_by" | "created_at" | "credit_returned" | "day_before_sent_at" | "ends_at" | "id"
    | "learner_id" | "reminder_sent_at" | "rescheduled_at" | "starts_at" | "status" | "student_id" | "teacher_id" | "updated_at";
  class_attendance: "at" | "booking_id" | "event" | "id" | "role" | "user_id";
  class_feedback:
    | "booking_id" | "created_at" | "hidden_at" | "is_public" | "learner_id" | "rating" | "report_reason" | "reported_at" | "review"
    | "reviewer_name" | "tags" | "teacher_id";
  class_requests: "consent_at" | "created_at" | "email" | "id" | "level" | "message" | "name" | "status" | "subject" | "teacher_id";
  credit_balances: "credits_purchased" | "credits_used" | "low_warned_at_purchased" | "student_id" | "teacher_id" | "updated_at";
  admins: "created_at" | "full_name" | "user_id";
  credit_ledger:
    | "admin_name" | "booking_ids" | "change" | "created_at" | "id" | "note" | "other_student_id" | "payment_id" | "reason" | "student_id"
    | "teacher_id";
  reconciliation_runs: "added" | "checked" | "details" | "error" | "errors" | "finished_at" | "id" | "skipped" | "started_at" | "trigger";
  learners:
    | "created_at" | "cross_border_consent_at" | "email" | "email_child_messages" | "email_child_schoolwork" | "email_day_before" | "email_hour_before" | "email_messages" | "email_running_low" | "email_schoolwork" | "email_summaries"
    | "full_name" | "id" | "marketing_opt_in" | "marketing_opt_in_at" | "phone" | "privacy_version" | "save_data_default" | "terms_accepted_at"
    | "terms_version" | "timezone" | "updated_at";
  payments:
    | "amount_kobo" | "card_last4" | "card_type" | "channel" | "created_at" | "credits" | "discount_percent" | "id" | "last_checked_at"
    | "learner_id" | "paid_at" | "payer_email" | "payer_name" | "paystack_fee_kobo" | "paystack_mode" | "paystack_subaccount_code"
    | "paystack_transaction_id" | "reference" | "refund_terms_accepted_at" | "house_rules_snapshot" | "status" | "student_id" | "student_name" | "subjects"
    | "teacher_id" | "teacher_share_kobo" | "trial" | "updated_at" | "vikidemy_fee_kobo";
  assessments:
    | "created_at" | "id" | "kind" | "pdf_name" | "pdf_path" | "question_count" | "reveal" | "teacher_id" | "time_limit_minutes" | "title" | "use_as";
  assessment_questions: "assessment_id" | "correct_index" | "explanation" | "id" | "image_path" | "marks" | "options" | "position" | "text";
  assessment_recipients:
    | "answers" | "assessment_id" | "attempt" | "created_at" | "id" | "released_at" | "retake_allowed" | "score" | "score_updated_at" | "started_at"
    | "student_id" | "submitted_at" | "total";
  assignments:
    | "allow_files" | "allow_text" | "created_at" | "due_at" | "id" | "instructions" | "score_out_of" | "teacher_id" | "title" | "worksheet_name"
    | "worksheet_path" | "worksheet_type";
  assignment_recipients:
    | "assignment_id" | "comment" | "created_at" | "handed_in_at" | "id" | "late" | "marked_at" | "note" | "reminder_sent_at" | "score"
    | "score_updated_at" | "status" | "student_id" | "text_answer";
  assignment_files: "id" | "name" | "path" | "recipient_id" | "size" | "type" | "uploaded_at";
  conversations: "closed_at" | "created_at" | "id" | "last_message_at" | "student_id" | "student_name" | "teacher_id" | "teacher_name";
  messages:
    | "attachment_name" | "attachment_path" | "attachment_size" | "attachment_type" | "body" | "conversation_id" | "created_at" | "event"
    | "event_starts_at" | "id" | "sender_role" | "sender_user_id";
  message_reads: "conversation_id" | "last_read_at" | "user_id";
  message_emails: "conversation_id" | "last_sent_at" | "user_id";
  push_subscriptions: "auth" | "created_at" | "endpoint" | "last_used_at" | "p256dh" | "user_agent" | "user_id";
  chat_reports: "closed_at" | "conversation_id" | "created_at" | "id" | "note" | "reason" | "reporter_role" | "reporter_user_id" | "status";
  students: "age" | "created_at" | "first_name" | "guardian_consent_at" | "id" | "is_self" | "last_name" | "learner_id" | "level" | "subject" | "user_id" | "username" | "email_messages";
  teacher_availability: "book_ahead_weeks" | "break_minutes" | "created_at" | "days_off" | "min_notice_hours" | "teacher_id" | "updated_at" | "weekly";
  teacher_bundles: "credits" | "discount_percent" | "enabled" | "teacher_id" | "updated_at";
  teacher_house_rules: "created_at" | "id" | "kind" | "position" | "teacher_id" | "text";
  teacher_student_notes: "body" | "student_id" | "teacher_id" | "updated_at";
  test_call_stats: "created_at" | "id" | "kbps_in" | "kbps_out" | "loss_pct" | "mb_total" | "network" | "quality" | "room" | "rtt_ms" | "user_id";
};

type GeneratedFunctions =
  | "accept_terms" | "admin_adjust_credits" | "assessment_role" | "assignment_role" | "chat_overview" | "chat_role" | "ensure_conversation" | "admin_set_teacher_suspended" | "book_classes" | "cancel_booking" | "check_reminders_secret" | "confirm_payment"
  | "is_admin" | "is_my_student" | "is_teachers_student" | "is_valid_legal_version" | "move_credits" | "purge_closed_chats" | "replace_house_rules" | "reschedule_booking" | "return_credits_for_teacher_absences" | "teacher_student_payers" | "valid_grades";

export type SchemaChecks = [
  Expect<Same<Cols<"bookings">, Generated["bookings"]>>,
  Expect<Same<Cols<"class_attendance">, Generated["class_attendance"]>>,
  Expect<Same<Cols<"class_feedback">, Generated["class_feedback"]>>,
  Expect<Same<Cols<"class_requests">, Generated["class_requests"]>>,
  Expect<Same<Cols<"credit_balances">, Generated["credit_balances"]>>,
  Expect<Same<Cols<"credit_ledger">, Generated["credit_ledger"]>>,
  Expect<Same<Cols<"admins">, Generated["admins"]>>,
  Expect<Same<Cols<"reconciliation_runs">, Generated["reconciliation_runs"]>>,
  Expect<Same<Cols<"learners">, Generated["learners"]>>,
  Expect<Same<Cols<"payments">, Generated["payments"]>>,
  Expect<Same<Cols<"students">, Generated["students"]>>,
  Expect<Same<Cols<"conversations">, Generated["conversations"]>>,
  Expect<Same<Cols<"assignments">, Generated["assignments"]>>,
  Expect<Same<Cols<"assessments">, Generated["assessments"]>>,
  Expect<Same<Cols<"assessment_questions">, Generated["assessment_questions"]>>,
  Expect<Same<Cols<"assessment_recipients">, Generated["assessment_recipients"]>>,
  Expect<Same<Cols<"assignment_recipients">, Generated["assignment_recipients"]>>,
  Expect<Same<Cols<"assignment_files">, Generated["assignment_files"]>>,
  Expect<Same<Cols<"messages">, Generated["messages"]>>,
  Expect<Same<Cols<"message_reads">, Generated["message_reads"]>>,
  Expect<Same<Cols<"message_emails">, Generated["message_emails"]>>,
  Expect<Same<Cols<"push_subscriptions">, Generated["push_subscriptions"]>>,
  Expect<Same<Cols<"chat_reports">, Generated["chat_reports"]>>,
  Expect<Same<Cols<"teacher_availability">, Generated["teacher_availability"]>>,
  Expect<Same<Cols<"teacher_bundles">, Generated["teacher_bundles"]>>,
  Expect<Same<Cols<"teacher_house_rules">, Generated["teacher_house_rules"]>>,
  Expect<Same<Cols<"teacher_student_notes">, Generated["teacher_student_notes"]>>,
  Expect<Same<Cols<"test_call_stats">, Generated["test_call_stats"]>>,
  // Every database function we call is typed (is_valid_legal_version and valid_grades are only used inside SQL).
  Expect<Same<Exclude<GeneratedFunctions, "is_valid_legal_version" | "valid_grades">, Exclude<keyof Database["public"]["Functions"], never>>>,
];
