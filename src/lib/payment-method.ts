/** "Card •••• 4421", "Bank transfer", "USSD"… from Paystack's channel and the card's last 4 digits. */
export function methodLabel(channel: string | null | undefined, last4?: string | null) {
  if (channel === "card") return last4 && /^\d{4}$/.test(last4) ? `Card •••• ${last4}` : "Card";
  if (channel === "bank_transfer") return "Bank transfer";
  if (channel === "bank") return "Bank account";
  if (channel === "ussd") return "USSD";
  if (channel === "mobile_money") return "Mobile money";
  if (channel === "qr") return "QR code";
  return channel ? channel.replaceAll("_", " ") : "";
}
