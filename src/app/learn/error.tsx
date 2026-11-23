"use client"; // Error boundaries must be Client Components

import { RouteError } from "@/components/loading";

export default function LearnerAreaError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <RouteError message="We couldn't load your classes and payments." retry={retry} />;
}
