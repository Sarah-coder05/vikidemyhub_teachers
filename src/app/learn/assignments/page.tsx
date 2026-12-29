import { Suspense } from "react";
import LearnerHomeLoading from "../loading";
import { AssignmentsScreen } from "./assignments-screen";

export const metadata = { title: "Assignments — Vikidemy Teachers" };

export default function LearnerAssignmentsPage() {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <AssignmentsScreen openId={null} />
    </Suspense>
  );
}
