import { LogoLoader } from "@/components/loading";

/** First app load: shown while a page with no loading state of its own gets ready. */
export default function AppLoading() {
  return <LogoLoader fullScreen status="Opening Vikidemy…" />;
}
