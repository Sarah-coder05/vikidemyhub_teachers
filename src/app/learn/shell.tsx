import Link from "next/link";
import { logOut } from "@/app/(auth)/actions";
import { BrandLogo } from "@/components/brand-logo";

/** Top bar for the learner area. */
export function LearnerShell({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href="/learn" className="inline-flex text-ink">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-[15px] font-semibold max-sm:hidden">{name}</span>
            <form action={logOut}>
              <button
                type="submit"
                className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-line bg-white px-3.5 text-sm font-medium text-ink hover:border-ink"
              >
                Log out
              </button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
