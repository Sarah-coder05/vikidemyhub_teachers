import Link from "next/link";
import { Suspense } from "react";
import { GoogleButton, LoginForm } from "@/components/auth/forms";

export default function LoginPage() {
  return (
    <main>
      <h1>Log in</h1>
      <GoogleButton />
      <p>or</p>
      <Suspense>
        <LoginForm />
      </Suspense>
      <p>
        New here? <Link href="/signup">Create an account</Link>
      </p>
    </main>
  );
}
