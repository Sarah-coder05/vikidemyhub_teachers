import { Suspense } from "react";
import { LogoLoader } from "@/components/loading";
import { RoomPage } from "@/components/classroom/room-page";

export const metadata = { title: "Your class — Vikidemy Teachers", robots: { index: false } };

export default function TeacherClassPage({ params }: { params: Promise<{ bookingId: string }> }) {
  return (
    <Suspense fallback={<LogoLoader fullScreen status="Connecting to your class…" className="bg-surface" />}>
      {params.then(({ bookingId }) => (
        <RoomPage bookingId={bookingId} as="teacher" />
      ))}
    </Suspense>
  );
}
