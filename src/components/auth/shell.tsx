import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { CalendarCheckIcon } from "@/components/icons";
import { CheckMark } from "./ui";

/** Two-column layout shared by sign-up, log-in, check-email, accept-terms and password screens. */
export function AuthShell({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full bg-white text-ink">
      <main className="box-border flex min-w-0 flex-[1_1_520px] flex-col justify-between gap-10 px-[clamp(24px,5vw,80px)] py-9">
        <Link href="/" className="inline-flex self-start text-ink">
          <BrandLogo />
        </Link>
        <div className="vt-in mx-auto flex w-full max-w-[440px] flex-col gap-6">{children}</div>
        <footer className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
          <span>© 2026 Vikidemy Hub</span>
          <Link href="/terms" className="text-muted hover:text-ink">
            Terms of Service
          </Link>
          <Link href="/privacy" className="text-muted hover:text-ink">
            Privacy Policy
          </Link>
        </footer>
      </main>
      {aside ?? <PromoPanel />}
    </div>
  );
}

function PromoPanel() {
  return (
    <aside aria-hidden="true" className="box-border min-w-0 flex-[1_1_560px] p-4 max-[960px]:hidden">
      <div className="sticky top-4 h-[calc(100vh-32px)] min-h-[600px] overflow-hidden rounded-[32px_32px_32px_8px] bg-navy">
        <Image
          src="/landing/tutor-planning.jpg"
          alt=""
          fill
          preload
          sizes="(max-width: 960px) 0px, 50vw"
          className="object-cover object-[35%_40%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(16,24,40,0)_45%,rgba(16,24,40,0.85)_100%)]" />

        <div className="vt-float absolute top-12 right-10 flex items-center gap-3 rounded-2xl bg-white py-3 pr-4 pl-3 shadow-[0_14px_34px_rgba(16,24,40,0.2)]">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-sky-tint text-brand">
            <CalendarCheckIcon size={20} />
          </span>
          <span className="flex flex-col leading-[1.3]">
            <span className="text-sm font-semibold text-ink">New booking</span>
            <span className="text-[13px] text-muted">Tobi · Thu, 5:00 PM</span>
          </span>
        </div>

        <div
          className="vt-float absolute top-[140px] right-[120px] flex items-center gap-3 rounded-2xl bg-white py-2.5 pr-4 pl-2.5 shadow-[0_14px_34px_rgba(16,24,40,0.2)]"
          style={{ animationDelay: "2s" }}
        >
          <Image
            src="/landing/student-grace.jpg"
            alt=""
            width={36}
            height={36}
            className="size-9 rounded-full object-cover"
          />
          <span className="flex flex-col leading-[1.3]">
            <span className="text-sm font-semibold text-ink">Grace joined the class</span>
            <span className="text-[13px] text-muted">English · 4:00 PM</span>
          </span>
        </div>

        <div className="absolute right-12 bottom-12 left-12 flex flex-col gap-4 text-white">
          <p className="m-0 max-w-[460px] text-[34px] leading-[1.15] font-normal tracking-[-0.02em]">
            Your students, your schedule, your classroom. All in one place.
          </p>
          <div className="flex flex-wrap gap-x-[22px] gap-y-2.5 text-[15px] text-line">
            {["Free for 1 student", "No card needed", "Classes in the browser"].map((t) => (
              <span key={t} className="inline-flex items-center gap-2">
                <span className="text-sky-light">
                  <CheckMark />
                </span>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
