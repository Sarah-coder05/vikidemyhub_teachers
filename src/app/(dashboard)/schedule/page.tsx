import { redirect } from "next/navigation";

// The weekly calendar comes next; until then Schedule opens availability.
export default function SchedulePage() {
  redirect("/schedule/availability");
}
