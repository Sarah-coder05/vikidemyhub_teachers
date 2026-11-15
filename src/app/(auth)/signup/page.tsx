import Link from "next/link";
import { GoogleButton, SignupForm } from "@/components/auth/forms";

export default function SignupPage() {
  return (
    <main>
      <h1>Create your teacher account</h1>
      <GoogleButton />
      <p>or</p>
      <SignupForm />
      <p>
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </main>
  );
}
