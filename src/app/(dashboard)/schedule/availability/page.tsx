import { Suspense } from "react";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { availabilityFromRow, todayIn, zoneChipLabel } from "@/lib/availability";
import { createClient } from "@/lib/supabase/server";
import { AvailabilityForm } from "./availability-form";
import AvailabilityLoading from "./loading";

export const metadata = { title: "Availability — Vikidemy Teachers" };

export default function AvailabilityPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<AvailabilityLoading />}>
        <Availability />
      </Suspense>
    </div>
  );
}

async function Availability() {
  const teacher = await getCurrentTeacher("/dashboard");
  const supabase = await createClient();
  const { data: row } = await supabase.from("teacher_availability").select("*").eq("teacher_id", teacher.id).maybeSingle();
  const today = todayIn(teacher.timezone);

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/schedule/availability" plan={teacher.plan} studentCount={0} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/schedule" />
        <AvailabilityForm initial={availabilityFromRow(row, today)} initialTimezone={teacher.timezone} initialZoneLabel={zoneChipLabel(teacher.timezone)} today={today} />
      </div>
    </div>
  );
}
