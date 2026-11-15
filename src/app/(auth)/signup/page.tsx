import { SignupForm } from "@/components/auth/forms";
import { AuthShell } from "@/components/auth/shell";

export const metadata = { title: "Create your account — Vikidemy Teachers" };

export default function SignupPage() {
  return (
    <AuthShell>
      <SignupForm />
    </AuthShell>
  );
}
