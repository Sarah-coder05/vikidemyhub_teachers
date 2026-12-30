import { CookieSettingsButton } from "@/components/analytics/analytics";
import { BrandLogo } from "@/components/brand-logo";
import { siteConfig } from "@/lib/site-config";

export function SiteFooter() {
  const { hubUrl, contactEmail } = siteConfig;
  return (
    <footer className="bg-navy text-on-dark">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-6 pt-14 pb-8">
        <div className="flex flex-wrap justify-between gap-8">
          <div className="flex max-w-[320px] flex-col gap-3.5">
            <BrandLogo onDark />
            <p className="m-0 text-[15px] leading-[1.6]">
              Tools for independent tutors to schedule, teach and track their own students.
            </p>
          </div>
          <div className="flex flex-wrap gap-14 text-[15px]">
            <FooterColumn title="Product">
              <FooterLink href="#classroom">Classroom</FooterLink>
              <FooterLink href="#features">Features</FooterLink>
              <FooterLink href="#pricing">Pricing</FooterLink>
              <FooterLink href="#faq">FAQ</FooterLink>
            </FooterColumn>
            <FooterColumn title="Vikidemy">
              <FooterLink href={hubUrl}>Vikidemy Hub</FooterLink>
              <FooterLink href={hubUrl}>For parents</FooterLink>
              <FooterLink href={`mailto:${contactEmail}`}>Contact</FooterLink>
            </FooterColumn>
          </div>
        </div>
        <div className="flex flex-wrap justify-between gap-4 border-t border-navy-raised pt-6 text-sm">
          <p className="m-0">© 2026 Vikidemy Hub. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/terms" className="text-on-dark underline hover:text-white">
              Terms of Service
            </a>
            <a href="/privacy" className="text-on-dark underline hover:text-white">
              Privacy Policy
            </a>
            <CookieSettingsButton className="text-sm font-normal text-on-dark hover:text-white" />
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[13px] font-semibold tracking-[0.08em] text-white uppercase">{title}</p>
      {children}
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="text-on-dark hover:text-white">
      {children}
    </a>
  );
}
