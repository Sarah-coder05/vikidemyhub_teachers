import { DeviceCheck } from "./device-check";

export const metadata = { title: "Test your camera and sound — Vikidemy Teachers", robots: { index: false } };

/** Lets a learner check their camera and microphone before class. Nothing is recorded or sent anywhere. */
export default function CheckPage() {
  return (
    <main className="mx-auto box-border flex min-h-screen max-w-[640px] flex-col gap-5 bg-surface px-6 py-10 text-ink max-sm:px-4">
      <DeviceCheck />
    </main>
  );
}
