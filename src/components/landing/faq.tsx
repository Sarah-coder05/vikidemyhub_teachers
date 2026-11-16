import { siteConfig } from "@/lib/site-config";

const faqs = [
  {
    q: "Do my students need to download anything?",
    a: "No. Classes run on the Vikidemy website, so a laptop, tablet or phone with a browser is all they need.",
  },
  {
    q: "Can I bring students I already teach?",
    a: "Yes. Send them your profile link. They sign up, buy credits for your classes and book your free slots.",
  },
  {
    q: "How is this different from Vikidemy Hub?",
    a: "On Vikidemy Hub, we match students with our educators. Here, you run your own tutoring with your own students, using the same tools.",
  },
  {
    q: "How and when do I get paid?",
    a: "Learners pay through Paystack when they buy credits (1 credit = one 60-minute class). Your share, after Vikidemy's 5% and Paystack's card fee, goes straight to your bank account the next working day. You see a breakdown of every payment.",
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
