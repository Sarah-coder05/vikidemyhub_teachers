import Image from "next/image";
import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarCheckIcon,
  HangUpIcon,
  MicIcon,
  PlayIcon,
  ScreenIcon,
  VideoIcon,
} from "@/components/icons";
import { LiveClock } from "./live-clock";

const rotatingWords = ["your classes.", "your students.", "your payments.", "your tutoring.", "your classes."];

export function Hero() {
  return (
    <section
      id="top"
      className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-6 pt-[72px] pb-24"
    >
      <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6">
        <h1 className="vt-in vt-d1 m-0 text-[clamp(40px,5.2vw,64px)] leading-[1.15] font-normal tracking-[-0.03em]">
          <span className="sr-only">One place to run your tutoring.</span>
          <span aria-hidden="true" className="block">
            One place to run
          </span>
          <span aria-hidden="true" className="block h-[1.15em] overflow-hidden">
            <span className="vt-words flex flex-col font-medium text-sky">
              {rotatingWords.map((w, i) => (
                <span key={i} className="block h-[1.15em] whitespace-nowrap">
                  {w}
                </span>
              ))}
            </span>
          </span>
          <span aria-hidden="true" className="vt-sweep mt-1.5 block h-1.5 w-[180px] rounded-full bg-sky" />
        </h1>

        <p className="vt-in vt-d2 m-0 max-w-[520px] text-[19px] leading-[1.6] text-muted">
          Share your link, sell class credits and teach live in the browser. Learners book your free slots, and you get
          paid straight to your bank. No Zoom links, no chasing payments.
        </p>

        <div className="vt-in vt-d3 flex flex-wrap gap-3 pt-2">
          <Link
            href="/signup"
            className="inline-flex min-h-[52px] items-center gap-2.5 rounded-lg bg-brand px-6 py-4 text-base font-semibold text-white hover:bg-brand-dark"
          >
            Start free
            <ArrowRightIcon size={18} />
          </Link>
          <a
            href="#classroom"
            className="inline-flex min-h-[52px] items-center gap-2.5 rounded-lg border border-line-strong bg-white px-[22px] py-4 text-base font-semibold text-ink hover:border-ink"
          >
            <span className="inline-flex size-[26px] items-center justify-center rounded-full bg-ink text-white">
              <PlayIcon size={12} />
            </span>
            See a class in action
          </a>
        </div>

        <div className="vt-in vt-d4 flex items-center gap-3.5 pt-1">
          <div className="flex">
            {["/landing/avatar-tutor.jpg", "/landing/avatar-2.jpg", "/landing/avatar-3.jpg"].map((src, i) => (
              <Image
                key={src}
                src={src}
                alt=""
                width={40}
                height={40}
                className={`size-10 rounded-full border-[3px] border-white object-cover ${i > 0 ? "-ml-3" : ""}`}
              />
            ))}
          </div>
          <p className="m-0 text-sm leading-[1.45] text-muted">
            Free to join, no monthly fees.
            <br />
            We only earn when you do.
          </p>
        </div>
      </div>

      <DashboardPreview />
    </section>
  );
}

