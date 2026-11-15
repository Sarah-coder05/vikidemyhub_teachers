import Link from "next/link";

export default function TeacherNotFound() {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">We couldn&apos;t find that teacher</h1>
      <p className="m-0 text-base leading-[1.6] text-muted">
        The link may be mistyped, or the teacher&apos;s profile isn&apos;t public right now.
      </p>
      <Link href="/" className="font-semibold text-brand">
        Go to Vikidemy Teachers
      </Link>
    </div>
  );
}
