import type { MetadataRoute } from "next";

/**
 * "Add to home screen": the site opens like an app, with the VH icon. On iPhones this is also what
 * lets browser notifications work (iOS 16.4 and later, only once added to the home screen).
 * /login sends signed-in teachers to their dashboard and families to their home.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vikidemy Teachers",
    short_name: "Vikidemy",
    description: "Classes, payments, assignments and messages for tutors, students and parents.",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
