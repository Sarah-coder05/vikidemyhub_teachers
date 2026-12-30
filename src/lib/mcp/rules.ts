/** Pure helpers for the connector's tools (no database), so they can be unit-tested. */

export type StudentRef = { id: string; name: string };

/**
 * Finds one of the tutor's students from what the tutor typed: an exact id, or a name ("grace", "Grace Okafor").
 * Exact full-name matches win over first-name or partial matches.
 */
export function matchStudent(
  students: StudentRef[],
  query: string,
): { student: StudentRef } | { error: string } {
  const q = query.trim().toLowerCase();
  if (!q) return { error: "Say which student." };
  const byId = students.find((s) => s.id.toLowerCase() === q);
  if (byId) return { student: byId };
  const exact = students.filter((s) => s.name.toLowerCase() === q);
  if (exact.length === 1) return { student: exact[0] };
  const starts = students.filter((s) => s.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)) || s.name.toLowerCase().startsWith(q));
  const pool = exact.length > 1 ? exact : starts.length ? starts : students.filter((s) => s.name.toLowerCase().includes(q));
  if (pool.length === 1) return { student: pool[0] };
  if (pool.length > 1) {
    return { error: `More than one student matches "${query}": ${pool.map((s) => `${s.name} [student ${s.id}]`).join(", ")}. Use the student id.` };
  }
  return { error: `None of your students is called "${query}".` };
}

/** The connector's words for an assignment copy's status. */
export function assignmentStatusLabel(status: string, late: boolean): string {
  if (status === "handed_in") return late ? "handed in late, waiting to be marked" : "handed in, waiting to be marked";
  if (status === "marked") return late ? "marked (handed in late)" : "marked";
  return "set, not handed in yet";
}

/** "8/10", "7.5/10", or "8" when the assignment has no total. */
export function scoreText(score: number | null, outOf: number | null): string | null {
  if (score === null || score === undefined) return null;
  const s = Number.isInteger(Number(score)) ? String(Number(score)) : Number(score).toFixed(1);
  return outOf ? `${s}/${outOf}` : s;
}

type MarkQuestion = { position: number; text: string; correct: number | null; marks: number };
type Submission = { answers: Record<string, number> | null; submitted_at: string | null };

/**
 * Questions students got wrong (or left blank) most often, among submitted copies. Questions the tutor hasn't
 * given a correct answer for are skipped. Most-missed first; only questions at least one student missed.
 */
export function mostMissed(questions: MarkQuestion[], submissions: Submission[], limit = 3) {
  const done = submissions.filter((s) => s.submitted_at);
  if (!done.length) return [];
  return questions
    .filter((q) => q.correct !== null && q.correct !== undefined)
    .map((q) => {
      const missed = done.filter((s) => (s.answers ?? {})[String(q.position)] !== q.correct).length;
      return { position: q.position, text: q.text, missed, of: done.length };
    })
    .filter((q) => q.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.position - b.position)
    .slice(0, limit);
}

/** The student can see the right answers: straight after submitting (reveal "immediate") or once released. */
export function answersReleased(reveal: string, r: { submitted_at: string | null; released_at: string | null }) {
  return Boolean(r.released_at) || (reveal === "immediate" && Boolean(r.submitted_at));
}

type ChatMessage = { conversation_id: string; sender_user_id: string | null; sender_role: string; body: string | null; attachment_name: string | null; created_at: string };

/**
 * Unread messages per chat for `me`: from anyone else, not system notes, after my last read. Same rule as the
 * app's chat_overview. Returns chats with at least one unread message, newest first, with a 140-character preview.
 */
export function unreadByChat(messages: ChatMessage[], lastRead: Map<string, string>, me: string) {
  const byChat = new Map<string, { count: number; latest: ChatMessage }>();
  for (const m of messages) {
    if (m.sender_role === "system" || m.sender_user_id === me) continue;
    const read = lastRead.get(m.conversation_id);
    if (read && m.created_at <= read) continue;
    const cur = byChat.get(m.conversation_id);
    if (!cur) byChat.set(m.conversation_id, { count: 1, latest: m });
    else {
      cur.count += 1;
      if (m.created_at > cur.latest.created_at) cur.latest = m;
    }
  }
  return [...byChat.entries()]
    .map(([id, v]) => ({ conversationId: id, count: v.count, at: v.latest.created_at, preview: preview(v.latest) }))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** The first 140 characters of a message, or the file name for a file with no text. */
export function preview(m: { body: string | null; attachment_name: string | null }): string {
  const body = (m.body ?? "").replace(/\s+/g, " ").trim();
  if (!body) return m.attachment_name ? `[file: ${m.attachment_name}]` : "";
  return body.length > 140 ? `${body.slice(0, 140)}…` : body;
}
