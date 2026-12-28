import { Suspense } from "react";
import { MessagesScreen } from "./messages-screen";
import MessagesLoading from "./loading";

export const metadata = { title: "Messages — Vikidemy Teachers" };

export default function MessagesPage() {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <Suspense fallback={<MessagesLoading />}>
        <MessagesScreen openId={null} />
      </Suspense>
    </div>
  );
}
