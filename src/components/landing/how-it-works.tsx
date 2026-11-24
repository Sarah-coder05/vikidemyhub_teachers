import Image from "next/image";
import { CheckIcon } from "@/components/icons";

const steps = [
  { title: "Create your account", body: "Sign up free, then add your bank account and your price per class. No approval needed." },
  { title: "Share your link", body: "Send your profile link to learners. They sign up and buy class credits for your classes." },
  { title: "Set your availability", body: "Choose the hours you teach. Students pick a slot that works for them." },
  { title: "Teach live", body: "When it's time, you both click Join and class starts in the browser." },
];

export function HowItWorks() {
  return (
    <section id="how" className="bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-6 py-[104px] max-sm:py-20">
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-9">
          <h2 className="vt-reveal m-0 text-[clamp(32px,3.6vw,44px)] leading-[1.12] font-normal tracking-[-0.025em]">
            Teaching your first class takes minutes
          </h2>
          <ol className="relative m-0 flex list-none flex-col gap-7 p-0">
            <span aria-hidden="true" className="vt-line absolute top-[22px] bottom-[22px] left-[21px] w-0.5 bg-sky" />
            {steps.map((s, i) => {
              const last = i === steps.length - 1;
              return (
                <li key={s.title} className="vt-reveal relative flex items-start gap-5">
                  <span
                    className={`box-border flex size-11 flex-none items-center justify-center rounded-full font-semibold ${
                      last ? "bg-sky text-ink" : "border-2 border-sky bg-white text-brand"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="mt-2 mb-0 text-[19px] font-semibold">{s.title}</h3>
                    <p className="mt-1.5 mb-0 text-base leading-[1.6] text-muted">{s.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="vt-reveal relative min-w-0 flex-[1_1_460px]">
          <Image
            src="/landing/student-desk.jpg"
            alt="A student's desk with a book open and a tutor on the laptop screen"
            width={1264}
            height={843}
            sizes="(max-width: 1000px) 100vw, 560px"
            className="block aspect-[4/3] w-full rounded-[32px_32px_32px_8px] object-cover"
          />
          <div className="vt-float absolute bottom-7 -left-4 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_12px_30px_rgba(16,24,40,0.16)] max-sm:left-3">
            <span className="flex size-9 items-center justify-center rounded-full bg-sky-tint text-brand">
              <CheckIcon size={18} strokeWidth={2.2} />
            </span>
            <span className="flex flex-col leading-[1.3]">
              <span className="text-sm font-semibold">Grace joined the class</span>
              <span className="text-xs text-muted">From her laptop, no app needed</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
