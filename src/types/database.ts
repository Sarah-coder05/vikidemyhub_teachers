// Hand-written to match supabase/migrations. Regenerate with the Supabase CLI
// (`supabase gen types typescript`) once the schema grows.

export type Teacher = {
  id: string;
  email: string;
  full_name: string | null;
  photo_url: string | null;
  phone: string | null;
  subjects: string[];
  /** Deprecated broad levels; use grades. */
  levels: string[];
  /** Exact grades taught, from GRADES in src/lib/grades.ts. */
  grades: string[];
  curricula: string[];
  timezone: string;
  // The `plan` column still exists in the database but is unused: teachers have no plans and no student limits.
  onboarding_completed: boolean;
  terms_accepted_at: string | null;
  terms_version: string | null;
  privacy_version: string | null;
  cross_border_consent_at: string | null;
  marketing_opt_in: boolean;
  marketing_opt_in_at: string | null;
  // Public profile
  headline: string | null;
  about: string | null;
  years_teaching: number | null;
  city: string | null;
  country: string | null;
  languages: string[];
  intro_video_url: string | null;
  intro_video_duration_s: number | null;
  intro_video_public_id: string | null;
  intro_video_filename: string | null;
  intro_video_bytes: number | null;
  intro_video_uploaded_at: string | null;
  public_slug: string | null;
  is_public: boolean;
  accepts_requests: boolean;
  // Banner and colour (see src/lib/branding.ts)
  banner_url: string | null;
  brand_color: string | null;
  /** Set by an admin: the teacher's page stops taking bookings, payments and class requests. */
  suspended_at: string | null;
  suspended_by: string | null;
  /** The free month (see src/lib/trial.ts): set by the first successful live payment. */
  trial_started_at: string | null;
  trial_ends_at: string | null;
  /** The last free-month email sent. Server only. */
  trial_email_sent: "7d" | "1d" | "ended" | null;
  // Get paid
  class_price_ngn: number | null;
  created_at: string;
  updated_at: string;
  /** Email me when a student sends a message (on by default). */
  email_messages: boolean;
  /** The 7 AM email listing work waiting to be marked. */
  email_daily_summary: boolean;
  daily_summary_sent_on: string | null;
};

/** Columns a teacher may update from the app (enforced by column grants). */
export type TeacherUpdate = Partial<
  Pick<
    Teacher,
    | "full_name"
    | "email_messages"
    | "email_daily_summary"
    | "daily_summary_sent_on"
    | "photo_url"
    | "phone"
    | "subjects"
    | "levels"
    | "grades"
    | "curricula"
    | "timezone"
    | "onboarding_completed"
    | "headline"
    | "about"
    | "years_teaching"
    | "city"
    | "country"
    | "languages"
    | "intro_video_url"
    | "intro_video_duration_s"
    | "intro_video_public_id"
    | "intro_video_filename"
    | "intro_video_bytes"
    | "intro_video_uploaded_at"
    | "public_slug"
    | "is_public"
    | "accepts_requests"
    | "banner_url"
    | "brand_color"
    | "class_price_ngn"
    // Server only (service role): teachers have no UPDATE grant on this column.
    | "trial_email_sent"
  >
>;

/** The columns visitors (not signed in) can read for a public profile. */
export const PUBLIC_TEACHER_COLUMNS =
  "id, full_name, photo_url, subjects, grades, curricula, timezone, headline, about, years_teaching, city, country, languages, intro_video_url, intro_video_duration_s, public_slug, is_public, accepts_requests, banner_url, brand_color";

export type PublicTeacher = Pick<
  Teacher,
  | "id"
  | "full_name"
  | "photo_url"
  | "subjects"
  | "grades"
  | "curricula"
  | "timezone"
  | "headline"
  | "about"
  | "years_teaching"
  | "city"
  | "country"
  | "languages"
  | "intro_video_url"
  | "intro_video_duration_s"
  | "public_slug"
  | "is_public"
  | "accepts_requests"
  | "banner_url"
  | "brand_color"
>;

export type Certification = {
  id: string;
  teacher_id: string;
  title: string;
  issuer: string | null;
  year: number | null;
  file_url: string | null;
  file_path: string | null;
  file_name: string | null;
  created_at: string;
};

export type HouseRule = {
  id: string;
  teacher_id: string;
  kind: "do" | "dont";
  text: string;
  position: number;
  created_at: string;
};

