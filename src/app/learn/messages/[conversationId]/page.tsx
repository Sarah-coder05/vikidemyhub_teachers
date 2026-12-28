import { Suspense } from "react";
import LearnerHomeLoading from "../../loading";
import { LearnerMessages } from "../learner-messages";

export const metadata = { title: "Messages — Vikidemy Teachers" };

export default function LearnerChatPage({ params }: { params: Promise<{ conversationId: string }> }) {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <Open params={params} />
    </Suspense>
  );
}

async function Open({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  return <LearnerMessages openId={conversationId} />;
}
