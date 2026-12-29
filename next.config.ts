import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // A self-contained server for the Google Cloud Run container (see Dockerfile). Vercel ignores it.
  output: "standalone",
  cacheComponents: true,
  // Read uploaded question files on the server as plain Node packages (pdf.js loads its own worker file).
  serverExternalPackages: ["pdfjs-dist", "exceljs", "mammoth"],
  // Copy pdf.js's worker into the standalone build too (it's loaded at run time, so the build can miss it).
  outputFileTracingIncludes: { "/**": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"] },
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
