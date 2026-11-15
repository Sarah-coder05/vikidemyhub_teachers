import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";

const bubbles = [
  { src: "/landing/avatar-tutor.jpg", size: 120, pos: "left-5 top-2.5", delay: "0s" },
  { src: "/landing/avatar-3.jpg", size: 104, pos: "right-2.5 top-10", delay: "1.5s" },
  { src: "/landing/avatar-2.jpg", size: 96, pos: "left-[120px] bottom-0", delay: "3s" },
];

export function Cta() {
  return (
    <section className="mx-auto max-w-[1200px] px-6 py-24">
      <div className="vt-reveal relative flex flex-wrap items-center justify-between gap-8 overflow-hidden rounded-[40px_40px_40px_10px] bg-sky p-[clamp(32px,6vw,72px)]">
        <div className="relative flex flex-[1_1_420px] flex-col gap-3.5">
          <h2 className="m-0 text-[clamp(30px,3.4vw,44px)] leading-[1.1] font-normal tracking-[-0.025em] text-ink">
            Bring your students. We&apos;ll handle the rest.
          </h2>
          <p className="m-0 text-lg leading-[1.6] text-ink">
            Set up your free account and teach your first class today.
          </p>
          <Link
            href="/signup"
            className="mt-2.5 inline-flex min-h-14 items-center gap-2.5 self-start rounded-lg bg-ink px-7 py-[18px] text-[17px] font-semibold text-white hover:bg-navy"
          >
            Start free
            <ArrowRightIcon size={18} />
          </Link>
        </div>
        <div aria-hidden="true" className="relative h-60 w-80 flex-none max-[820px]:hidden">
          {bubbles.map((b) => (
            <Image
              key={b.src}
              src={b.src}
              alt=""
              width={b.size}
              height={b.size}
              className={`vt-float absolute rounded-full border-[6px] border-white object-cover shadow-[0_12px_30px_rgba(16,24,40,0.2)] ${b.pos}`}
              style={{ width: b.size, height: b.size, animationDelay: b.delay }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
