import Link from "next/link";
import type { ReactNode } from "react";
import { siteConfig } from "@/lib/site-config";

const faqs: { q: string; a: ReactNode }[] = [
  {
    q: "Can I see what a teacher account looks like before I sign up?",
    a: (
      <>
        Yes. Watch the{" "}
        <a href="#classroom" className="text-brand hover:text-brand-dark">
          one-minute tour
        </a>{" "}
        above. It walks through a real teacher account: your public page, credits, bookings, your calendar and earnings. You can also
        start free and look around your own dashboard before you share your link with anyone.
      </>
    ),
  },
  {
    q: "Do my students need to download anything?",
    a: "No. Classes run on the Vikidemy website, so a laptop, tablet or phone with a browser is all they need.",
  },
  {
    q: "How do students book classes with me?",
    a: "Share your page link. Parents or learners sign up, buy a bundle of class credits (1 class credit = 1 hour of class), then pick from the free times you've set. Every booking shows up in your calendar straight away.",
  },
  {
    q: "Can I bring students I already teach?",
    a: "Yes. Send them your page link and they follow the same steps: sign up, buy class credits and book your free times.",
  },
  {
    q: "How do students get in touch with me?",
    a: "Anyone can send you a class request from your public page, telling you the subject, level and what they need. It appears on your dashboard and you reply by email. Once they book, you can see who booked each class in your calendar.",
  },
  {
    q: "What happens if a class is cancelled? Can parents get a refund?",
    a: (
      <>
        If a learner cancels 24 hours or more before a class, they get the class credit back. Between 1 and 24 hours before, they can move the class
        but not cancel it, and less than an hour before nothing can change. If you cancel, the learner always gets the class credit back. Payments for
        class credits aren&apos;t refundable in cash, but class credits never expire. The full rules are in our{" "}
        <Link href="/terms#class-rules" className="text-brand hover:text-brand-dark">
          Terms
        </Link>
        .
      </>
    ),
  },
  {
    q: "Who sorts out a complaint or disagreement?",
    a: (
      <>
        Because you run your own classes, questions about the teaching itself are between you and the family, using the class rules everyone
        agrees to before paying. For payment problems, like being charged twice, email us at {siteConfig.contactEmail} and we&apos;ll fix it
        through Paystack. We also look into any report of a teacher or learner breaking our rules.
      </>
    ),
  },
  {
    q: "What does Vikidemy charge?",
    a: "Your first month is free. Vikidemy takes nothing; you only pay Paystack's charge. Your month starts when your first learner pays. After that, Vikidemy keeps 5% of each payment. There are no plans, no monthly fees and no limit on students. During your first month, learners can buy bundles of up to 8 class credits; bigger bundles open after it.",
  },
  {
    q: "How and when do I receive my earnings?",
    a: "When a learner buys class credits, Paystack splits the payment for you. Your share, after Paystack's card fee and Vikidemy's 5% (nothing in your first month), goes straight to the bank account you added, usually the next working day. Your Earnings page shows a breakdown of every payment.",
  },
];

export function Faq() {
  const email = siteConfig.contactEmail;
  return (
    <section id="faq" className="bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-wrap gap-12 px-6 py-[104px] max-sm:py-20">
        <div className="vt-reveal flex flex-[1_1_320px] flex-col gap-4">
          <h2 className="m-0 text-[clamp(32px,3.6vw,44px)] leading-[1.12] font-normal tracking-[-0.025em]">
            Questions tutors ask
          </h2>
          <p className="m-0 text-base leading-[1.6] text-muted">
            Something else? Email us at{" "}
            <a href={`mailto:${email}`} className="text-brand hover:text-brand-dark">
              {email}
            </a>
            .
          </p>
        </div>
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-3">
          {faqs.map((f, i) => (
            <details key={f.q} open={i === 0} className="vt-reveal rounded-[18px] bg-white px-6 py-[22px]">
              <summary className="cursor-pointer text-[17px] font-semibold">{f.q}</summary>
              <p className="mt-3 mb-0 text-[15px] leading-[1.6] text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
