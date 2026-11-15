import { AcceptTermsForm } from "@/components/auth/forms";

// Shown before onboarding to teachers who haven't accepted the current Terms and Privacy Policy
// (e.g. a first Google sign-in from the log-in page, or after either document is updated).
export default function AcceptTermsPage() {
  return (
    <main>
      <h1>Before you continue</h1>
      <p>Please review and accept our Terms of Service and Privacy Policy.</p>
      <AcceptTermsForm />
    </main>
  );
}
