import type { MetadataRoute } from "next";

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${appUrl}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${appUrl}/signup`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${appUrl}/login`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${appUrl}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${appUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
