// Pure helpers (no I/O) for tagging Vikidemy Teachers payments in the Paystack account shared with Vikidemy Hub.
import { randomBytes } from "node:crypto";

/**
 * Vikidemy Teachers shares Vikidemy Hub's Paystack account (for now). Every Teachers payment is tagged:
 * its reference starts with "VKT-" and its metadata has app: "vikidemy-teachers". Teachers code only
 * ever processes transactions carrying both tags; everything else in the account belongs to the Hub.
 */
export const TEACHERS_REFERENCE_PREFIX = "VKT-";
export const TEACHERS_APP_TAG = "vikidemy-teachers";

/** Paystack sometimes returns metadata as a JSON string. */
export function readMetadata(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {}
  }
  return {};
}

/** True only for a transaction Vikidemy Teachers created (both tags present). */
export function isTeachersTransaction(tx: { reference?: string | null; metadata?: unknown }) {
  return typeof tx.reference === "string" && tx.reference.startsWith(TEACHERS_REFERENCE_PREFIX) && readMetadata(tx.metadata).app === TEACHERS_APP_TAG;
}

/** A unique, unguessable payment reference, tagged for Vikidemy Teachers ("VKT-…"). Paystack allows letters, digits, "-", "." and "=". */
export function newPaymentReference(now = Date.now()) {
  return `${TEACHERS_REFERENCE_PREFIX}${now.toString(36)}-${randomBytes(10).toString("hex")}`;
}
