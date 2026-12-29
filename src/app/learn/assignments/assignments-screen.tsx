import { notFound } from "next/navigation";
import { scoreLabel, studentChip } from "@/lib/assignment-rules";
import { studentCopies } from "@/lib/assignments";
import { dueLabel } from "@/lib/assignment-view";
import { getLearnerContext } from "@/lib/learner-context";
import { classTime } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import { LearnerShell } from "../shell";
import { LearnerAssignments, type LearnerItem } from "./learner-assignments";

/** Assignments in the learner area: the student hands in; a parent sees the chosen child's, read-only. */
export async function AssignmentsScreen({ openId }: { openId: string | null }) {
  const ctx = await getLearnerContext();
  const s = ctx.selected;
  const zone = ctx.zone;
  const copies = s ? await studentCopies(s.id) : [];
  if (openId && !copies.some((c) => c.recipient.id === openId)) notFound();
  const readOnly = !(ctx.viewer === "child" || s?.is_self);

  const teacherIds = [...new Set(copies.map((c) => c.assignment.teacher_id))];
  const { data: teachers } = teacherIds.length ? await createAdminClient().from("teachers").select("id, full_name").in("id", teacherIds) : { data: [] };
  const firstOf = new Map((teachers ?? []).map((t) => [t.id, t.full_name?.split(" ")[0] ?? "your teacher"]));
  const at = (iso: string | null) => (iso ? classTime(iso, zone, { weekday: "short" }) : null);

  // To do first (soonest due), then waiting, then marked (newest first).
  const order = { set: 0, handed_in: 1, marked: 2 } as const;
  const sorted = [...copies].sort((a, b) =>
    order[a.recipient.status] - order[b.recipient.status] ||
    (a.recipient.status === "marked" ? (b.recipient.marked_at ?? "").localeCompare(a.recipient.marked_at ?? "") : a.assignment.due_at.localeCompare(b.assignment.due_at)),
  );
  const items: (LearnerItem & { teacherFirst: string })[] = sorted.map(({ recipient: r, assignment: a, files }) => {
    const teacherFirst = firstOf.get(a.teacher_id) ?? "your teacher";
    return {
      id: r.id,
      status: r.status,
      title: a.title,
      whenLabel: r.status === "set" ? dueLabel(a.due_at, zone) : r.status === "handed_in" ? `Handed in ${at(r.handed_in_at)}` : `Marked ${at(r.marked_at)}`,
      chip: studentChip(r, a.score_out_of, teacherFirst),
      instructions: a.instructions,
      worksheetName: a.worksheet_name,
      files,
      text: r.text_answer,
      note: r.note,
      allowFiles: a.allow_files,
      allowText: a.allow_text,
      scoreLabel: scoreLabel(r.score === null ? null : Number(r.score), a.score_out_of),
      comment: r.comment,
      markedLabel: at(r.marked_at),
      updatedLabel: at(r.score_updated_at),
      teacherFirst,
    };
  });
  const current = items.find((i) => i.id === openId) ?? null;
  const who = !s ? "" : readOnly ? `${s.first_name}'s assignments` : "Assignments";
  const from = teacherIds.length === 1 ? `From ${teachers?.[0]?.full_name ?? "your teacher"}` : null;

  return (
    <LearnerShell ctx={ctx} current="assignments">
      <main className="mx-auto box-border flex max-w-[1180px] flex-col gap-4 px-6 py-7 max-sm:px-0 max-sm:py-0">
        <header className={`max-sm:px-4 max-sm:pt-5 ${current ? "max-sm:hidden" : ""}`}>
          <h1 className="m-0 text-[clamp(26px,3.4vw,32px)] font-medium tracking-[-0.02em]">{who || "Assignments"}</h1>
          <p className="m-0 text-[15px] text-muted">
            {readOnly ? `You can see everything ${s?.first_name ?? "your child"} is set, hands in and gets back.` : (from ?? "Work from your teacher.")}
          </p>
        </header>
        {!s || items.length === 0 ? (
          <p className="m-0 rounded-3xl bg-white p-6 text-[15px] text-muted max-sm:mx-4">
            {readOnly ? `No assignments for ${s?.first_name ?? "your child"} yet.` : "No assignments yet. When your teacher sets one, it shows up here."}
          </p>
        ) : (
          <LearnerAssignments items={items} openId={current?.id ?? null} readOnly={readOnly} teacherFirst={current?.teacherFirst ?? items[0].teacherFirst} />
        )}
      </main>
    </LearnerShell>
  );
}
