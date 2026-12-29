import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // A self-contained server for the Google Cloud Run container (see Dockerfile). Vercel ignores it.
  output: "standalone",
  cacheComponents: true,
  // Read uploaded question files on the server as plain Node packages (pdf.js loads its own worker file).
  serverExternalPackages: ["pdfjs-dist", "exceljs", "mammoth"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
