import type { MetadataRoute } from "next";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Signed-in areas and APIs have nothing for search engines.
      disallow: ["/api/", "/admin", "/auth/", "/oauth/", "/dev/", "/learn/", "/dashboard", "/earnings", "/onboarding", "/schedule", "/settings", "/accept-terms", "/check-email", "/reset-password"],
    },
    sitemap: `${appUrl}/sitemap.xml`,
    host: appUrl,
  };
}
