import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { getCloudinaryConfig } from "@/lib/cloudinary";
import { loadHouseRules } from "@/lib/offers";
import { slugify } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { MessageEmailSetting } from "./message-emails";
import { ProfileEditor } from "./profile-editor";
import ProfileSettingsLoading from "./loading";

export const metadata = { title: "Your profile — Vikidemy Teachers" };

export default function ProfileSettingsPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<ProfileSettingsLoading />}>
        <ProfileSettings />
      </Suspense>
    </div>
  );
}

async function ProfileSettings() {
  const teacher = await getCurrentTeacher("/dashboard");
  const supabase = await createClient();
  const { data: certifications } = await supabase
    .from("teacher_certifications")
    .select("*")
    .eq("teacher_id", teacher.id)
    .order("created_at");
  const houseRules = await loadHouseRules(supabase, teacher.id);
  const config = getCloudinaryConfig();

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/settings/profile" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/settings/profile" />
        <ProfileEditor
          teacher={teacher}
          certifications={certifications ?? []}
          houseRules={houseRules}
          suggestedSlug={slugify(teacher.full_name ?? teacher.email.split("@")[0])}
          videoUploadsEnabled={Boolean(config)}
        />
        <div className="box-border px-[clamp(20px,3vw,44px)] pb-28">
          <MessageEmailSetting messages={teacher.email_messages} dailySummary={teacher.email_daily_summary} />
        </div>
      </div>
    </div>
  );
}
