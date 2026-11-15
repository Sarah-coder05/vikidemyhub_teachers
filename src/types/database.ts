// Hand-written to match supabase/migrations. Regenerate with the Supabase CLI
// (`supabase gen types typescript`) once the schema grows.

export type Plan = "free" | "basic" | "pro";

export type Teacher = {
  id: string;
  email: string;
  full_name: string | null;
  photo_url: string | null;
  phone: string | null;
  subjects: string[];
  levels: string[];
  curricula: string[];
  timezone: string;
  plan: Plan;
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
  // Get paid
  class_price_ngn: number | null;
  created_at: string;
  updated_at: string;
};

/** Columns a teacher may update from the app (enforced by column grants). */
export type TeacherUpdate = Partial<
  Pick<
    Teacher,
    | "full_name"
    | "photo_url"
    | "phone"
    | "subjects"
    | "levels"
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
    | "class_price_ngn"
  >
>;

/** The columns visitors (not signed in) can read for a public profile. */
export const PUBLIC_TEACHER_COLUMNS =
  "id, full_name, photo_url, subjects, levels, curricula, timezone, headline, about, years_teaching, city, country, languages, intro_video_url, intro_video_duration_s, public_slug, is_public, accepts_requests";

export type PublicTeacher = Pick<
  Teacher,
  | "id"
  | "full_name"
  | "photo_url"
  | "subjects"
  | "levels"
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
  classes: BundleSize;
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
        Insert: Pick<TeacherBundle, "teacher_id" | "classes"> & Partial<Pick<TeacherBundle, "discount_percent" | "enabled">>;
        Update: Partial<Pick<TeacherBundle, "discount_percent" | "enabled">>;
        Relationships: [];
      };
      teacher_payout_accounts: {
        Row: PayoutAccount;
        Insert: Omit<PayoutAccount, "created_at" | "updated_at">;
        Update: Partial<Omit<PayoutAccount, "teacher_id" | "created_at" | "updated_at">>;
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
      accept_terms: {
        Args: { p_terms_version: string; p_privacy_version: string; p_marketing_opt_in: boolean };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
