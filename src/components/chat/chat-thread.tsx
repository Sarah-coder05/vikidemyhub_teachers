"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ButtonSpinner } from "@/components/loading";
import { PaperclipIcon } from "@/components/dashboard/nav-icons";
import { CHAT_REPORT_REASONS, dayLabel, eventLine, type ChatReportReason } from "@/lib/chat-rules";
import { chatFileUrl, chatSeenAt, markChatRead, reportChat, sendChatMessage, startChatUpload } from "@/lib/chat-actions";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage } from "@/lib/chat";
import type { Message } from "@/types/database";

export type ChatViewer = {
  userId: string;
  /** "parent" reads only. */
  role: "teacher" | "learner" | "parent";
};

const MAX = 2000;
const MAX_FILE = 10 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";

const fromRow = (m: Message): ChatMessage => ({
  id: m.id,
  role: m.sender_role,
  senderUserId: m.sender_user_id,
  body: m.body,
  file: m.attachment_path && m.attachment_type ? { name: m.attachment_name ?? "file", type: m.attachment_type, size: m.attachment_size } : null,
  event: m.event,
  eventAt: m.event_starts_at,
  at: m.created_at,
});

const time = (iso: string, zone: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }).format(new Date(iso));

/**
 * One chat: messages grouped by day with class events, live updates, and (for the teacher and the student)
 * a composer with photo/PDF attachments. Messages are permanent: there is no edit or delete anywhere.
 */
export function ChatThread({
  conversationId,
  viewer,
  initial,
  zone,
  teacherFirst,
  studentFirst,
  placeholder,
  note,
  nowIso,
}: {
  conversationId: string;
  viewer: ChatViewer;
  initial: ChatMessage[];
  zone: string;
  teacherFirst: string;
  studentFirst: string;
  placeholder?: string;
  /** Under the composer, e.g. "Messages can't be edited or deleted once sent. Mei can read them." */
  note?: string;
  nowIso: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [now, setNow] = useState(() => new Date(nowIso));
  const logRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  // When the other side last read the chat, for "✓ Sent" / "✓✓ Seen" on your own messages.
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const showStatus = viewer.role !== "parent";

  // The teacher's messages sit on one side and the student's on the other. The parent sees their child's on the right.
  const rightRole = viewer.role === "teacher" ? "teacher" : "learner";
  const nameFor = (m: ChatMessage) => {
    if (m.role === rightRole && viewer.role !== "parent") return "You";
    return m.role === "teacher" ? teacherFirst : studentFirst;
  };

  // Live: new messages appear without refreshing (Realtime only sends rows this person may read).
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel(`chat:${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = fromRow(payload.new as Message);
        setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
        setNow(new Date());
        if (document.visibilityState === "visible") markChatRead(conversationId).then(() => window.dispatchEvent(new Event("vt:chat-read")));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [conversationId]);

  // "Seen": checked on opening, every 15 seconds while the chat is on screen, and when a reply arrives
  // (whoever replies has read what came before).
  useEffect(() => {
    if (!showStatus) return;
    let stop = false;
    const check = () =>
      document.visibilityState === "visible" &&
      chatSeenAt(conversationId)
        .then((r) => !stop && setSeenAt(r.seenAt))
        .catch(() => {});
    check();
    const t = setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
  }, [conversationId, showStatus, messages.length]);

  // Opening the chat (and coming back to the tab) counts as reading it.
  useEffect(() => {
    const read = () => document.visibilityState === "visible" && markChatRead(conversationId).then(() => window.dispatchEvent(new Event("vt:chat-read")));
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [conversationId]);

  // Stay at the newest message unless the reader scrolled up.
  useEffect(() => {
    const el = logRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Your newest message the other side has read gets the time it was seen.
  const lastSeenId = useMemo(() => {
    if (!seenAt) return null;
    const mine = messages.filter((m) => m.role === rightRole && Date.parse(m.at) <= Date.parse(seenAt));
    return mine.at(-1)?.id ?? null;
  }, [messages, seenAt, rightRole]);

  const groups = useMemo(() => {
    const out: { day: string; items: ChatMessage[] }[] = [];
    for (const m of messages) {
      const day = dayLabel(m.at, now, zone);
      if (out.at(-1)?.day === day) out.at(-1)!.items.push(m);
      else out.push({ day, items: [m] });
    }
    return out;
  }, [messages, now, zone]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label={`Messages with ${viewer.role === "teacher" ? studentFirst : teacherFirst}`}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-[#FCFBF9] px-5 py-5 max-sm:px-3.5"
      >
        {messages.length === 0 && (
          <p className="m-auto max-w-[360px] text-center text-[15px] leading-[1.6] text-muted">
            No messages yet.{" "}
            {viewer.role === "parent" ? `When ${studentFirst} and ${teacherFirst} message each other, you'll see it here.` : "Say hello, share homework, or ask a question."}
          </p>
        )}
        {groups.map((g) => (
          <div key={g.day} className="flex flex-col gap-2.5">
            <p className="my-2 text-center text-xs font-semibold tracking-[0.06em] text-muted uppercase">{g.day}</p>
            {g.items.map((m) =>
              m.role === "system" ? (
                <p key={m.id} className="mx-auto my-0.5 rounded-full bg-sky-tint px-3 py-1.5 text-center text-[13px] font-semibold text-brand-dark">
                  {m.event ? eventLine(m.event, m.eventAt, zone) : m.body}
                </p>
              ) : (
                <Bubble
                  key={m.id}
                  m={m}
                  right={m.role === rightRole}
                  who={nameFor(m)}
                  at={time(m.at, zone)}
                  conversationId={conversationId}
                  status={
                    showStatus && m.role === rightRole
                      ? seenAt && Date.parse(m.at) <= Date.parse(seenAt)
                        ? { seen: true, label: m.id === lastSeenId ? `Seen ${time(seenAt, zone)}` : "Seen" }
                        : { seen: false, label: "Sent" }
                      : null
                  }
                />
              ),
            )}
          </div>
        ))}
      </div>
      {viewer.role !== "parent" && (
        <Composer
          conversationId={conversationId}
          placeholder={placeholder ?? "Write a message"}
          note={note}
          onSent={(m) => {
            atBottom.current = true;
            setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
          }}
        />
      )}
    </div>
  );
}

