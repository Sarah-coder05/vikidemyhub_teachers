import { LoginForm } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";

export const metadata = { title: "Log in — Vikidemy Teachers" };

export default function LoginPage() {
  return (
    <AuthShell>
      <LoginForm />
    </AuthShell>
  );
}