export type ClassAttendance = {
  id: number;
  booking_id: string;
  user_id: string;
  role: "teacher" | "learner";
  event: "joined" | "left";
  at: string;
};

export type ClassFeedback = {
  booking_id: string;
  learner_id: string;
  teacher_id: string;
  rating: number;
  /** Private to the teacher. */
  tags: string[];
  /** Public, with reviewer_name, when is_public (and not hidden). */
  review: string | null;
  is_public: boolean;
  reviewer_name: string | null;
  reported_at: string | null;
  report_reason: string | null;
  hidden_at: string | null;
  created_at: string;
};

export type ClassRequest = {
  id: string;
  teacher_id: string;
  name: string;
  email: string;
  subject: string | null;
  level: string | null;
  message: string | null;
  consent_at: string;
  status: "new" | "accepted" | "declined";
  created_at: string;
};

export type BundleSize = 4 | 8 | 12;

export type TeacherBundle = {
  teacher_id: string;
  credits: BundleSize;
  discount_percent: number;
  enabled: boolean;
  updated_at: string;
};

export type PayoutAccount = {
  teacher_id: string;
  bank_code: string;
  bank_name: string;
  account_last4: string;
  account_name: string;
  paystack_subaccount_code: string;
  paystack_mode: "test" | "live";
  created_at: string;
  updated_at: string;
};

export type Learner = {
  id: string;
  email: string;
  full_name: string | null;
  terms_accepted_at: string | null;
  terms_version: string | null;
  privacy_version: string | null;
  cross_border_consent_at: string | null;
  marketing_opt_in: boolean;
  marketing_opt_in_at: string | null;
  /** Chosen in settings (or the device's zone, saved when they first book). All class times use it. */
  timezone: string | null;
  phone: string | null;
  email_day_before: boolean;
  email_hour_before: boolean;
  email_summaries: boolean;
  email_running_low: boolean;
  save_data_default: boolean;
  /** Adult learners: email me when my teacher sends a message. */
  email_messages: boolean;
  /** Parents: email me when my child gets a message (off by default). */
  email_child_messages: boolean;
  /** Adult learners: emails about assignments. */
  email_schoolwork: boolean;
  /** Parents: emails about their child's assignments and assessments (off by default). */
  email_child_schoolwork: boolean;
  created_at: string;
  updated_at: string;
};

export type Student = {
  id: string;
  learner_id: string;
  first_name: string;
  last_name: string | null;
  age: number | null;
  level: string | null;
  subject: string | null;
  is_self: boolean;
  guardian_consent_at: string | null;
  created_at: string;
  /** The child's own sign-in, if the parent set one up (set only by the server). */
  user_id: string | null;
  /** The child's sign-in name, used instead of an email. */
  username: string | null;
  /** A child with their own sign-in: message emails (sent only if they have a real email). */
  email_messages: boolean;
};

export type PaymentStatus = "pending" | "success" | "failed" | "abandoned" | "reversed";

export type Payment = {
  id: string;
  reference: string;
  learner_id: string | null;
  student_id: string | null;
  teacher_id: string | null;
  student_name: string;
  payer_name: string | null;
  payer_email: string;
  subjects: string[];
  credits: BundleSize;
  discount_percent: number;
  amount_kobo: number;
  paystack_fee_kobo: number;
  vikidemy_fee_kobo: number;
  teacher_share_kobo: number;
  paystack_subaccount_code: string;
  paystack_mode: "test" | "live";
  status: PaymentStatus;
  paystack_transaction_id: number | null;
  channel: string | null;
  paid_at: string | null;
  last_checked_at: string | null;
  refund_terms_accepted_at: string | null;
  /** The house rules the payer agreed to (see src/lib/house-rules.ts); null if the teacher had none. */
  house_rules_snapshot: import("@/lib/house-rules").HouseRulesSnapshot | null;
  card_last4: string | null;
  card_type: string | null;
  /** Made during the teacher's free month: no Vikidemy fee. */
  trial: boolean;
  created_at: string;
  updated_at: string;
};

export type CreditBalance = {
  student_id: string;
  teacher_id: string;
  credits_purchased: number;
  credits_used: number;
  low_warned_at_purchased: number | null;
  updated_at: string;
};

/** Weekly hours etc. See src/lib/availability.ts for the shapes inside the JSON columns. */
export type TeacherAvailability = {
  teacher_id: string;
  weekly: Partial<Record<string, [number, number][]>>;
  min_notice_hours: number;
  book_ahead_weeks: number;
  break_minutes: number;
  days_off: { from: string; to: string }[];
  created_at: string;
  updated_at: string;
};