function Bubble({
  m,
  right,
  who,
  at,
  conversationId,
  status,
}: {
  m: ChatMessage;
  right: boolean;
  who: string;
  at: string;
  conversationId: string;
  /** Only on your own messages: sent, or seen by the other side. */
  status: { seen: boolean; label: string } | null;
}) {
  return (
    <div className={`flex max-w-[72%] flex-col gap-1 max-sm:max-w-[86%] ${right ? "items-end self-end" : "items-start self-start"}`}>
      <div
        className={`px-3.5 py-2.5 text-[15px] leading-[1.5] break-words ${
          right ? "rounded-[18px_18px_6px_18px] bg-brand text-white" : "rounded-[18px_18px_18px_6px] border border-line bg-white text-ink"
        }`}
      >
        {m.file && <Attachment conversationId={conversationId} messageId={m.id} file={m.file} onBrand={right} />}
        {m.body && <span className="whitespace-pre-line">{m.body}</span>}
      </div>
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        {who} · {at}
        {status && (
          <>
            {" · "}
            <span className={`inline-flex items-center gap-0.5 ${status.seen ? "font-semibold text-brand" : ""}`}>
              <Ticks double={status.seen} />
              {status.label}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

/** ✓ for sent, ✓✓ for seen. Decorative: the word next to it says the same. */
function Ticks({ double }: { double: boolean }) {
  return (
    <svg aria-hidden="true" width={double ? 18 : 12} height="12" viewBox={double ? "0 0 18 12" : "0 0 12 12"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 6.5 4.5 9.5 10.5 2.5" />
      {double && <path d="M7.5 9.5 16.5 2.5" />}
    </svg>
  );
}

/** Photos show inline; PDFs as a button. Both load through a 5-minute private link. */
function Attachment({ conversationId, messageId, file, onBrand }: { conversationId: string; messageId: string; file: NonNullable<ChatMessage["file"]>; onBrand: boolean }) {
  const isImage = file.type.startsWith("image/") && file.type !== "image/heic";
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isImage) return;
    chatFileUrl(conversationId, messageId).then((r) => (r.ok ? setUrl(r.url) : setError(r.error)));
  }, [conversationId, messageId, isImage]);

  async function open() {
    const r = await chatFileUrl(conversationId, messageId);
    if (r.ok) window.open(r.url, "_blank", "noopener,noreferrer");
    else setError(r.error);
  }

  return (
    <span className="mb-1.5 flex flex-col gap-1.5">
      {isImage && url ? (
        <button type="button" onClick={open} className="block cursor-zoom-in overflow-hidden rounded-xl border-0 bg-transparent p-0" aria-label={`Open ${file.name}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, not a static asset */}
          <img src={url} alt={file.name} className="block max-h-[280px] max-w-full rounded-xl object-contain" />
        </button>
      ) : (
        <button
          type="button"
          onClick={open}
          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-0 px-3 py-2.5 text-left text-sm font-semibold ${onBrand ? "bg-white/85 text-ink" : "bg-surface text-ink"}`}
        >
          <PaperclipIcon size={18} />
          <span className="min-w-0 truncate">{file.name}</span>
        </button>
      )}
      {error && <span className="text-xs font-semibold text-[#B42318]">{error}</span>}
    </span>
  );
}

function Composer({ conversationId, placeholder, note, onSent }: { conversationId: string; placeholder: string; note?: string; onSent: (m: ChatMessage) => void }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  function pick(f: File | undefined) {
    setError("");
    if (!f) return;
    if (!ACCEPT.split(",").includes(f.type)) return setError("Send a photo (JPG, PNG, WebP or HEIC) or a PDF.");
    if (f.size > MAX_FILE) return setError("That file is over 10 MB. Try a smaller photo or PDF.");
    setFile(f);
  }

  function send() {
    if (pending) return;
    const body = text.trim();
    if (!body && !file) return;
    if (body.length > MAX) return setError(`Keep messages to ${MAX.toLocaleString()} characters or fewer.`);
    setError("");
    start(async () => {
      try {
        let uploaded: { path: string; name: string } | null = null;
        if (file) {
          const ticket = await startChatUpload(conversationId, { name: file.name, type: file.type, size: file.size });
          if (!ticket.ok) return setError(ticket.error);
          const { error: upErr } = await createClient().storage.from("chat-files").uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
          if (upErr) return setError("The file didn't upload. Check your connection and try again.");
          uploaded = { path: ticket.path, name: file.name };
        }
        const res = await sendChatMessage(conversationId, { body, file: uploaded });
        if (!res.ok) return setError(res.error);
        setText("");
        setFile(null);
        if (fileRef.current) fileRef.current.value = "";
        onSent(res.message);
        boxRef.current?.focus();
      } catch {
        setError("Check your connection and try again.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line bg-white px-5 pt-3.5 pb-4 max-sm:px-3">
      {file && (
        <div className="flex items-center gap-2 self-start rounded-xl bg-surface px-3 py-2 text-sm">
          <PaperclipIcon size={16} />
          <span className="max-w-[220px] truncate font-semibold">{file.name}</span>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              if (fileRef.current) fileRef.current.value = "";
            }}
            className="min-h-8 cursor-pointer rounded-lg border-0 bg-transparent px-2 font-semibold text-muted hover:text-ink"
          >
            Remove<span className="sr-only"> {file.name}</span>
          </button>
        </div>
      )}
      <form
        className="flex items-end gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files?.[0])} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach a photo or PDF"
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-line-strong bg-white text-ink hover:border-ink"
        >
          <PaperclipIcon />
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Message</span>
          <textarea
            ref={boxRef}
            rows={2}
            value={text}
            maxLength={MAX + 200}
            placeholder={placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends on a computer; Shift+Enter makes a new line. Phones use the Send button.
              if (e.key === "Enter" && !e.shiftKey && !touch && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            className="box-border block w-full resize-none rounded-xl border border-line-strong px-3.5 py-2.5 text-[15px] leading-[1.4] focus:border-brand focus:outline-2 focus:outline-offset-1 focus:outline-brand"
          />
        </label>
        <button
          type="submit"
          disabled={pending || (!text.trim() && !file)}
          className="min-h-11 flex-none cursor-pointer rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ButtonSpinner pending={pending} pendingLabel="Sending…">
            Send
          </ButtonSpinner>
        </button>
      </form>
      {text.length > MAX - 200 && (
        <p className={`m-0 text-right text-xs ${text.length > MAX ? "font-semibold text-[#B42318]" : "text-muted"}`}>
          {text.length.toLocaleString()} / {MAX.toLocaleString()}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
          {error}
        </p>
      )}
      {note && <p className="m-0 text-center text-xs text-muted">{note}</p>}
    </div>
  );
}

/** "Tell Vikidemy" / "Report": what's wrong and an optional note. */
export function ReportChat({ conversationId, label, className = "" }: { conversationId: string; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ChatReportReason | "">("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer border-0 bg-transparent p-0 font-semibold text-brand-dark underline underline-offset-2 ${className}`}>
        {label}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-labelledby={`report-${conversationId}`}
        className="m-auto w-[min(480px,calc(100vw-32px))] rounded-3xl border-0 p-0 backdrop:bg-ink/40"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`report-${conversationId}`} className="m-0 text-xl font-semibold">
            {done ? "Thank you" : "Tell Vikidemy about this chat"}
          </h2>
          {done ? (
            <p className="m-0 text-[15px] leading-[1.6] text-muted">We&apos;ve got your report and will look at this chat. If anyone is in danger right now, call your local emergency number (112 in Nigeria).</p>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reason) return setError("Choose what's wrong.");
                start(async () => {
                  const r = await reportChat(conversationId, { reason, note }).catch(() => ({ ok: false as const, error: "Check your connection and try again." }));
                  if (r.ok) setDone(true);
                  else setError(r.error);
                });
              }}
            >
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 p-0 text-[15px] font-semibold">What&apos;s wrong?</legend>
                {(Object.entries(CHAT_REPORT_REASONS) as [ChatReportReason, string][]).map(([k, v]) => (
                  <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3.5 text-[15px] has-[:checked]:border-brand has-[:checked]:bg-sky-tint">
                    <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="size-4 accent-[var(--color-brand)]" />
                    {v}
                  </label>
                ))}
              </fieldset>
              <label className="flex flex-col gap-1.5 text-[15px] font-semibold">
                Anything else we should know? (optional)
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="box-border w-full resize-none rounded-xl border border-line-strong px-3.5 py-2.5 text-[15px] font-normal"
                />
              </label>
              <p className="m-0 text-[13px] leading-[1.5] text-muted">Vikidemy will read this chat to look into your report. Nobody else is told who reported it.</p>
              {error && (
                <p role="alert" className="m-0 text-sm font-semibold text-[#B42318]">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={pending} className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
                  <ButtonSpinner pending={pending} pendingLabel="Sending…">
                    Send report
                  </ButtonSpinner>
                </button>
                <button type="button" onClick={() => setOpen(false)} className="min-h-11 cursor-pointer rounded-[10px] border border-line-strong bg-white px-5 text-[15px] font-semibold">
                  Cancel
                </button>
              </div>
            </form>
          )}
          {done && (
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 cursor-pointer self-start rounded-[10px] border border-line-strong bg-white px-5 text-[15px] font-semibold">
              Close
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
