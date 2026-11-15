import { Fragment } from "react";

const subjects = [
  "Mathematics",
  "English",
  "Physics",
  "Chemistry",
  "Phonics",
  "French",
  "Coding",
  "IELTS prep",
  "WAEC and JAMB",
  "Checkpoint and IGCSE",
  "Music",
];

function SubjectRow({ hidden = false }: { hidden?: boolean }) {
  return (
    <div className="flex items-center gap-10" aria-hidden={hidden || undefined}>
      {subjects.map((s) => (
        <Fragment key={s}>
          <span>{s}</span>
          <span aria-hidden="true" className="text-sky">
            ●
          </span>
        </Fragment>
      ))}
    </div>
  );
}

export function SubjectMarquee() {
  return (
    <section aria-label="Subjects you can teach" className="overflow-hidden bg-surface py-[22px]">
      <div className="vt-marquee flex w-max gap-10 text-[17px] whitespace-nowrap text-muted">
        <SubjectRow />
        <SubjectRow hidden />
      </div>
    </section>
  );
}
