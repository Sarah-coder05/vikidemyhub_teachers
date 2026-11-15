import { ResetPasswordForm } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";

export const metadata = { title: "Set a new password — Vikidemy Teachers" };

// Reached from the reset email via /auth/callback, which signs the teacher in first.
export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <ResetPasswordForm />
    </AuthShell>
  );
}