export type LedgerReason =
  | "bought"
  | "booked"
  | "cancelled_returned"
  | "teacher_cancelled"
  /** The learner joined but the teacher never did, so the class credit came back. */
  | "teacher_absent"
  | "moved_to_sibling"
  | "moved_from_sibling"
  | "admin_added"
  | "admin_removed";

export type LedgerRow = {
  id: number;
  student_id: string;
  teacher_id: string;
  change: number;
  reason: LedgerReason;
  payment_id: string | null;
  booking_ids: string[];
  other_student_id: string | null;
  /** Admin adjustments: the required reason and who made it. */
  note: string | null;
  admin_name: string | null;
  created_at: string;
};

export type AdminRow = { user_id: string; full_name: string; created_at: string };

export type ReconciliationRun = {
  id: number;
  trigger: "schedule" | "daily" | "admin";
  started_at: string;
  finished_at: string | null;
  checked: number;
  added: number;
  skipped: number;
  errors: number;
  details: { reference: string; outcome: "added" | "skipped" | "error"; note: string }[];
  error: string | null;
};

/** A teacher's private notes on one of their students (never shown to learners, parents or connected apps). */
export type TeacherStudentNote = {
  teacher_id: string;
  student_id: string;
  body: string;
  updated_at: string;
};

/** From teacher_student_payers(): the accounts that have paid the signed-in teacher. */
export type StudentPayer = { id: string; full_name: string | null; email: string; phone: string | null; timezone: string | null };

export type Booking = {
  id: string;
  teacher_id: string;
  student_id: string;
  learner_id: string;
  starts_at: string;
  ends_at: string;
  status: "booked" | "cancelled";
  cancelled_by: "learner" | "teacher" | null;
  cancelled_at: string | null;
  credit_returned: boolean;
  rescheduled_at: string | null;
  reminder_sent_at: string | null;
  day_before_sent_at: string | null;
  cancel_message: string | null;
  created_at: string;
  updated_at: string;
};

export type TestCallStat = {
  id: number;
  room: string;
  user_id: string;
  network: string | null;
  quality: "normal" | "saver" | "audio";
  rtt_ms: number | null;
  loss_pct: number | null;
  kbps_in: number | null;
  kbps_out: number | null;
  mb_total: number | null;
  created_at: string;
};

export type Conversation = {
  id: string;
  teacher_id: string | null;
  student_id: string | null;
  teacher_name: string;
  student_name: string;
  last_message_at: string | null;
  /** When the teacher's or student's account was deleted; the chat is deleted 2 years later. */
  closed_at: string | null;
  created_at: string;
};

export type AttachmentType = "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "application/pdf";

export type Message = {
  id: string;
  conversation_id: string;
  sender_user_id: string | null;
  sender_role: "teacher" | "learner" | "system";
  body: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: AttachmentType | null;
  attachment_size: number | null;
  event: "booked" | "moved" | "cancelled" | null;
  event_starts_at: string | null;
  created_at: string;
};

export type MessageRead = { conversation_id: string; user_id: string; last_read_at: string };
export type MessageEmail = { conversation_id: string; user_id: string; last_sent_at: string };

/** One browser that agreed to notifications (web push). Server writes only. */
export type PushSubscriptionRow = {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  last_used_at: string | null;
};

export type ChatReport = {
  id: string;
  conversation_id: string;
  reporter_user_id: string | null;
  reporter_role: "teacher" | "learner" | "parent";
  reason: "unkind" | "off_platform" | "other";
  note: string | null;
  status: "open" | "closed";
  closed_at: string | null;
  created_at: string;
};

export type FileType = AttachmentType;

export type Assignment = {
  id: string;
  teacher_id: string;
  title: string;
  instructions: string;
  worksheet_path: string | null;
  worksheet_name: string | null;
  worksheet_type: FileType | null;
  due_at: string;
  score_out_of: number | null;
  allow_files: boolean;
  allow_text: boolean;
  created_at: string;
};

export type AssignmentStatus = "set" | "handed_in" | "marked";

export type AssignmentRecipient = {
  id: string;
  assignment_id: string;
  student_id: string;
  status: AssignmentStatus;
  handed_in_at: string | null;
  late: boolean;
  text_answer: string | null;
  note: string | null;
  score: number | null;
  comment: string | null;
  marked_at: string | null;
  score_updated_at: string | null;
  reminder_sent_at: string | null;
  created_at: string;
};

