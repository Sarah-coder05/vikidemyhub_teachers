"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { inputClass, labelClass } from "@/components/auth/ui";
import { BankIcon, CheckIcon, ShieldCheckIcon } from "@/components/dashboard/nav-icons";
import { SaveBar } from "@/components/dashboard/save-bar";
import { SettingsTabs } from "@/components/dashboard/settings-tabs";
import {
  DISCOUNT_MAX,
  DISCOUNT_STEP,
  PAYSTACK_FEE_LABEL,
  PRICE_MAX_NGN,
  PRICE_MIN_NGN,
  VIKIDEMY_PERCENT,
  isValidPrice,
  naira,
  nairaFromKobo,
  quoteBundle,
} from "@/lib/pricing";
import type { Bank } from "@/lib/paystack";
import type { BundleSize, PayoutAccount } from "@/types/database";
import { checkBankAccount, savePayments } from "./actions";

export type BundleValue = { credits: BundleSize; discountPercent: number; enabled: boolean };

type Props = {
  initialPrice: number | null;
  initialBundles: BundleValue[];
  payout: PayoutAccount | null;
  needsReconfirm: boolean;
  banks: Bank[];
  payoutsEnabled: boolean;
  testMode: boolean;
  publicSlug: string | null;
  teacherName: string;
};

type Check =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "ok"; accountName: string; proof: string }
  | { status: "error"; error: string };

const sectionClass = "box-border flex flex-col gap-5 rounded-3xl bg-white p-[clamp(20px,3vw,32px)]";
const hint = "mt-1.5 mb-0 text-[13px] leading-[1.5] text-muted";
const linkButton =
  "cursor-pointer border-0 bg-transparent p-0 text-[15px] font-semibold text-brand-dark underline-offset-2 hover:underline";

/** Rough "is this account in your name?" check: do the names share a word? Only a nudge, never a block. */
function namesOverlap(a: string, b: string) {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^a-z\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 2),
    );
  const wa = words(a);
  if (!wa.size) return true;
  for (const w of words(b)) if (wa.has(w)) return true;
  return false;
}

