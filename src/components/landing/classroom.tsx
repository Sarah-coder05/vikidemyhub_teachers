import { DevicesIcon, NoDownloadIcon, PenIcon } from "@/components/icons";
import { ClassroomDemo } from "./classroom-demo";

const points = [
  { Icon: NoDownloadIcon, title: "Nothing to download", body: "It runs in Chrome, Safari or any modern browser." },
  { Icon: DevicesIcon, title: "Laptop, tablet or phone", body: "Students join from whatever device they have at home." },
  { Icon: PenIcon, title: "Teach the way you like", body: "Share your screen, show your book, and talk it through." },
];

export function Classroom() {
  return (
    <section id="classroom" className="bg-navy text-white">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-6 py-[104px] max-sm:py-20">
        <div className="vt-reveal flex flex-wrap items-end justify-between gap-6">
          <h2 className="m-0 max-w-[620px] text-[clamp(32px,3.8vw,48px)] leading-[1.1] font-normal tracking-[-0.025em]">
            Your classroom, built right in.
          </h2>
          <p className="m-0 max-w-[420px] text-lg leading-[1.6] text-on-dark">
            Teach face to face on Vikidemy. Your student clicks Join from their dashboard, with no app to install and
            no link to share.
          </p>
        </div>

        <ClassroomDemo />

        <div className="vt-reveal grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-6">
          {points.map(({ Icon, title, body }) => (
            <div key={title} className="flex items-start gap-3.5">
              <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-navy-raised text-sky-light">
                <Icon size={22} />
              </span>
              <div>
                <h3 className="m-0 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 mb-0 text-[15px] leading-[1.6] text-on-dark">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
