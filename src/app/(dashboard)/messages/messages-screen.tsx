import Link from "next/link";
import { notFound } from "next/navigation";
import { MobileTopBar, Sidebar } from "@/components/dashboard/sidebar";
import { ChatList, type ChatListItem } from "@/components/chat/chat-list";
import { PushPrompt } from "@/components/chat/push-prompt";
import { ChatThread, ReportChat } from "@/components/chat/chat-thread";
import { getCurrentTeacher } from "@/lib/auth/dal";
import { loadMessages } from "@/lib/chat";
import { lastLine, teacherChats } from "@/lib/chat-data";
import { dayLabel, eventLine } from "@/lib/chat-rules";

const shortWhen = (iso: string, now: Date, zone: string) => {
  const d = dayLabel(iso, now, zone);
  return d === "Today" ? new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso)) : d.replace(/^\w+ /, "");
};

/** The teacher's Messages: chats on the left, the open chat on the right (separate screens on a phone). */
export async function MessagesScreen({ openId }: { openId: string | null }) {
  const teacher = await getCurrentTeacher("/dashboard");
  const zone = teacher.timezone;
  const now = new Date();
  const chats = await teacherChats(teacher.id);
  const open = openId ? chats.find((c) => c.id === openId) : null;
  if (openId && !open) notFound();
  // On a computer, /messages opens the newest chat; on a phone it shows just the list.
  const shown = open ?? chats[0] ?? null;
  const messages = shown ? await loadMessages(shown.id) : [];

  const items: ChatListItem[] = chats.map((c) => ({
    id: c.id,
    name: c.student.fullName,
    line: lastLine(c, (l) => eventLine(l.event!, l.eventAt, zone)),
    when: c.last ? shortWhen(c.last.at, now, zone) : "",
    unread: c.id === shown?.id ? 0 : c.unread,
    href: `/messages/${c.id}`,
  }));

  return (
    <div className="flex min-h-screen">
      <Sidebar current="/messages" teacher={teacher} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar current="/messages" />
        <main className="box-border flex min-h-0 flex-1 flex-col gap-4 px-[clamp(20px,3vw,44px)] pt-7 pb-8 max-sm:px-0 max-sm:pt-0 max-sm:pb-0">
          <header className={`max-sm:px-4 max-sm:pt-5 ${open ? "max-[960px]:hidden" : ""}`}>
            <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Messages</h1>
            <p className="mt-1 mb-0 text-[15px] text-muted">One chat per student. Parents can read their child&apos;s chat. Messages can&apos;t be edited or deleted.</p>
            <div className="mt-3 max-w-[640px]">
              <PushPrompt />
            </div>
          </header>

          {chats.length === 0 ? (
            <section className="box-border flex flex-col items-start gap-3 rounded-3xl bg-white p-[clamp(18px,3vw,28px)] max-sm:mx-4">
              <h2 className="m-0 text-lg font-semibold">No chats yet</h2>
              <p className="m-0 max-w-[560px] text-[15px] leading-[1.6] text-muted">
                A chat opens with each student once they&apos;ve bought class credits from you. Share your link so new students can find you.
              </p>
              <Link href="/students" className="font-semibold text-brand-dark underline">
                Go to Students
              </Link>
            </section>
          ) : (
            <div className="flex h-[calc(100vh-180px)] min-h-[520px] gap-4 max-[960px]:h-[calc(100dvh-150px)] max-sm:h-[calc(100dvh-112px)] max-sm:min-h-0">
              <section
                aria-label="Chats"
                className={`flex w-[340px] flex-none flex-col overflow-hidden rounded-3xl bg-white max-[960px]:w-full ${open ? "max-[960px]:hidden" : ""} max-sm:rounded-none`}
              >
                <ChatList items={items} openId={shown?.id ?? null} />
              </section>

              {shown && (
                <section
                  aria-label={`Chat with ${shown.student.fullName}`}
                  className={`flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl bg-white ${open ? "" : "max-[960px]:hidden"} max-sm:rounded-none`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 max-sm:px-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href="/messages" aria-label="Back to messages" className="hidden size-11 flex-none items-center justify-center rounded-full text-ink max-[960px]:flex">
                        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m15 18-6-6 6-6" />
                        </svg>
                      </Link>
                      <div className="min-w-0">
                        <h2 className="m-0 truncate text-lg font-semibold">{shown.student.fullName}</h2>
                        <p className="m-0 truncate text-[13px] text-muted">{[shown.student.subject, shown.student.level].filter(Boolean).join(" · ") || "Student"}</p>
                      </div>
                      {shown.student.parentFirst && (
                        <span className="flex-none rounded-full bg-sky-tint px-2.5 py-1 text-xs font-semibold text-brand-dark max-sm:hidden">{shown.student.parentFirst} can read this</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      <Link href={`/students/${shown.student.id}`} className="text-sm font-semibold text-brand-dark underline-offset-2 hover:underline">
                        View student
                      </Link>
                      <ReportChat conversationId={shown.id} label="Report" className="text-sm text-muted no-underline hover:underline" />
                    </div>
                  </div>
                  <ChatThread
                    key={shown.id}
                    conversationId={shown.id}
                    viewer={{ userId: teacher.id, role: "teacher" }}
                    initial={messages}
                    zone={zone}
                    nowIso={now.toISOString()}
                    teacherFirst={teacher.full_name?.split(" ")[0] ?? "You"}
                    studentFirst={shown.student.firstName}
                    placeholder={`Write a message to ${shown.student.firstName}`}
                    note={`Messages can't be edited or deleted once sent.${shown.student.parentFirst ? ` ${shown.student.parentFirst} can read them.` : ""}`}
                  />
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