export function PaymentsForm({
  initialPrice,
  initialBundles,
  payout: initialPayout,
  needsReconfirm,
  banks,
  payoutsEnabled,
  testMode,
  publicSlug,
  teacherName,
}: Props) {
  const [saved, setSaved] = useState({ price: initialPrice ? String(initialPrice) : "", bundles: initialBundles });
  const [price, setPrice] = useState(saved.price);
  const [bundles, setBundles] = useState(initialBundles);
  const [selected, setSelected] = useState<BundleSize>(8);

  const [payout, setPayout] = useState(initialPayout);
  const [editingBank, setEditingBank] = useState(!initialPayout);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  // The last bank answer, tagged with the bank + number it was for.
  const [answer, setAnswer] = useState<{ key: string; check: Check } | null>(null);
  const [retry, setRetry] = useState(0);
  const checkKey = editingBank && bankCode && accountNumber.length === 10 ? `${bankCode}:${accountNumber}` : null;
  const check: Check = !checkKey
    ? { status: "idle" }
    : answer?.key === checkKey
      ? answer.check
      : { status: "checking" };

  const [pending, startSave] = useTransition();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // The price and bundles before the last save, for Undo (bank changes can't be undone this way).
  const [previous, setPrevious] = useState<{ price: string; bundles: BundleValue[] } | null>(null);
  const [result, setResult] = useState<{ ok: true; bankSaved?: boolean } | { ok: false; error: string; field?: string } | null>(
    null,
  );

  const priceNum = /^\d+$/.test(price) ? Number(price) : NaN;
  const priceOk = isValidPrice(priceNum);
  const bankReady = editingBank && check.status === "ok";
  const pricesDirty = price !== saved.price || JSON.stringify(bundles) !== JSON.stringify(saved.bundles);
  // Bank details typed in but not (yet) confirmed by the bank: never save around them silently.
  const bankPending = editingBank && Boolean(bankCode || accountNumber) && check.status !== "ok";
  const dirty = pricesDirty || bankReady || bankPending;
  const priceError = price !== "" && !priceOk;

  // Ask the bank whose account this is once the number is complete.
  useEffect(() => {
    if (!checkKey) return;
    let cancelled = false;
    const [code, number] = checkKey.split(":");
    const t = setTimeout(async () => {
      const res = await checkBankAccount(code, number).catch(() => ({
        error: "We couldn't reach the bank to check this account. Please try again.",
      }));
      if (cancelled) return;
      setAnswer({
        key: checkKey,
        check: "accountName" in res
          ? { status: "ok", accountName: res.accountName, proof: res.proof }
          : { status: "error", error: res.error },
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [checkKey, retry]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function setBundle(credits: BundleSize, patch: Partial<BundleValue>) {
    setBundles((bs) => bs.map((b) => (b.credits === credits ? { ...b, ...patch } : b)));
    setResult(null);
  }

  function discard() {
    setPrice(saved.price);
    setBundles(saved.bundles);
    if (payout) setEditingBank(false);
    setBankCode("");
    setAccountNumber("");
    setResult(null);
  }

  function onSave() {
    if (priceError) {
      setResult({ ok: false, field: "price", error: `Please set a price between ${naira(PRICE_MIN_NGN)} and ${naira(PRICE_MAX_NGN)}.` });
      return;
    }
    if (bankPending) {
      setResult({
        ok: false,
        field: "bank",
        error:
          check.status === "checking"
            ? "Still checking your bank account. Save again in a moment."
            : "Your bank account isn't confirmed yet. Choose your bank and enter all 10 digits, then wait for the ✓.",
      });
      return;
    }
    const snapshot = { price, bundles };
    const before = pricesDirty ? saved : null;
    startSave(async () => {
      const res = await savePayments({
        priceNgn: price === "" ? null : priceNum,
        bundles,
        bank: check.status === "ok" && editingBank ? { bankCode, accountNumber, proof: check.proof } : undefined,
      }).catch(() => ({ ok: false as const, error: "We couldn't save. Check your connection and try again." }));
      if (res.ok) {
        setPrevious(before);
        setSaved(snapshot);
        setPayout(res.payout);
        if (res.payout) {
          setEditingBank(false);
          setBankCode("");
          setAccountNumber("");
        }
        setSavedAt(Date.now());
        setResult({ ok: true, bankSaved: Boolean(res.payout && check.status === "ok") });
      } else {
        setResult(res);
      }
    });
  }

  /** Puts back the price and bundles from before the last save, and saves them. */
  function onUndo() {
    if (!previous) return;
    const back = previous;
    setPrevious(null);
    setPrice(back.price);
    setBundles(back.bundles);
    startSave(async () => {
      const res = await savePayments({
        priceNgn: back.price === "" ? null : Number(back.price),
        bundles: back.bundles,
      }).catch(() => ({ ok: false as const, error: "We couldn't undo. Check your connection and try again." }));
      if (res.ok) {
        setSaved(back);
        setSavedAt(Date.now());
        setResult({ ok: true });
      } else {
        setResult(res);
      }
    });
  }

  const savedPriceOk = isValidPrice(Number(saved.price));
  const savedBundleOn = saved.bundles.some((b) => b.enabled);
  const missing = [
    !payout && "your bank account",
    !savedPriceOk && "your price per class",
    savedPriceOk && !savedBundleOn && "at least one bundle switched on",
  ].filter(Boolean) as string[];
  const ready = missing.length === 0;

  const quotes = useMemo(
    () => new Map(bundles.map((b) => [b.credits, priceOk ? quoteBundle(priceNum, b.credits, b.discountPercent) : null])),
    [bundles, priceOk, priceNum],
  );
  const selectedQuote = quotes.get(selected) ?? null;

  let barText = dirty ? "Changes apply to new purchases only" : "All changes saved";
  if (bankPending && !result) barText = check.status === "checking" ? "Checking your bank account…" : "Bank account not confirmed yet";
  if (result?.ok && !dirty) barText = result.bankSaved ? "All changes saved. Your bank account is confirmed." : "All changes saved";
  if (result && !result.ok) barText = result.error;

  const accountNameWarning =
    check.status === "ok" && teacherName.trim() && !namesOverlap(teacherName, check.accountName)
      ? `This account is in a different name from your profile (${teacherName.trim()}). Payouts must go to an account in your own name.`
      : null;

  return (
    <main className="box-border flex flex-col gap-[22px] px-[clamp(20px,3vw,44px)] pt-7 pb-8">
      <header className="flex flex-col gap-3.5">
        <p className="m-0 text-sm text-muted">
          <Link href="/settings/profile" className="text-muted underline underline-offset-2 hover:text-ink">
            Settings
          </Link>{" "}
          / Payments
        </p>
        <h1 className="m-0 text-[30px] font-medium tracking-[-0.02em]">Get paid</h1>
        <SettingsTabs current="/settings/payments" />
      </header>

      <div className="flex max-w-[1120px] flex-col gap-[18px]">
        {/* Status banner */}
        <div
          role="status"
          className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-5 py-4 ${ready ? "bg-sky-tint" : "bg-warn-tint"}`}
        >
          <span
            aria-hidden="true"
            className={`flex size-10 flex-none items-center justify-center rounded-full text-white ${ready ? "bg-brand" : "bg-[#DC6803]"}`}
          >
            {ready ? <CheckIcon size={20} strokeWidth={2.4} /> : <span className="text-lg font-bold">!</span>}
          </span>
          <div className="min-w-0 flex-[1_1_240px]">
            <p className="m-0 text-base font-semibold">{ready ? "You're set up to get paid" : "Finish setting up to get paid"}</p>
            <p className="mt-0.5 mb-0 text-sm text-muted">
              {ready
                ? "Your bank account is confirmed and your prices are saved. Learners will be able to buy class credits from your page."
                : `Still needed: ${missing.join(", ")}.`}
            </p>
          </div>
          {ready && publicSlug && (
            <Link
              href={`/t/${publicSlug}`}
              target="_blank"
              className="text-[15px] font-semibold text-brand-dark underline underline-offset-2"
            >
              View my profile
            </Link>
          )}
        </div>

        {/* Bank account */}
        <section aria-labelledby="bank-heading" className={sectionClass}>
          <div className="flex items-start gap-3.5">
            <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-xl bg-sky-tint text-brand">
              <BankIcon size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="bank-heading" className="m-0 text-xl font-semibold">
                  Bank account
                </h2>
                {testMode && payoutsEnabled && (
                  <span className="rounded-full bg-warn-tint px-2.5 py-0.5 text-xs font-semibold text-[#B54708]">
                    Paystack test mode
                  </span>
                )}
              </div>
              <p className="mt-1 mb-0 text-sm text-muted">Where your earnings are paid. Must be a Nigerian account in your own name.</p>
            </div>
          </div>

          {!payoutsEnabled ? (
            <p className="m-0 rounded-xl bg-surface px-4 py-3.5 text-[15px] text-muted">
              Bank payouts are being set up. You can set your prices below now and add your bank account soon.
            </p>
          ) : !editingBank && payout ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3.5">
              <div className="min-w-0">
                <p className="m-0 text-base font-semibold">
                  {payout.bank_name} ••••{payout.account_last4}
                </p>
                <p className="mt-1 mb-0 flex items-center gap-1.5 text-sm text-muted">
                  <span className="text-brand">
                    <CheckIcon size={16} strokeWidth={2.4} />
                  </span>
                  <span className="font-semibold text-ink uppercase">{payout.account_name}</span> · confirmed by your bank
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingBank(true);
                  setResult(null);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-[10px] border border-line-strong bg-white px-4 text-[15px] font-semibold text-ink hover:border-ink"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {needsReconfirm && !payout && (
                <p className="m-0 rounded-xl bg-warn-tint px-4 py-3 text-sm">Please confirm your bank account again.</p>
              )}
              <div className="flex flex-wrap gap-4">
                <div className="min-w-0 flex-[1_1_260px]">
                  <label htmlFor="pay-bank" className={labelClass}>
                    Bank
                  </label>
                  <select
                    id="pay-bank"
                    value={bankCode}
                    onChange={(e) => {
                      setBankCode(e.target.value);
                      setResult(null);
                    }}
                    className={`${inputClass} cursor-pointer`}
                  >
                    <option value="">Choose your bank</option>
                    {banks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0 flex-[1_1_260px]">
                  <label htmlFor="pay-account" className={labelClass}>
                    Account number
                  </label>
                  <input
                    id="pay-account"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={10}
                    placeholder="10 digits"
                    value={accountNumber}
                    onChange={(e) => {
                      setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10));
                      setResult(null);
                    }}
                    aria-describedby="pay-account-status"
                    className={inputClass}
                  />
                </div>
              </div>

              <div id="pay-account-status" aria-live="polite">
                {check.status === "checking" && (
                  <p className="m-0 flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-[15px] text-muted">
                    <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-brand" aria-hidden="true" />
                    Checking with your bank…
                  </p>
                )}
                {check.status === "ok" && (
                  <p className="m-0 flex items-center gap-2 rounded-xl bg-surface px-4 py-3 text-[15px]">
                    <span className="text-brand">
                      <CheckIcon size={18} strokeWidth={2.4} />
                    </span>
                    <span>
                      <span className="font-semibold uppercase">{check.accountName}</span>
                      <span className="text-muted"> · account name confirmed by your bank</span>
                    </span>
                  </p>
                )}
                {check.status === "error" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FEF3F2] px-4 py-3 text-[15px] text-[#B42318]">
                    <span>{check.error}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAnswer(null);
                        setRetry((n) => n + 1);
                      }}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[15px] font-semibold text-[#B42318] underline underline-offset-2"
                    >
                      Check again
                    </button>
                  </div>
                )}
                {accountNameWarning && <p className="mt-2 mb-0 rounded-xl bg-warn-tint px-4 py-3 text-sm">{accountNameWarning}</p>}
              </div>

              {payout && (
                <button
                  type="button"
                  className={`${linkButton} self-start`}
                  onClick={() => {
                    setEditingBank(false);
                    setBankCode("");
                    setAccountNumber("");
                  }}
                >
                  Keep {payout.bank_name} ••••{payout.account_last4}
                </button>
              )}
            </div>
          )}

          <p className="m-0 flex items-start gap-2 text-sm text-muted">
            <span className="mt-px flex-none text-brand">
              <ShieldCheckIcon size={18} />
            </span>
            Payments are processed by Paystack. Your share is sent directly to this account after each payment.
          </p>
        </section>

        {/* Price and bundles */}
        <section aria-labelledby="price-heading" className={sectionClass}>
          <div>
            <h2 id="price-heading" className="m-0 text-xl font-semibold">
              Your price
            </h2>
            <p className="mt-1 mb-0 text-sm text-muted">
              Learners buy class credits in bundles. 1 class credit = 1 hour of class with you. Bundles you switch off won&apos;t show on your profile.
            </p>
          </div>

          <div className="w-full max-w-[320px]">
            <label htmlFor="pay-price" className={labelClass}>
              Price per class (60 minutes)
            </label>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-base text-muted">
                ₦
              </span>
              <input
                id="pay-price"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="8000"
                value={price}
                onChange={(e) => {
                  setPrice(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 6));
                  setResult(null);
                }}
                aria-invalid={priceError || undefined}
                aria-describedby="pay-price-hint"
                className={`${inputClass} pl-8 text-lg font-semibold ${priceError ? "border-danger" : ""}`}
              />
            </div>
            <p id="pay-price-hint" className={`${hint} ${priceError ? "font-semibold text-danger" : ""}`}>
              {priceError
                ? `Choose a price between ${naira(PRICE_MIN_NGN)} and ${naira(PRICE_MAX_NGN)}.`
                : `Between ${naira(PRICE_MIN_NGN)} and ${naira(PRICE_MAX_NGN)}.`}
            </p>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3.5">
            {bundles.map((b) => {
              const q = quotes.get(b.credits) ?? null;
              const isSelected = selected === b.credits;
              return (
                // A click anywhere on the card shows its breakdown below; "See breakdown" does the same for keyboards.
                <div
                  key={b.credits}
                  onClick={() => setSelected(b.credits)}
                  className={`flex cursor-pointer flex-col gap-3.5 rounded-2xl border bg-white p-[18px] ${
                    isSelected ? "border-brand shadow-[0_0_0_1px_var(--color-brand)]" : "border-line hover:border-line-strong"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className={`m-0 text-lg font-semibold ${b.enabled ? "" : "text-muted"}`}>{b.credits} class credits</h3>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={b.enabled}
                      aria-label={`Offer the ${b.credits}-credit bundle`}
                      onClick={() => setBundle(b.credits, { enabled: !b.enabled })}
                      className={`relative h-[30px] w-[52px] flex-none cursor-pointer rounded-full border-0 p-0 ${b.enabled ? "bg-brand" : "bg-line-strong"}`}
                    >
                      <span
                        className={`absolute top-[3px] size-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-[left] ${b.enabled ? "left-[25px]" : "left-[3px]"}`}
                      />
                    </button>
                  </div>

                  <div className={`flex flex-col gap-3.5 ${b.enabled ? "" : "opacity-50"}`}>
                    <div className="flex items-center gap-2.5">
                      <span className="mr-auto text-sm text-muted">Discount</span>
                      <button
                        type="button"
                        aria-label={`Lower the discount on ${b.credits} class credits`}
                        disabled={b.discountPercent <= 0}
                        onClick={() => setBundle(b.credits, { discountPercent: b.discountPercent - DISCOUNT_STEP })}
                        className="flex size-9 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-white text-lg leading-none text-ink disabled:cursor-default disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-11 text-center text-[15px] font-semibold tabular-nums" aria-live="polite">
                        {b.discountPercent}%
                      </span>
                      <button
                        type="button"
                        aria-label={`Raise the discount on ${b.credits} class credits`}
                        disabled={b.discountPercent >= DISCOUNT_MAX}
                        onClick={() => setBundle(b.credits, { discountPercent: b.discountPercent + DISCOUNT_STEP })}
                        className="flex size-9 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-white text-lg leading-none text-ink disabled:cursor-default disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <dl className="m-0 flex flex-col gap-1.5 border-t border-line pt-3.5 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">Learner pays</dt>
                        <dd className="m-0 font-semibold tabular-nums">{q ? naira(q.totalNgn) : "—"}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">You receive</dt>
                        <dd className="m-0 font-semibold text-brand tabular-nums">{q ? nairaFromKobo(q.teacherReceivesKobo) : "—"}</dd>
                      </div>
                    </dl>

                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelected(b.credits)}
                      className={`${linkButton} self-start text-sm`}
                    >
                      See breakdown
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Breakdown */}
          <div className="flex flex-col gap-3 rounded-[20px] bg-ink p-[clamp(20px,3vw,26px)] text-white" aria-live="polite">
            <p className="m-0 text-[13px] font-semibold tracking-[0.08em] text-sky-light uppercase">
              Example: {selected}-credit bundle
            </p>
            {selectedQuote ? (
              <>
                <dl className="m-0 flex flex-col gap-2.5 text-[15px]">
                  <div className="flex justify-between gap-4">
                    <dt>Learner pays</dt>
                    <dd className="m-0 tabular-nums">{naira(selectedQuote.totalNgn)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 text-on-dark">
                    <dt>{PAYSTACK_FEE_LABEL}</dt>
                    <dd className="m-0 flex-none tabular-nums">− {nairaFromKobo(selectedQuote.paystackFeeKobo)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 text-on-dark">
                    <dt>Vikidemy ({VIKIDEMY_PERCENT}%)</dt>
                    <dd className="m-0 flex-none tabular-nums">− {nairaFromKobo(selectedQuote.vikidemyFeeKobo)}</dd>
                  </div>
                  <div className="mt-1.5 flex items-end justify-between gap-4 border-t border-white/15 pt-4">
                    <dt className="text-base font-semibold">You receive</dt>
                    <dd className="m-0 text-[clamp(26px,4vw,32px)] leading-none font-bold text-sky-light tabular-nums">
                      {nairaFromKobo(selectedQuote.teacherReceivesKobo)}
                    </dd>
                  </div>
                </dl>
                <p className="m-0 text-sm text-on-dark">
                  Paid straight into your bank account, usually the next working day (your first payout can take a little longer while
                  Paystack checks your account). Vikidemy never holds your money.
                </p>
              </>
            ) : (
              <p className="m-0 text-[15px] text-on-dark">Set your price per class to see what learners pay and what you receive.</p>
            )}
          </div>
        </section>

        <SaveBar
          dirty={dirty}
          pending={pending}
          savedAt={savedAt}
          text={barText}
          error={Boolean(result && !result.ok)}
          onDiscard={discard}
          onUndo={previous ? onUndo : undefined}
          onSave={onSave}
          saveLabel="Save"
        />
      </div>
    </main>
  );
}
