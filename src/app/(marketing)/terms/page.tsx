import type { Metadata } from "next";
import Link from "next/link";
import { TERMS_VERSION } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Service — Vikidemy Teachers" };

// PLACEHOLDER: replace with the final Terms of Service wording.
// When the wording changes, bump TERMS_VERSION in src/lib/legal.ts so teachers re-accept.
export default function TermsPage() {
  return (
    <main>
      <h1>Terms of Service</h1>
      <p>Version {TERMS_VERSION}</p>
      <p>
        <strong>Placeholder.</strong> The final Terms of Service for Vikidemy Teachers will be published here.
      </p>
      <p>
        See also our <Link href="/privacy">Privacy Policy</Link>.
      </p>
      <p>
        <Link href="/">Back to home</Link>
      </p>
    </main>
  );
}
