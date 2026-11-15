import Link from "next/link";
import { Suspense } from "react";
import { CheckEmailNotice } from "@/components/auth/forms";

export default function CheckEmailPage() {
  return (
    <main>
      <h1>Check your email</h1>
      <Suspense>
        <CheckEmailNotice />
      </Suspense>
      <p>
        Already confirmed? <Link href="/login">Log in</Link>
      </p>
    </main>
  );
}
