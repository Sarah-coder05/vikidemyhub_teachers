import { Suspense } from "react";
import LearnerHomeLoading from "../loading";
import { LearnerMessages } from "./learner-messages";

export const metadata = { title: "Messages — Vikidemy Teachers" };

export default function LearnerMessagesPage() {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <LearnerMessages openId={null} />
    </Suspense>
  );
}
