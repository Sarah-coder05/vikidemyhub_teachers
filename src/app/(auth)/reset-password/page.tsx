import { ResetPasswordForm } from "@/components/auth/forms";

// Reached from the reset email via /auth/callback, which signs the teacher in first.
export default function ResetPasswordPage() {
  return (
    <main>
      <h1>Choose a new password</h1>
      <ResetPasswordForm />
    </main>
  );
}
