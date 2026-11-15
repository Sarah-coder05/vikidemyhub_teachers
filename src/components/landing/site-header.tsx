import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

const navLinks = [
  { href: "#classroom", label: "Classroom" },
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-[1200px] items-center justify-between gap-6 px-6 py-3.5"
      >
        <a href="#top" className="text-ink no-underline">
          <BrandLogo />
        </a>
        <div className="flex items-center gap-8 text-[15px] max-[820px]:hidden">
          {navLinks.map((l) => (
            <a key={l.href} href={l.href} className="text-ink hover:text-brand">
              {l.label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="px-3.5 py-3 text-[15px] font-medium text-ink hover:text-brand max-[820px]:hidden"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex min-h-11 items-center rounded-lg bg-ink px-5 py-3 text-[15px] font-semibold text-white hover:bg-navy"
          >
            Start free
          </Link>
        </div>
      </nav>
    </header>
  );
}
