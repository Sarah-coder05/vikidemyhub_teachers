import { LogoLoader } from "@/components/loading";

/** A new teacher's first screen, so it gets the brand loader. */
export default function OnboardingLoading() {
  return <LogoLoader fullScreen status="Setting up your account…" className="bg-surface" />;
}