function DashboardPreview() {
  return (
    <div className="relative min-w-0 flex-[1_1_500px] pb-12 max-sm:pb-0" aria-hidden="true">
      <div className="vt-in vt-d2 rounded-[32px_32px_32px_8px] bg-surface p-7 max-sm:p-4">
        <div className="flex flex-col gap-5 rounded-[20px] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_12px_32px_rgba(16,24,40,0.08)] max-sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Image
                src="/landing/avatar-tutor.jpg"
                alt=""
                width={44}
                height={44}
                className="size-11 rounded-full object-cover"
              />
              <div>
                <p className="m-0 text-[13px] text-muted">Monday, 16 November</p>
                <p className="mt-0.5 mb-0 text-[19px] font-semibold tracking-[-0.01em] max-sm:text-base">Good afternoon, Ngozi</p>
              </div>
            </div>
            <span className="rounded-full bg-sky-tint px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-brand-dark max-sm:hidden">
              +₦56,748 paid today
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              ["3", "Sessions today"],
              ["1", "Log pending"],
              ["8", "Students"],
            ].map(([n, label]) => (
              <div key={label} className="rounded-[14px] border border-line p-3.5">
                <p className="m-0 text-[26px] font-semibold">{n}</p>
                <p className="mt-0.5 mb-0 text-[13px] text-muted">{label}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-muted uppercase">Today</p>

            <div className="flex items-center gap-3 rounded-[14px] bg-sky-tint p-3">
              <Image
                src="/landing/student-grace.jpg"
                alt=""
                width={40}
                height={40}
                className="vt-pulse size-10 flex-none rounded-full object-cover"
              />
              <SessionText name="Grace Lin" detail="English · 4:00 – 5:00 PM" />
              <span className="vt-blink text-xs font-semibold whitespace-nowrap text-brand-dark max-[820px]:hidden">
                Starting soon
              </span>
              <span className="rounded-lg bg-brand px-3.5 py-[9px] text-[13px] font-semibold whitespace-nowrap text-white">
                Join class
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-[14px] border border-line p-3">
              <Initials text="TA" dark />
              <SessionText name="Tobi Adeyemi" detail="Mathematics · 6:00 – 7:00 PM" />
              <span className="rounded-full bg-surface px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-muted">
                Upcoming
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-[14px] border border-line p-3">
              <Initials text="ZM" />
              <SessionText name="Zainab Musa" detail="Physics · 11:00 AM – 12:00 PM" />
              <span className="rounded-full bg-warn-tint px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-ink">
                Log pending
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Booking toast */}
      <div className="vt-toast absolute -top-[18px] -right-3 flex items-center gap-2.5 rounded-[14px] bg-white py-2.5 pr-3.5 pl-2.5 shadow-[0_10px_30px_rgba(16,24,40,0.14)] max-[820px]:hidden">
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-sky-tint text-brand">
          <CalendarCheckIcon size={18} />
        </span>
        <span className="flex flex-col leading-[1.3]">
          <span className="text-[13px] font-semibold">New booking</span>
          <span className="text-xs text-muted">Tobi · Thu, 5:00 PM</span>
        </span>
      </div>

      {/* Floating live class card */}
      <div className="vt-float absolute bottom-0 -left-5 flex w-[264px] flex-col gap-2.5 rounded-[20px] bg-navy p-3.5 shadow-[0_16px_40px_rgba(16,24,40,0.25)] max-sm:relative max-sm:left-auto max-sm:mx-auto max-sm:-mt-6">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
            <span className="vt-blink size-2 rounded-full bg-live" />
            Live · <LiveClock startSeconds={1453} />
          </span>
          <span className="text-xs text-on-dark">English with Grace</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Image
            src="/landing/avatar-tutor.jpg"
            alt=""
            width={240}
            height={240}
            className="block h-[86px] w-full rounded-xl object-cover"
          />
          <Image
            src="/landing/student-video.jpg"
            alt=""
            width={240}
            height={300}
            className="vt-speak block h-[86px] w-full rounded-xl object-cover"
          />
        </div>
        <div className="flex justify-center gap-2">
          {[MicIcon, VideoIcon, ScreenIcon].map((Icon, i) => (
            <span key={i} className="flex size-8 items-center justify-center rounded-full bg-navy-raised text-white">
              <Icon size={16} />
            </span>
          ))}
          <span className="flex size-8 items-center justify-center rounded-full bg-danger text-white">
            <HangUpIcon size={16} />
          </span>
        </div>
      </div>
    </div>
  );
}

function SessionText({ name, detail }: { name: string; detail: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="m-0 text-[15px] font-semibold">{name}</p>
      <p className="mt-0.5 mb-0 truncate text-[13px] text-muted">{detail}</p>
    </div>
  );
}

function Initials({ text, dark = false }: { text: string; dark?: boolean }) {
  return (
    <span
      className={`flex size-10 flex-none items-center justify-center rounded-full text-sm font-semibold ${
        dark ? "bg-ink text-white" : "bg-surface text-ink"
      }`}
    >
      {text}
    </span>
  );
}
