"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** The number of chats with unread messages. Updates live when a message arrives. */
export function UnreadBadge({ className = "" }: { className?: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/messages/unread", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { count: 0 }))
        .then((d: { count: number }) => !stop && setCount(d.count))
        .catch(() => {});
    load();
    // Realtime only sends messages from chats this person belongs to (row level security).
    const supabase = createClient();
    const ch = supabase
      .channel(`unread:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => setTimeout(load, 400))
      .subscribe();
    const onRead = () => load();
    window.addEventListener("vt:chat-read", onRead);
    return () => {
      stop = true;
      window.removeEventListener("vt:chat-read", onRead);
      supabase.removeChannel(ch);
    };
  }, []);
  if (!count) return null;
  return (
    <span className={`inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-semibold text-white tabular-nums ${className}`}>
      {count}
      <span className="sr-only"> {count === 1 ? "chat" : "chats"} with unread messages</span>
    </span>
  );
}
