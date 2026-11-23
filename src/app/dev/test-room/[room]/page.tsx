import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth/dal";
import { testRoomEnabled } from "@/lib/realtime";
import { TestRoom } from "./test-room";
import { LogoLoader } from "@/components/loading";

export const metadata = { title: "Vikidemy Teachers", robots: { index: false, follow: false } };

export default function TestRoomPage(props: PageProps<"/dev/test-room/[room]">) {
  return (
    <Suspense fallback={<LogoLoader fullScreen tone="dark" status="Connecting to your class…" className="bg-ink" />}>
      <Room {...props} />
    </Suspense>
  );
}

async function Room({ params }: PageProps<"/dev/test-room/[room]">) {
  const { room: raw } = await params;
  if (!testRoomEnabled()) notFound();
  const room = decodeURIComponent(raw).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  if (!room) notFound();
  const { supabase, userId } = await getUserId();
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/dev/test-room/${room}`)}`);

  // A name to show the other person: teacher or learner name, else the email.
  const [{ data: teacher }, { data: learner }] = await Promise.all([
    supabase.from("teachers").select("full_name, email").eq("id", userId).maybeSingle(),
    supabase.from("learners").select("full_name, email").eq("id", userId).maybeSingle(),
  ]);
  const name = teacher?.full_name || learner?.full_name || teacher?.email || learner?.email || "Someone";

  return <TestRoom room={room} userId={userId} name={name} />;
}
