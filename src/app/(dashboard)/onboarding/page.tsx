import { Suspense } from "react";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { OnboardingWizard } from "./wizard";
import OnboardingLoading from "./loading";

export const metadata = { title: "Welcome — Vikidemy Teachers" };

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingLoading />}>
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
        email: t.email,
        full_name: t.full_name,
        photo_url: t.photo_url,
        phone: t.phone,
        subjects: t.subjects,
        grades: t.grades,
        curricula: t.curricula,
        timezone: t.timezone,
      }}
    />
  );
}
