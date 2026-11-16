import Link from "next/link";
import { SiteFooter } from "@/components/landing/site-footer";
import { SiteHeader } from "@/components/landing/site-header";
import { siteConfig } from "@/lib/site-config";

/** "Vikidemy Hub Ltd (RC 1234567), of 1 Example Street, Lagos, Nigeria" — parts that aren't filled in yet are left out. */
export function entityLine() {
  const { entityName, rcNumber, address } = siteConfig.legal;
  return [entityName ?? "Vikidemy Hub", rcNumber ? ` (RC ${rcNumber})` : "", address ? `, of ${address}` : ""].join("");
}

export function LegalDoc({ title, updated, intro, children }: { title: string; updated: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="w-full bg-white text-ink">
      <SiteHeader />
      <main className="mx-auto box-border max-w-[820px] px-6 pt-14 pb-24 max-sm:px-4 max-sm:pt-10">
        <p className="m-0 text-sm font-semibold tracking-[0.06em] text-brand uppercase">Vikidemy Teachers</p>
        <h1 className="mt-2 mb-2 text-[clamp(32px,4.4vw,48px)] leading-[1.1] font-normal tracking-[-0.025em]">{title}</h1>
        <p className="m-0 text-[15px] text-muted">Last updated {updated}</p>
        {intro && <div className="mt-8 rounded-2xl bg-sky-tint px-6 py-5 text-[16px] leading-[1.65]">{intro}</div>}
        <div className="legal mt-4 text-[16px] leading-[1.7] text-ink">{children}</div>
        <p className="mt-14 mb-0 border-t border-line pt-6 text-[15px] text-muted">
          See also our <Link href={title.startsWith("Terms") ? "/privacy" : "/terms"} className="font-semibold text-brand-dark underline underline-offset-2">
            {title.startsWith("Terms") ? "Privacy Policy" : "Terms of Service"}
          </Link>
          . Questions? Email{" "}
          <a href={`mailto:${siteConfig.contactEmail}`} className="font-semibold text-brand-dark underline underline-offset-2">
            {siteConfig.contactEmail}
          </a>
          .
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

export function H2({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mt-12 mb-3 scroll-mt-24 text-[clamp(22px,2.6vw,26px)] leading-[1.25] font-semibold tracking-[-0.01em]">
      {children}
    </h2>
  );
}

export function P({ children }: { children: React.ReactNode }) {
  return <p className="my-3">{children}</p>;
}

export function UL({ children }: { children: React.ReactNode }) {
  return <ul className="my-3 flex list-disc flex-col gap-2 pl-6 marker:text-brand">{children}</ul>;
}

export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="my-5 overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[480px] border-collapse text-[15px]">
        <thead className="bg-surface text-left">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line align-top">
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-3 ${j === 0 ? "font-semibold" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
