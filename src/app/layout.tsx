import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { Analytics } from "@/components/analytics/analytics";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com";

const description =
  "Vikidemy Teachers by VikidemyHub: share your link, sell class credits and teach live in the browser. Learners book your free slots, and you get paid straight to your bank.";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Vikidemy Teachers by VikidemyHub — Run your tutoring in one place",
    template: "%s",
  },
  description,
  applicationName: "Vikidemy Teachers",
  // On iPhones, "Add to Home Screen" opens it full screen like an app (and allows notifications).
  appleWebApp: { capable: true, title: "Vikidemy", statusBarStyle: "default" },
  keywords: ["VikidemyHub", "Vikidemy", "Vikidemy Teachers", "online tutoring", "tutors Nigeria", "teach online"],
  openGraph: {
    type: "website",
    url: appUrl,
    siteName: "VikidemyHub Teachers",
    title: "Vikidemy Teachers by VikidemyHub",
    description,
    images: ["/landing/classroom.jpg"],
  },
  twitter: { card: "summary_large_image", title: "Vikidemy Teachers by VikidemyHub", description },
  // Paste the code from Google Search Console here (or set the env var) to verify the site.
  verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION },
};

// Tells Google this site belongs to VikidemyHub, so it can show it alongside vikidemyhub.com.
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://vikidemyhub.com/#organization",
      name: "VikidemyHub",
      alternateName: "Vikidemy",
      url: "https://vikidemyhub.com",
      logo: `${appUrl}/landing/logo.svg`,
      email: "hello@vikidemyhub.com",
    },
    {
      "@type": "WebSite",
      "@id": `${appUrl}/#website`,
      name: "Vikidemy Teachers",
      alternateName: ["VikidemyHub Teachers", "Vikidemy Teachers by VikidemyHub"],
      url: appUrl,
      description,
      publisher: { "@id": "https://vikidemyhub.com/#organization" },
      isPartOf: { "@type": "WebSite", name: "VikidemyHub", url: "https://vikidemyhub.com" },
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        {children}
        {/* Google Analytics on public pages only, after Accept on the cookie banner. */}
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
