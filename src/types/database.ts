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
  created_at: string;
  updated_at: string;
};

/** Columns a teacher may update from the app (enforced by column grants). */
export type TeacherUpdate = Partial<
  Pick<
    Teacher,
    "full_name" | "photo_url" | "phone" | "subjects" | "levels" | "curricula" | "timezone" | "onboarding_completed"
  >
>;

export type Database = {
  public: {
    Tables: {
      teachers: {
        Row: Teacher;
        Insert: never;
        Update: TeacherUpdate;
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
