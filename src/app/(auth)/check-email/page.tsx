import { Suspense } from "react";
import { CheckEmailNotice } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";

export const metadata = { title: "Check your email — Vikidemy Teachers" };

export default function CheckEmailPage() {
  return (
    <AuthShell>
      {/* Reads ?email= from the URL */}
      <Suspense fallback={<h1 className="m-0 text-[32px] leading-[1.15] font-medium">Check your email</h1>}>
        <CheckEmailNotice />
      </Suspense>
    </AuthShell>
  );
}
