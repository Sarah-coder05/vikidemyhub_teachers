import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { ChatList, type ChatListItem } from "@/components/chat/chat-list";
import { PushPrompt } from "@/components/chat/push-prompt";
import { ChatThread, ReportChat } from "@/components/chat/chat-thread";
import { chatSummaries, ensureConversation, isUuid, loadMessages } from "@/lib/chat";
import { lastLine } from "@/lib/chat-data";
import { dayLabel, eventLine } from "@/lib/chat-rules";
import { getLearnerContext } from "@/lib/learner-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { studentTeacherIds } from "@/lib/teacher-students";
import { LearnerShell } from "../shell";

const first = (n: string | null | undefined, fallback: string) => n?.trim().split(/\s+/)[0] || fallback;

/**
 * Messages in the learner area. A child signed in as themselves, or an adult learner, chats with their teacher(s).
 * A parent reads the chat of the child chosen in the learner switcher, and can't send.
 */
export async function LearnerMessages({ openId }: { openId: string | null }) {
  const base = await getLearnerContext();
  // A link to one chat (from a notification or an email) opens that chat's child, even if a
  // different child is picked at the moment.
  const forChat = openId && isUuid(openId) ? (await createAdminClient().from("conversations").select("student_id").eq("id", openId).maybeSingle()).data?.student_id : null;
  const chatStudent = forChat ? base.students.find((x) => x.id === forChat) : undefined;
  const ctx = chatStudent && chatStudent.id !== base.selected?.id ? { ...base, selected: chatStudent } : base;
  const s = ctx.selected;
  const now = new Date();
  const zone = ctx.zone;

  if (!s) {
    return (
      <LearnerShell ctx={ctx} current="messages">
        <main className="mx-auto box-border flex max-w-[880px] flex-col gap-4 px-6 py-8 max-sm:px-4">
          <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">Messages</h1>
          <p className="m-0 text-[15px] text-muted">Add a learner in your account settings to get started.</p>
        </main>
      </LearnerShell>
    );
  }

  const role: "learner" | "parent" = ctx.viewer === "child" || s.is_self ? "learner" : "parent";
  const me = ctx.viewer === "child" ? (s.user_id ?? "") : ctx.learner.id;
  const admin = createAdminClient();

  // A chat with every teacher this learner has class credits with (made on first visit).
  const [withCredits, { data: existing }] = await Promise.all([
    studentTeacherIds(s.id),
    admin.from("conversations").select("teacher_id").eq("student_id", s.id),
  ]);
  const have = new Set((existing ?? []).map((c) => c.teacher_id));
  await Promise.all(withCredits.filter((t) => !have.has(t)).map((t) => ensureConversation(t, s.id)));
  const chats = await chatSummaries(me, { studentIds: [s.id] });
  const teacherIds = chats.map((c) => c.teacherId).filter((id): id is string => Boolean(id));
  const { data: teachers } = teacherIds.length
    ? await admin.from("teachers").select("id, full_name, photo_url, public_slug, is_public, subjects").in("id", teacherIds)
    : { data: [] };
  const teacherOf = new Map((teachers ?? []).map((t) => [t.id, t]));

  const open = openId ? chats.find((c) => c.id === openId) : chats.length === 1 ? chats[0] : null;
  if (openId && !open) notFound();
  const messages = open ? await loadMessages(open.id) : [];
  const t = open?.teacherId ? teacherOf.get(open.teacherId) : null;
  const teacherName = t?.full_name?.trim() || open?.teacherName || "Your teacher";
  const teacherFirst = first(teacherName, "your teacher");
  const studentFirst = s.first_name;
  const parentFirst = first(ctx.learner.full_name, "your parent");
  const subject = s.subject || t?.subjects?.[0] || null;
  const profileHref = t?.public_slug && t.is_public ? `/t/${t.public_slug}` : null;

  const items: ChatListItem[] = chats.map((c) => {
    const ct = c.teacherId ? teacherOf.get(c.teacherId) : null;
    return {
      id: c.id,
      name: ct?.full_name?.trim() || c.teacherName || "Teacher",
      line: lastLine({ ...c, last: c.last && role === "parent" ? { ...c.last, mine: false } : c.last }, (l) => eventLine(l.event!, l.eventAt, zone)),
      when: c.last ? dayLabel(c.last.at, now, zone) : "",
      unread: c.unread,
      href: `/learn/messages/${c.id}`,
    };
  });

  return (
    <LearnerShell ctx={ctx} current="messages">
      <main className="mx-auto box-border flex max-w-[880px] flex-col gap-4 px-6 pt-7 pb-10 max-sm:gap-3 max-sm:px-0 max-sm:pt-0 max-sm:pb-0">
        {!open ? (
          <>
            <header className="max-sm:px-4 max-sm:pt-5">
              <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">
                {role === "parent" ? `${studentFirst}'s messages` : "Messages"}
              </h1>
              <p className="mt-1 mb-0 text-[15px] text-muted">
                {role === "parent" ? `You can read ${studentFirst}'s chats with their teachers.` : "Chat with your teacher outside class."}
              </p>
              {/* A parent gets notifications only for a child without their own sign-in (the child gets them otherwise). */}
              {(role !== "parent" || !s.user_id) && (
                <div className="mt-3">
                  <PushPrompt />
                </div>
              )}
            </header>
            <section aria-label="Chats" className="flex min-h-[300px] flex-col overflow-hidden rounded-3xl bg-white max-sm:mx-4">
              {chats.length ? (
                <ChatList items={items} openId={null} />
              ) : (
                <p className="m-0 p-6 text-[15px] leading-[1.6] text-muted">
                  {role === "parent"
                    ? `A chat opens once you've bought class credits for ${studentFirst} from a teacher.`
                    : "A chat with your teacher opens once class credits have been bought."}
                </p>
              )}
            </section>
          </>
        ) : (
          <>
            {/* With only one teacher the chat opens straight away, so the offer is here too. */}
            {(role !== "parent" || !s.user_id) && (
              <div className="max-sm:mx-4 max-sm:mt-3">
                <PushPrompt />
              </div>
            )}
            <section className="flex h-[calc(100dvh-100px)] min-h-[480px] flex-col overflow-hidden rounded-3xl bg-white max-[960px]:h-[calc(100dvh-226px)] max-sm:h-[calc(100dvh-128px)] max-sm:min-h-0 max-sm:rounded-none">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5 max-sm:px-3">
                <div className="flex min-w-0 items-center gap-3">
                  {chats.length > 1 && (
                    <Link href="/learn/messages" aria-label="Back to messages" className="flex size-11 flex-none items-center justify-center rounded-full text-ink">
                      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m15 18-6-6 6-6" />
                      </svg>
                    </Link>
                  )}
                  <Avatar url={t?.photo_url ?? null} name={teacherName} size={48} />
                  <div className="min-w-0">
                    <h1 className="m-0 truncate text-lg font-semibold">{teacherName}</h1>
                    <p className="m-0 truncate text-[13px] text-muted">
                      {role === "parent" ? `${studentFirst}'s ${subject ? `${subject} ` : ""}teacher` : `Your ${subject ? `${subject} ` : ""}teacher`}
                    </p>
                  </div>
                </div>
                {profileHref && (
                  <Link href={profileHref} className="text-sm font-semibold text-brand-dark underline-offset-2 hover:underline">
                    View profile
                  </Link>
                )}
              </div>
              {(role === "parent" || !s.is_self) && (
                <p className="m-0 bg-[var(--accent-soft,#E8F6FB)] px-5 py-2.5 text-[13px] font-semibold text-brand-dark max-sm:px-3">
                  {role === "parent"
                    ? `You're reading ${studentFirst}'s chat with ${teacherFirst}. Only ${studentFirst} and ${teacherFirst} can send messages here.`
                    : `Your parent, ${parentFirst}, can read this chat. Messages can't be edited or deleted.`}
                </p>
              )}
              <ChatThread
                key={open.id}
                conversationId={open.id}
                viewer={{ userId: me, role }}
                initial={messages}
                zone={zone}
                nowIso={now.toISOString()}
                teacherFirst={teacherFirst}
                studentFirst={studentFirst}
                placeholder={`Write a message to ${teacherFirst}`}
                note={s.is_self ? "Messages can't be edited or deleted once sent." : undefined}
              />
              {role === "parent" && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-white px-5 py-4 max-sm:px-3">
                  <p className="m-0 flex-[1_1_320px] text-sm leading-[1.5] text-muted">You can read every message, including photos and files. Nothing here can be edited or deleted.</p>
                  {profileHref && (
                    <Link href={profileHref} className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-sm font-semibold text-ink no-underline hover:border-ink">
                      {teacherFirst}&apos;s profile and contact
                    </Link>
                  )}
                </div>
              )}
            </section>
            <div className="text-center text-[13px] text-muted max-sm:px-4 max-sm:pb-4">
              Something in this chat worrying you? <ReportChat conversationId={open.id} label="Tell Vikidemy" />
            </div>
          </>
        )}
      </main>
    </LearnerShell>
  );
}
