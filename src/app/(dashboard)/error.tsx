"use client"; // Error boundaries must be Client Components

import { RouteError } from "@/components/loading";

export default function TeacherAreaError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <RouteError message="We couldn't load this part of your dashboard." retry={retry} />;
}
