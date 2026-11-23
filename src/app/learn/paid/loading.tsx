import { LogoLoader } from "@/components/loading";

/** Back from Paystack while we check the payment. */
export default function PaidLoading() {
  return <LogoLoader fullScreen status="Confirming your payment…" className="bg-surface" />;
}
