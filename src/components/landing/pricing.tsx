import Link from "next/link";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { naira, quoteBundle } from "@/lib/pricing";

const INCLUDED = [
  "Unlimited learners",
  "Your own profile page and link",
  "Bundles, booking and email reminders",
  "Live classes in the browser",
  "Session logs and notes for parents",
  "A breakdown of every payment",
];

// The worked example: 8 classes at ₦8,000 with a 5% bundle discount (same maths as checkout).
const example = quoteBundle(8000, 8, 5);

export function Pricing() {
  const rows: [string, string, boolean?][] = [
    ["Parent pays", naira(example.totalNgn), true],
    ["Paystack card fee", `− ${naira(Math.round(example.paystackFeeKobo / 100))}`],
    ["Vikidemy (5%)", `− ${naira(Math.round(example.vikidemyFeeKobo / 100))}`],
  ];
  return (
    <section id="pricing" className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-6 py-28 max-sm:py-20">
      <div className="vt-reveal flex min-w-0 flex-[1_1_440px] flex-col gap-6">
        <h2 className="m-0 max-w-[560px] text-[clamp(32px,3.6vw,44px)] leading-[1.12] font-normal tracking-[-0.025em]">
          Free to join. We only earn when you do.
        </h2>
        <p className="m-0 max-w-[560px] text-[17px] leading-[1.6] text-muted">
          No monthly fees and no plans. Your first month is free: Vikidemy takes nothing, and you only pay Paystack&apos;s charge. Your month starts
          when your first learner pays. After that, Vikidemy keeps 5% of each payment. The rest goes straight to your bank account the next working
          day.
        </p>
        <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-3 p-0 text-[15px] max-sm:grid-cols-1">
          {INCLUDED.map((t) => (
            <li key={t} className="flex gap-2.5">
              <CheckIcon className="flex-none text-brand" />
              {t}
            </li>
          ))}
        </ul>
        <Link
          href="/signup"
          className="inline-flex min-h-[52px] items-center gap-2.5 self-start rounded-lg bg-brand px-6 py-4 text-base font-semibold text-white hover:bg-brand-dark"
        >
          Start free
          <ArrowRightIcon size={18} />
        </Link>
      </div>

      <div className="vt-reveal relative min-w-0 flex-[1_1_380px] pt-4">
        <span className="absolute -top-1 right-4 z-[1] inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[13px] font-semibold shadow-[0_8px_24px_rgba(16,24,40,0.12)]">
          <CheckIcon size={16} className="text-brand" />
          In your bank next working day
        </span>
        <div className="flex flex-col gap-5 rounded-[28px_28px_28px_6px] bg-navy p-8 text-white max-sm:p-6">
          <p className="m-0 text-[13px] font-semibold tracking-[0.06em] text-sky-light uppercase">Example payment after your first month</p>
          <p className="m-0 text-[17px] leading-[1.5]">A parent buys 8 class credits (8 classes) at ₦8,000 a class, with your 5% bundle discount.</p>
          <dl className="m-0 flex flex-col gap-3 text-[15px]">
            {rows.map(([label, value, strong]) => (
              <div key={label} className={`flex justify-between gap-3 ${strong ? "font-semibold" : "text-on-dark"}`}>
                <dt>{label}</dt>
                <dd className="m-0 tabular-nums">{value}</dd>
              </div>
            ))}
            <div className="mt-1 flex items-end justify-between gap-3 border-t border-white/15 pt-4">
              <dt className="font-semibold">You receive</dt>
              <dd className="m-0 text-[clamp(32px,4vw,44px)] leading-none font-bold text-sky tabular-nums">
                {naira(Math.round(example.teacherReceivesKobo / 100))}
              </dd>
            </div>
          </dl>
          <p className="m-0 text-sm leading-[1.5] text-on-dark">
            You set your own price per class and class credit bundles. Paystack&apos;s fee for Nigerian cards is 1.5% + ₦100, capped at ₦2,000.
          </p>
        </div>
      </div>
    </section>
  );
}