export type AssignmentFile = { id: string; recipient_id: string; path: string; name: string; type: FileType; size: number; uploaded_at: string };

export type AssessmentRow = {
  id: string;
  teacher_id: string;
  title: string;
  kind: "questions" | "answer_sheet";
  use_as: "baseline" | "practice" | "test";
  time_limit_minutes: number | null;
  reveal: "immediate" | "manual";
  pdf_path: string | null;
  pdf_name: string | null;
  question_count: number;
  created_at: string;
};

export type AssessmentQuestionRow = {
  id: string;
  assessment_id: string;
  position: number;
  text: string;
  image_path: string | null;
  options: string[];
  correct_index: number;
  marks: number;
  explanation: string | null;
};

export type AssessmentRecipientRow = {
  id: string;
  assessment_id: string;
  student_id: string;
  started_at: string | null;
  submitted_at: string | null;
  answers: Record<string, number>;
  score: number | null;
  total: number | null;
  released_at: string | null;
  score_updated_at: string | null;
  retake_allowed: boolean;
  attempt: number;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      teachers: {
        Row: Teacher;
        Insert: never;
        Update: TeacherUpdate;
        Relationships: [];
      };
      teacher_certifications: {
        Row: Certification;
        Insert: Pick<Certification, "teacher_id" | "title"> &
          Partial<Pick<Certification, "issuer" | "year" | "file_url" | "file_path" | "file_name">>;
        Update: Partial<Pick<Certification, "title" | "issuer" | "year" | "file_url" | "file_path" | "file_name">>;
        Relationships: [];
      };
      teacher_bundles: {
        Row: TeacherBundle;
        Insert: Pick<TeacherBundle, "teacher_id" | "credits"> & Partial<Pick<TeacherBundle, "discount_percent" | "enabled">>;
        Update: Partial<Pick<TeacherBundle, "discount_percent" | "enabled">>;
        Relationships: [];
      };
      teacher_payout_accounts: {
        Row: PayoutAccount;
        Insert: Omit<PayoutAccount, "created_at" | "updated_at">;
        Update: Partial<Omit<PayoutAccount, "teacher_id" | "created_at" | "updated_at">>;
        Relationships: [];
      };
      teacher_availability: {
        Row: TeacherAvailability;
        Insert: Pick<TeacherAvailability, "teacher_id"> &
          Partial<Omit<TeacherAvailability, "teacher_id" | "created_at" | "updated_at">>;
        Update: Partial<Omit<TeacherAvailability, "teacher_id" | "created_at" | "updated_at">>;
        Relationships: [];
      };
      learners: {
        Row: Learner;
        Insert: Pick<Learner, "id" | "email"> & Partial<Omit<Learner, "id" | "email" | "created_at" | "updated_at">>;
        Update: Partial<Pick<Learner, "full_name" | "terms_accepted_at" | "terms_version" | "privacy_version" | "cross_border_consent_at" | "marketing_opt_in" | "marketing_opt_in_at" | "timezone" | "phone" | "email_day_before" | "email_hour_before" | "email_summaries" | "email_running_low" | "save_data_default" | "email_messages" | "email_child_messages" | "email_schoolwork" | "email_child_schoolwork">>;
        Relationships: [];
      };
      students: {
        Row: Student;
        Insert: Pick<Student, "learner_id" | "first_name"> &
          Partial<Pick<Student, "level" | "is_self" | "last_name" | "age" | "subject" | "guardian_consent_at">>;
        /** user_id and username are set by the server only (a trigger blocks everyone else). */
        Update: Partial<Pick<Student, "first_name" | "level" | "last_name" | "age" | "subject" | "user_id" | "username">>;
        Relationships: [];
      };
      payments: {
        Row: Payment;
        Insert: Omit<Payment, "status" | "subjects" | "refund_terms_accepted_at" | "house_rules_snapshot" | "card_last4" | "card_type" | "paystack_transaction_id" | "channel" | "paid_at" | "last_checked_at" | "created_at" | "updated_at"> &
          Partial<Pick<Payment, "status" | "subjects" | "refund_terms_accepted_at" | "house_rules_snapshot">>;
        Update: Partial<Pick<Payment, "status" | "last_checked_at" | "card_last4" | "card_type">>;
        Relationships: [];
      };
      credit_balances: {
        Row: CreditBalance;
        Insert: never;
        /** Server only (service role). */
        Update: Partial<Pick<CreditBalance, "low_warned_at_purchased">>;
        Relationships: [];
      };
      bookings: {
        Row: Booking;
        Insert: never;
        /** Server only (service role); learners and teachers can't write bookings directly. */
        Update: Partial<Pick<Booking, "reminder_sent_at" | "day_before_sent_at">>;
        Relationships: [];
      };
      assessments: {
        Row: AssessmentRow;
        Insert: Omit<AssessmentRow, "id" | "created_at">;
        Update: never;
        Relationships: [];
      };
      assessment_questions: {
        Row: AssessmentQuestionRow;
        Insert: Omit<AssessmentQuestionRow, "id">;
        Update: Partial<Pick<AssessmentQuestionRow, "correct_index">>;
        Relationships: [];
      };
      assessment_recipients: {
        Row: AssessmentRecipientRow;
        Insert: Pick<AssessmentRecipientRow, "assessment_id" | "student_id">;
        Update: Partial<Pick<AssessmentRecipientRow, "started_at" | "submitted_at" | "answers" | "score" | "total" | "released_at" | "score_updated_at" | "retake_allowed" | "attempt">>;
        Relationships: [];
      };
      assignments: {
        Row: Assignment;
        Insert: Omit<Assignment, "id" | "created_at">;
        Update: never;
        Relationships: [];
      };
      assignment_recipients: {
        Row: AssignmentRecipient;
        Insert: Pick<AssignmentRecipient, "assignment_id" | "student_id">;
        Update: Partial<Pick<AssignmentRecipient, "status" | "handed_in_at" | "late" | "text_answer" | "note" | "score" | "comment" | "reminder_sent_at">>;
        Relationships: [];
      };
      assignment_files: {
        Row: AssignmentFile;
        Insert: Omit<AssignmentFile, "id" | "uploaded_at">;
        Update: never;
        Relationships: [];
      };
      conversations: {
        Row: Conversation;
        /** Made by the database (ensure_conversation) only. */
        Insert: never;
        Update: never;
        Relationships: [];
      };
      messages: {
        Row: Message;
        /** Server only (service role), after checking who is sending. */
        Insert: Pick<Message, "conversation_id" | "sender_user_id" | "sender_role"> &
          Partial<Pick<Message, "body" | "attachment_path" | "attachment_name" | "attachment_type" | "attachment_size">>;
        /** Messages are permanent: a trigger refuses every update and delete. */
        Update: never;
        Relationships: [];
      };
      message_reads: {
        Row: MessageRead;
        Insert: MessageRead;
        Update: Pick<MessageRead, "last_read_at">;
        Relationships: [];
      };
      push_subscriptions: {
        Row: PushSubscriptionRow;
        Insert: Omit<PushSubscriptionRow, "created_at" | "last_used_at" | "user_agent"> & Partial<Pick<PushSubscriptionRow, "user_agent" | "last_used_at">>;
        Update: Partial<Pick<PushSubscriptionRow, "user_id" | "p256dh" | "auth" | "user_agent" | "last_used_at">>;
        Relationships: [];
      };
      message_emails: {
        Row: MessageEmail;
        Insert: MessageEmail;
        Update: Pick<MessageEmail, "last_sent_at">;
        Relationships: [];
      };
      chat_reports: {
        Row: ChatReport;
        Insert: Pick<ChatReport, "conversation_id" | "reporter_user_id" | "reporter_role" | "reason"> & Partial<Pick<ChatReport, "note">>;
        Update: Partial<Pick<ChatReport, "status" | "closed_at">>;
        Relationships: [];
      };
      test_call_stats: {
        Row: TestCallStat;
        Insert: Omit<TestCallStat, "id" | "created_at">;
        Update: never;
        Relationships: [];
      };
      credit_ledger: {
        Row: LedgerRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      class_attendance: {
        Row: ClassAttendance;
        /** Server only (service role). */
        Insert: Pick<ClassAttendance, "booking_id" | "user_id" | "role" | "event">;
        Update: never;
        Relationships: [];
      };
      class_feedback: {
        Row: ClassFeedback;
        /** Server only (service role). */
        Insert: Pick<ClassFeedback, "booking_id" | "learner_id" | "teacher_id" | "rating"> &
          Partial<Pick<ClassFeedback, "tags" | "review" | "is_public" | "reviewer_name">>;
        Update: Partial<Pick<ClassFeedback, "rating" | "tags" | "review" | "is_public" | "reviewer_name" | "reported_at" | "report_reason" | "hidden_at">>;
        Relationships: [];
      };
      teacher_house_rules: {
        Row: HouseRule;
        Insert: Pick<HouseRule, "teacher_id" | "kind" | "text"> & Partial<Pick<HouseRule, "position">>;
        Update: Partial<Pick<HouseRule, "kind" | "text" | "position">>;
        Relationships: [];
      };
      admins: {
        Row: AdminRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reconciliation_runs: {
        Row: ReconciliationRun;
        /** Server only (service role). */
        Insert: Pick<ReconciliationRun, "trigger">;
        Update: Partial<Pick<ReconciliationRun, "finished_at" | "checked" | "added" | "skipped" | "errors" | "details" | "error">>;
        Relationships: [];
      };
      teacher_student_notes: {
        Row: TeacherStudentNote;
        Insert: Pick<TeacherStudentNote, "teacher_id" | "student_id" | "body">;
        Update: Pick<TeacherStudentNote, "body">;
        Relationships: [];
      };
      class_requests: {
        Row: ClassRequest;
        Insert: Pick<ClassRequest, "teacher_id" | "name" | "email"> &
          Partial<Pick<ClassRequest, "subject" | "level" | "message">>;
        Update: Partial<Pick<ClassRequest, "status">>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      assessment_role: {
        Args: { p_recipient: string; p_user: string };
        Returns: "teacher" | "learner" | "parent" | null;
      };
      assignment_role: {
        Args: { p_recipient: string; p_user: string };
        Returns: "teacher" | "learner" | "parent" | null;
      };
      purge_closed_chats: {
        Args: Record<string, never>;
        Returns: { attachment_path: string }[];
      };
      chat_overview: {
        Args: { p_user: string; p_teacher: string | null; p_students: string[] | null };
        Returns: {
          id: string;
          teacher_id: string | null;
          student_id: string | null;
          teacher_name: string;
          student_name: string;
          last_body: string | null;
          last_sender: string | null;
          last_at: string | null;
          last_file: string | null;
          last_event: string | null;
          last_event_at: string | null;
          unread: number | null;
        }[];
      };
      chat_role: {
        Args: { p_conversation: string; p_user: string };
        Returns: "teacher" | "learner" | "parent" | null;
      };
      ensure_conversation: {
        Args: { p_teacher: string; p_student: string };
        Returns: string | null;
      };
      /** For access rules: is this student one of the signed-in teacher's? */
      is_my_student: {
        Args: { p_student: string };
        Returns: boolean;
      };
      /** Server only (not callable by signed-in users). */
      is_teachers_student: {
        Args: { p_teacher: string; p_student: string };
        Returns: boolean;
      };
      teacher_student_payers: {
        Args: Record<string, never>;
        Returns: StudentPayer[];
      };
      confirm_payment: {
        Args: {
          p_reference: string;
          p_transaction_id: number;
          p_channel: string | null;
          p_paid_at: string | null;
          p_paystack_fee_kobo: number | null;
        };
        Returns: boolean;
      };
      book_classes: {
        Args: { p_learner_id: string; p_student_id: string; p_teacher_id: string; p_starts: string[] };
        Returns: Booking[];
      };
      cancel_booking: {
        Args: { p_booking_id: string; p_by: "learner" | "teacher"; p_return: boolean; p_message?: string | null };
        Returns: Booking;
      };
      reschedule_booking: {
        Args: { p_booking_id: string; p_starts_at: string };
        Returns: Booking;
      };
      /** Server only (service role). */
      return_credits_for_teacher_absences: {
        Args: Record<string, never>;
        Returns: Booking[];
      };
      move_credits: {
        Args: { p_learner_id: string; p_from_student: string; p_to_student: string; p_teacher_id: string; p_count: number };
        Returns: undefined;
      };
      check_reminders_secret: {
        Args: { p_token: string };
        Returns: boolean;
      };
      replace_house_rules: {
        Args: { p_do: string[]; p_dont: string[] };
        Returns: undefined;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      admin_adjust_credits: {
        Args: { p_student_id: string; p_teacher_id: string; p_change: number; p_reason: string };
        Returns: number;
      };
      admin_set_teacher_suspended: {
        Args: { p_teacher_id: string; p_suspended: boolean };
        Returns: undefined;
      };
      accept_terms: {
        Args: { p_terms_version: string; p_privacy_version: string; p_marketing_opt_in: boolean };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
