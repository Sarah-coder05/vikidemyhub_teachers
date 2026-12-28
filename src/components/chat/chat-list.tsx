"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { LearnerAvatar } from "@/app/learn/learner-switcher";
import { createClient } from "@/lib/supabase/client";

export type ChatListItem = { id: string; name: string; line: string; when: string; unread: number; href: string };

/** The list of chats with search. Refreshes itself when a message arrives in any of them. */
export function ChatList({ items, openId, searchLabel = "Search chats" }: { items: ChatListItem[]; openId: string | null; searchLabel?: string }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((i) => i.name.toLowerCase().includes(s)) : items;
  }, [items, q]);

  useLiveRefresh(() => router.refresh());

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {items.length > 6 && (
        <div className="px-4 pt-4">
          <label className="block">
            <span className="sr-only">{searchLabel}</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={searchLabel}
              className="box-border h-11 w-full rounded-xl border border-line-strong px-3.5 text-[15px] focus:border-brand focus:outline-2 focus:outline-offset-1 focus:outline-brand"
            />
          </label>
        </div>
      )}
      <ul className="m-0 flex min-h-0 flex-1 list-none flex-col overflow-y-auto p-2">
        {shown.map((c, i) => (
          <li key={c.id}>
            <Link
              href={c.href}
              aria-current={c.id === openId ? "page" : undefined}
              className={`flex items-center gap-3 rounded-2xl px-3 py-3 no-underline ${c.id === openId ? "bg-sky-tint" : "hover:bg-surface"}`}
            >
              <LearnerAvatar name={c.name} index={i} size={44} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`truncate text-[15px] text-ink ${c.unread ? "font-semibold" : "font-medium"}`}>{c.name}</span>
                  <span className="flex-none text-xs text-muted">{c.when}</span>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${c.unread ? "font-medium text-ink" : "text-muted"}`}>{c.line}</span>
                  {c.unread > 0 && (
                    <span className="inline-flex min-w-5 flex-none items-center justify-center rounded-full bg-brand px-1.5 text-xs font-semibold text-white tabular-nums">
                      {c.unread}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No chats match “{q}”.</li>}
      </ul>
    </div>
  );
}

/** Calls `onChange` (at most every 1.5 s) when a message arrives in a chat this person can read. */
export function useLiveRefresh(onChange: () => void) {
  useEffect(() => {
    const supabase = createClient();
    let t: ReturnType<typeof setTimeout> | null = null;
    const ch = supabase
      .channel(`chat-list:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => {
        if (t) return;
        t = setTimeout(() => {
          t = null;
          onChange();
        }, 1500);
      })
      .subscribe();
    return () => {
      if (t) clearTimeout(t);
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
