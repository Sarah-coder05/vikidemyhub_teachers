import type { Metadata } from "next";
import Link from "next/link";
import { PRIVACY_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy — Vikidemy Teachers" };

// PLACEHOLDER: replace with the final Privacy Policy wording.
// When the wording changes, bump PRIVACY_VERSION in src/lib/legal.ts so teachers re-accept.
export default function PrivacyPage() {
  return (
    <main>
      <h1>Privacy Policy</h1>
      <p>Version {PRIVACY_VERSION}</p>
      <p>
        <strong>Placeholder.</strong> The final Privacy Policy for Vikidemy Teachers will be published here,
        including how teacher and student data is stored on secure servers outside Nigeria.
      </p>
      <p>
        See also our <Link href="/terms">Terms of Service</Link>.
      </p>
      <p>
        <Link href="/">Back to home</Link>
      </p>
    </main>
  );
}
