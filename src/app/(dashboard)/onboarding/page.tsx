import { Suspense } from "react";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { OnboardingWizard } from "./wizard";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <Onboarding />
    </Suspense>
  );
}

async function Onboarding() {
  const t = await getCurrentTeacher("/onboarding");
  return (
    <OnboardingWizard
      teacher={{
        id: t.id,
        full_name: t.full_name,
        photo_url: t.photo_url,
        phone: t.phone,
        subjects: t.subjects,
        levels: t.levels,
        curricula: t.curricula,
        timezone: t.timezone,
      }}
    />
  );
}
