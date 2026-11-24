import Image from "next/image";
import { BellIcon, PlusIcon, TaskIcon } from "@/components/icons";

const cardShape = "rounded-[28px_28px_28px_6px]";

const statuses = [
  { label: "Upcoming", cls: "bg-white text-muted" },
  { label: "Starting soon", cls: "vt-blink bg-sky-tint text-brand-dark" },
  { label: "Live", cls: "bg-ink text-white" },
  { label: "Log pending", cls: "bg-warn-tint text-ink" },
  { label: "Done", cls: "bg-white text-ink" },
];

export function Features() {
  return (
    <section
      id="features"
      className="mx-auto flex max-w-[1200px] flex-col gap-14 px-6 pt-28 pb-24 max-sm:pt-20"
    >
      <div className="vt-reveal flex max-w-[680px] flex-col gap-4">
        <h2 className="m-0 text-[clamp(32px,3.6vw,44px)] leading-[1.12] font-normal tracking-[-0.025em]">
          Everything you need to teach your own students online
        </h2>
        <p className="m-0 text-lg leading-[1.6] text-muted">
          You bring the students. Vikidemy gives you the tools to schedule, teach and keep track, all in one
          dashboard.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 min-[901px]:grid-cols-3">
        {/* Students: large photo card */}
        <div
          className={`vt-reveal relative min-h-[400px] overflow-hidden bg-ink min-[901px]:col-span-2 ${cardShape}`}
        >
          <Image
            src="/landing/tutor-planning.jpg"
            alt="A tutor planning lessons at her laptop"
            fill
            sizes="(max-width: 900px) 100vw, 780px"
            className="object-cover object-[30%_40%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(16,24,40,0)_35%,rgba(16,24,40,0.78)_100%)] max-sm:bg-[linear-gradient(180deg,rgba(16,24,40,0.2)_0%,rgba(16,24,40,0.85)_100%)]" />
          <div className="absolute top-6 right-6 bottom-6 flex w-[min(300px,70%)] flex-col justify-between gap-4 text-white max-sm:left-6 max-sm:w-auto">
            <div className="flex flex-col gap-2.5">
              <h3 className="m-0 text-2xl font-semibold tracking-[-0.01em]">Your students, organised</h3>
              <p className="m-0 text-base leading-[1.6] text-line">
                Learners sign up from your link. See each one&apos;s subject, level and class credits left in one place.
              </p>
            </div>
            <div
              aria-hidden="true"
              className="vt-bob flex flex-col gap-2 rounded-2xl bg-white p-3 text-ink shadow-[0_12px_30px_rgba(0,0,0,0.25)]"
            >
              <div className="flex items-center gap-2.5">
                <Image
                  src="/landing/student-grace.jpg"
                  alt=""
                  width={32}
                  height={32}
                  className="size-8 rounded-full object-cover"
                />
                <span className="flex-1 text-sm font-semibold">Grace Lin</span>
                <span className="text-xs text-muted">English</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">
                  TA
                </span>
                <span className="flex-1 text-sm font-semibold">Tobi Adeyemi</span>
                <span className="text-xs text-muted">Maths</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 rounded-[10px] border-[1.5px] border-dashed border-line-dashed p-2 text-[13px] font-semibold text-brand">
                <PlusIcon size={16} />
                Share your link
              </div>
            </div>
          </div>
        </div>

        {/* Booking */}
        <div className={`vt-reveal flex flex-col gap-3.5 bg-surface p-7 ${cardShape}`}>
          <h3 className="m-0 text-xl font-semibold tracking-[-0.01em]">Booking on your terms</h3>
          <p className="m-0 text-base leading-[1.6] text-muted">
            Set the hours you&apos;re free. Students book open slots, and everyone sees the time in their own timezone.
          </p>
          <div aria-hidden="true" className="mt-auto flex flex-col gap-2.5 rounded-2xl bg-white p-3.5">
            <p className="m-0 text-[13px] font-semibold">Thursday, 19 Nov</p>
            <div className="grid grid-cols-3 gap-2 text-center text-[13px] font-semibold">
              {["3:00", "4:00", "5:00"].map((t, i) => (
                <span
                  key={t}
                  className="vt-slot rounded-lg border border-line py-2"
                  style={{ animationDelay: `${i * 2.5}s` }}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Sessions tracked */}
        <div className={`vt-reveal flex flex-col gap-3.5 bg-surface p-7 ${cardShape}`}>
          <h3 className="m-0 text-xl font-semibold tracking-[-0.01em]">Every session tracked</h3>
          <p className="m-0 text-base leading-[1.6] text-muted">
            See what&apos;s upcoming, starting soon, live or missed. Classes that need a log are flagged so nothing
            slips.
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {statuses.map((s) => (
              <span key={s.label} className={`rounded-full px-3 py-[7px] text-[13px] font-semibold ${s.cls}`}>
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {/* Logs photo card */}
        <div className={`vt-reveal relative min-h-[340px] overflow-hidden bg-ink text-white min-[901px]:col-span-2 ${cardShape}`}>
          <Image
            src="/landing/tutor-headset.jpg"
            alt="A tutor with a headset holding up her lesson notes"
            fill
            sizes="(max-width: 900px) 100vw, 780px"
            className="object-cover object-[55%_30%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(16,24,40,0)_30%,rgba(16,24,40,0.85)_100%)]" />
          <div className="absolute right-6 bottom-6 left-6 flex flex-col gap-2">
            <h3 className="m-0 text-xl font-semibold">Session logs and progress</h3>
            <p className="m-0 text-[15px] leading-[1.55] text-line">
              Note the topic, performance and homework after each class. Share progress with parents.
            </p>
          </div>
        </div>

        {/* Coming soon */}
        <div
          className={`vt-reveal flex flex-col gap-3.5 border-[1.5px] border-dashed border-line-dashed bg-white p-7 ${cardShape}`}
        >
          <div className="flex items-center justify-between">
            <span className="flex size-[52px] items-center justify-center rounded-[14px] bg-surface text-muted">
              <TaskIcon size={26} strokeWidth={1.8} />
            </span>
            <span className="rounded-full bg-surface px-2.5 py-1.5 text-xs font-semibold text-muted">Coming soon</span>
          </div>
          <h3 className="mt-1.5 mb-0 text-xl font-semibold tracking-[-0.01em]">Assessments and curriculum</h3>
          <p className="m-0 text-base leading-[1.6] text-muted">
            Set tests with auto-marked multiple choice, collect photo answers, and teach from Nigerian, Cambridge and
            American curricula.
          </p>
        </div>

        {/* Reminders */}
        <div className={`vt-reveal flex flex-col gap-3.5 bg-sky-tint p-7 min-[901px]:col-span-2 ${cardShape}`}>
          <span className="flex size-[52px] items-center justify-center rounded-[14px] bg-white text-brand">
            <BellIcon size={26} strokeWidth={1.8} />
          </span>
          <h3 className="mt-1.5 mb-0 text-xl font-semibold tracking-[-0.01em]">Reminders sent for you</h3>
          <p className="m-0 text-base leading-[1.6] text-muted">
            Students and parents get an email before each class, so fewer people forget to show up.
          </p>
        </div>
      </div>
    </section>
  );
}
