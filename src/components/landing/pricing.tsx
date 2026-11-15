"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckIcon } from "@/components/icons";
import { siteConfig } from "@/lib/site-config";

type Billing = "monthly" | "yearly";

const { pricing } = siteConfig;
const cardShape = "rounded-[28px_28px_28px_6px]";

export function Pricing() {
  const [billing, setBilling] = useState<Billing>("monthly");
  const period = billing === "yearly" ? "/ year" : "/ month";

  return (
    <section id="pricing" className="mx-auto flex max-w-[1200px] flex-col gap-12 px-6 py-28 max-sm:py-20">
      <div className="vt-reveal flex flex-wrap items-end justify-between gap-6">
        <h2 className="m-0 max-w-[600px] text-[clamp(32px,3.6vw,44px)] leading-[1.12] font-normal tracking-[-0.025em]">
          Start free. Upgrade when you grow.
        </h2>
        <div role="group" aria-label="Billing period" className="inline-flex gap-1 rounded-full bg-surface p-1">
          <BillingButton active={billing === "monthly"} onClick={() => setBilling("monthly")}>
            Monthly
          </BillingButton>
          <BillingButton active={billing === "yearly"} onClick={() => setBilling("yearly")}>
            Yearly{" "}
            <span className="text-xs font-semibold text-brand-dark">Save {pricing.yearlySavingPercent}%</span>
          </BillingButton>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-stretch gap-5">
        {/* Free */}
        <div className={`vt-reveal flex flex-col gap-6 border border-line p-8 ${cardShape}`}>
          <PlanHeading name="Free" tagline="Try it with one student." />
          <Price amount="₦0" suffix="forever" />
          <Link
            href="/signup"
            className="min-h-12 rounded-lg border border-line-strong bg-white px-5 py-3.5 text-center text-base font-semibold text-ink hover:border-ink"
          >
            Start free
          </Link>
          <Features
            items={["1 student", "Scheduling and booking", "Session tracking and logs", "Live classes in the browser"]}
          />
        </div>

        {/* Basic */}
        <div className={`vt-reveal relative flex flex-col gap-6 bg-navy p-8 text-white ${cardShape}`}>
          <span className="absolute top-6 right-6 rounded-full bg-sky px-3 py-1.5 text-xs font-semibold text-ink">
            Most popular
          </span>
          <PlanHeading name="Basic" tagline="For a growing class list." dark />
          <Price amount={`₦${pricing.basic[billing]}`} suffix={period} dark />
          <Link
            href="/signup?plan=basic"
            className="min-h-12 rounded-lg bg-sky px-5 py-3.5 text-center text-base font-semibold text-ink hover:bg-sky-light"
          >
            Choose Basic
          </Link>
          <Features
            dark
            items={[
              pricing.basic.studentLimit,
              "Everything in Free",
              "Email reminders for students",
              "Weekly schedule calendar",
            ]}
          />
        </div>

        {/* Pro */}
        <div className={`vt-reveal flex flex-col gap-6 border border-line p-8 ${cardShape}`}>
          <PlanHeading name="Pro" tagline="The full teaching toolkit." />
          <Price amount={`₦${pricing.pro[billing]}`} suffix={period} />
          <Link
            href="/signup?plan=pro"
            className="min-h-12 rounded-lg bg-brand px-5 py-3.5 text-center text-base font-semibold text-white hover:bg-brand-dark"
          >
            Choose Pro
          </Link>
          <Features
            items={[
              pricing.pro.studentLimit,
              "Everything in Basic",
              { text: "Assessments and auto-marking", soon: true },
              { text: "Curriculum library", soon: true },
            ]}
          />
        </div>
      </div>
    </section>
  );
}

function BillingButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 cursor-pointer rounded-full border-0 px-[18px] py-2.5 text-[15px] ${
        active ? "bg-white font-semibold text-ink shadow-[0_1px_3px_rgba(16,24,40,0.12)]" : "bg-transparent font-medium text-muted"
      }`}
    >
      {children}
    </button>
  );
}

function PlanHeading({ name, tagline, dark = false }: { name: string; tagline: string; dark?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-xl font-semibold">{name}</h3>
      <p className={`m-0 text-[15px] ${dark ? "text-on-dark" : "text-muted"}`}>{tagline}</p>
    </div>
  );
}

function Price({ amount, suffix, dark = false }: { amount: string; suffix: string; dark?: boolean }) {
  return (
    <p className="m-0 flex items-baseline gap-1.5">
      <span className="text-[44px] font-medium tracking-[-0.02em]">{amount}</span>
      <span className={`text-[15px] ${dark ? "text-on-dark" : "text-muted"}`}>{suffix}</span>
    </p>
  );
}

type FeatureItem = string | { text: string; soon: true };

function Features({ items, dark = false }: { items: FeatureItem[]; dark?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0 text-[15px]">
      {items.map((item) => {
        const text = typeof item === "string" ? item : item.text;
        const soon = typeof item !== "string";
        return (
          <li key={text} className="flex gap-2.5">
            <CheckIcon className={`flex-none ${dark ? "text-sky-light" : "text-brand"}`} />
            <span>
              {text}
              {soon && <span className={`ml-1 text-xs ${dark ? "text-on-dark" : "text-muted"}`}>(soon)</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
