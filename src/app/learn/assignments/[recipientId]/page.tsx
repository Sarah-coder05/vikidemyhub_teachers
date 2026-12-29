import { Suspense } from "react";
import LearnerHomeLoading from "../../loading";
import { AssignmentsScreen } from "../assignments-screen";

export const metadata = { title: "Assignment — Vikidemy Teachers" };

export default function LearnerAssignmentPage({ params }: { params: Promise<{ recipientId: string }> }) {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <Open params={params} />
    </Suspense>
  );
}

async function Open({ params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params;
  return <AssignmentsScreen openId={recipientId} />;
}
