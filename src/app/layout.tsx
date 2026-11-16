import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: "Vikidemy Teachers — Run your tutoring in one place",
  description:
    "Share your link, sell class credits and teach live in the browser. Learners book your free slots, and you get paid straight to your bank.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
