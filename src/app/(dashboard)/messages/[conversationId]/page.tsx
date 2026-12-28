import { Suspense } from "react";
import { MessagesScreen } from "../messages-screen";
import MessagesLoading from "../loading";

export const metadata = { title: "Messages — Vikidemy Teachers" };

export default function ChatPage({ params }: { params: Promise<{ conversationId: string }> }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <Open params={params} />
      </Suspense>
    </div>
  );
}

async function Open({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  return <MessagesScreen openId={conversationId} />;
}
