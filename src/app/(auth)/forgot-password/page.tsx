import { ForgotPasswordForm } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";

export const metadata = { title: "Reset your password — Vikidemy Teachers" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
