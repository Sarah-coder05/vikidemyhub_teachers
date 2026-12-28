import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { posterUrl } from "@/lib/cloudinary";
import { getTeacherOffer, type TeacherOffer } from "@/lib/offers";
import { naira } from "@/lib/pricing";
import { bundleHeldNote } from "@/lib/trial";
import { bannerFor } from "@/lib/branding";
import { TeacherBanner } from "@/components/teacher-banner";
import { compressGrades, sortGrades } from "@/lib/grades";
import { hasHouseRules, type HouseRules } from "@/lib/house-rules";
import { formatDuration } from "@/lib/profile";
import { IntroVideo, RequestForm, ShareButton } from "./client";
import { getOwnDraftProfile, getPublicProfile, type PublicProfile } from "./data";
import { Skeleton, SkeletonRegion, SkeletonText } from "@/components/loading";

export async function generateMetadata({ params }: PageProps<"/t/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicProfile(slug);
  if (!profile) return { title: "Teacher profile — Vikidemy Teachers", robots: { index: false } };
  const t = profile.teacher;
  const title = `${t.full_name}${t.headline ? ` — ${t.headline}` : ""}`;
  return {
    title: `${title} | Vikidemy Teachers`,
    description: t.about?.slice(0, 160) ?? t.headline ?? undefined,
    alternates: { canonical: `/t/${slug}` },
    openGraph: {
      title,
      description: t.headline ?? undefined,
      images: t.photo_url ? [{ url: t.photo_url }] : undefined,
      type: "profile",
    },
  };
}

export default function TeacherProfilePage({ params }: PageProps<"/t/[slug]">) {
  return (
    <div className="min-h-screen w-full bg-surface text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-3 max-sm:px-4">
          <Link href="/" className="inline-flex text-ink">
            <BrandLogo />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-[10px] bg-ink px-4 text-[15px] font-semibold text-white hover:bg-navy"
          >
            Are you a tutor?
          </Link>
        </div>
      </header>
      <Suspense fallback={<ProfileSkeleton />}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}

async function Profile({ params }: { params: PageProps<"/t/[slug]">["params"] }) {
  const { slug } = await params;
  let profile = await getPublicProfile(slug);
  let draft = false;
  if (!profile) {
    // Not public: the teacher themselves can still preview it.
    profile = await getOwnDraftProfile(slug);
    draft = Boolean(profile);
  }
  if (!profile) notFound();
  const offer = draft ? null : await getTeacherOffer(slug);
  return <ProfileBody profile={profile} slug={slug} draft={draft} offer={offer} />;
}

const card = "box-border flex flex-col rounded-[28px_28px_28px_6px] bg-white p-[clamp(20px,3vw,32px)]";

function ProfileBody({
  profile,
  slug,
  draft,
  offer,
}: {
  profile: PublicProfile;
  slug: string;
  draft: boolean;
  offer: TeacherOffer | null;
}) {
  const { teacher: t, certifications, houseRules, rating, reviews } = profile;
  const name = t.full_name ?? "Your tutor";
  const first = name.split(" ")[0];
  const location = [t.city, t.country].filter(Boolean).join(", ");
  const tz = profile.timezoneAbbr;
  const hasAbout = Boolean(t.about?.trim());
  const grades = sortGrades(t.grades);
  const hasTeaching = t.subjects.length + grades.length + t.curricula.length > 0;

  const meta: { icon: React.ReactNode; text: string; href?: string }[] = [];
  if (rating) meta.push({ icon: <StarIcon />, text: `${rating.average} (${rating.count} ${rating.count === 1 ? "review" : "reviews"})`, href: "#reviews" });
  if (t.years_teaching !== null && t.years_teaching > 0) {
    meta.push({ icon: <ClockIcon />, text: `${t.years_teaching} ${t.years_teaching === 1 ? "year" : "years"} teaching` });
  }
  if (location) meta.push({ icon: <PinIcon />, text: tz ? `${location} (${tz})` : location });
  if (t.languages.length) meta.push({ icon: <ChatIcon />, text: t.languages.join(", ") });

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pt-7 pb-20 max-sm:px-4">
      {draft && (
        <p className="m-0 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFFAEB] px-4 py-3 text-sm text-ink">
          <strong>Only you can see this preview.</strong> Your profile isn&apos;t public yet.
          <Link href="/settings/profile#public" className="font-semibold text-brand">
            Finish it in Settings
          </Link>
        </p>
      )}
      <TeacherBanner
        priority
        name={name}
        color={t.brand_color}
        banner={bannerFor({ ...t, gradesLine: compressGrades(grades).join(", ") })}
        className="vt-in"
      />
      <p className="m-0 text-sm text-muted">teachers.vikidemyhub.com/t/{slug}</p>

      <section className={`vt-in ${card} flex-row flex-wrap items-center gap-7`}>
        {t.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element -- teacher photo from Supabase Storage or Google
          <img
            src={t.photo_url}
            alt={name}
            className="block size-[148px] flex-none rounded-full border-[5px] border-sky-tint object-cover max-sm:size-[112px]"
          />
        )}
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <div>
            <h1 className="m-0 text-[clamp(30px,3.4vw,42px)] leading-[1.1] font-medium tracking-[-0.02em]">{name}</h1>
            {t.headline && <p className="mt-2 mb-0 text-lg leading-[1.5] text-muted">{t.headline}</p>}
          </div>
          {meta.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-x-[22px] gap-y-2.5 p-0 text-[15px] text-muted">
              {meta.map((m) => (
                <li key={m.text} className="inline-flex items-center gap-2">
                  {m.icon}
                  {m.href ? (
                    <a href={m.href} className="font-semibold text-ink underline underline-offset-2">
                      {m.text}
                    </a>
                  ) : (
                    m.text
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-3 pt-1">
            {offer && (
              <Link
                href={`/t/${slug}/join`}
                className="inline-flex min-h-[50px] items-center rounded-[10px] bg-brand px-6 text-base font-semibold text-white hover:bg-brand-dark"
              >
                Buy class credits
              </Link>
            )}
            {t.accepts_requests && (
              <a
                href="#request"
                className={
                  offer
                    ? "inline-flex min-h-[50px] items-center rounded-[10px] border border-line-strong bg-white px-6 text-base font-semibold text-ink hover:border-ink"
                    : "inline-flex min-h-[50px] items-center rounded-[10px] bg-brand px-6 text-base font-semibold text-white hover:bg-brand-dark"
                }
              >
                Request a class
              </a>
            )}
            <ShareButton name={name} />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {t.intro_video_url && (
            <section aria-label="Introduction video" className={`vt-in ${card} gap-[18px]`}>
              <h2 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">Meet {first}</h2>
              <div className="relative aspect-video overflow-hidden rounded-[20px] bg-ink">
                <IntroVideo
                  src={t.intro_video_url}
                  poster={posterUrl(t.intro_video_url)}
                  name={first}
                  duration={t.intro_video_duration_s ? formatDuration(t.intro_video_duration_s) : null}
                />
              </div>
            </section>
          )}

          {(hasAbout || hasTeaching) && (
            <section className={`vt-in ${card} gap-[22px]`}>
              <h2 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">{hasAbout ? "About me" : "What I teach"}</h2>
              {hasAbout && <p className="m-0 text-base leading-[1.75] whitespace-pre-line">{t.about}</p>}
              {hasTeaching && (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-[18px]">
                  <TagList label="Subjects" items={t.subjects} highlight />
                  <TagList label="Grades" items={compressGrades(grades)} />
                  <TagList label="Curricula" items={t.curricula} />
                </div>
              )}
            </section>
          )}

          {hasHouseRules(houseRules) && <HouseRulesCard first={first} rules={houseRules} />}

          {certifications.length > 0 && (
            <section className={`vt-in ${card} gap-[18px]`}>
              <h2 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">Certifications</h2>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {certifications.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line p-4">
                    <span className="flex size-12 flex-none items-center justify-center rounded-xl bg-sky-tint text-brand">
                      <AwardIcon />
                    </span>
                    <div className="min-w-0 flex-[1_1_220px]">
                      <p className="m-0 text-base font-semibold">{c.title}</p>
                      {(c.issuer || c.year) && (
                        <p className="mt-0.5 mb-0 text-sm text-muted">{[c.issuer, c.year].filter(Boolean).join(" · ")}</p>
                      )}
                    </div>
                    {c.file_url && (
                      <a
                        href={c.file_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center px-3.5 text-[15px] font-semibold text-brand hover:text-brand-dark"
                      >
                        View<span className="sr-only"> {c.title}</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reviews.length > 0 && rating && <ReviewsCard first={first} rating={rating} reviews={reviews} />}
        </div>

        <aside className="sticky top-[88px] flex min-w-0 flex-[1_1_340px] flex-col gap-4 max-[960px]:static">
          {offer && <OfferCard offer={offer} />}
          <section
            id="request"
            aria-label="Request a class"
            className="flex scroll-mt-24 flex-col gap-4 rounded-[28px_28px_28px_6px] bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.08)]"
          >
            {t.accepts_requests ? (
              <>
                <div>
                  <h2 className="m-0 text-xl font-semibold">Request a class with {first}</h2>
                  <p className="mt-1.5 mb-0 text-sm leading-[1.5] text-muted">
                    Tell {first} a little about the learner. {first} will reply by email, usually within a day.
                  </p>
                </div>
                {draft ? (
                  <p className="m-0 rounded-xl bg-surface p-4 text-sm text-muted">
                    Visitors will be able to send you requests here once your profile is public.
                  </p>
                ) : (
                  <RequestForm teacherId={t.id} firstName={first} subjects={t.subjects} grades={grades} />
                )}
              </>
            ) : (
              <>
                <h2 className="m-0 text-xl font-semibold">Not taking new students</h2>
                <p className="m-0 text-sm leading-[1.5] text-muted">
                  {first} isn&apos;t accepting class requests right now. Check back later.
                </p>
              </>
            )}
          </section>
          <div className="flex flex-col gap-3.5 rounded-[20px] bg-white p-5 text-sm text-muted">
            <p className="m-0 flex items-center gap-2.5">
              <MonitorIcon />
              Classes run in the browser. Nothing to install.
            </p>
            <p className="m-0 flex items-center gap-2.5">
              <ClockIcon />
              Classes are 60 minutes, booked in your own time zone
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Reviews from learners who've had classes with this teacher (first name only). */
function ReviewsCard({ first, rating, reviews }: { first: string; rating: { average: string; count: number }; reviews: PublicProfile["reviews"] }) {
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
  const written = reviews.filter((r) => r.review);
  return (
    <section id="reviews" aria-labelledby="reviews-title" className={`vt-in ${card} scroll-mt-24 gap-[18px]`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="reviews-title" className="m-0 text-[22px] font-semibold tracking-[-0.01em]">
          Reviews
        </h2>
        <p className="m-0 flex items-center gap-2 text-[15px]">
          <Stars value={Math.round(Number(rating.average))} />
          <span className="font-semibold">{rating.average}</span>
          <span className="text-muted">
            from {rating.count} {rating.count === 1 ? "review" : "reviews"}
          </span>
        </p>
      </div>
      <p className="m-0 text-sm text-muted">From parents and learners after a class with {first}.</p>
      {written.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {written.map((r) => (
            <li key={r.id} className="flex flex-col gap-1.5 rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars value={r.rating} />
                <span className="text-[13px] text-muted">
                  {r.reviewer} · {month.format(new Date(r.createdAt))}
                </span>
              </div>
              <p className="m-0 text-[15px] leading-[1.6] whitespace-pre-line">{r.review}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill={n <= value ? "#F79009" : "#D0D5DD"}>
          <path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L2.9 9.4l6.3-.9z" />
        </svg>
      ))}
    </span>
  );
}

/** "<First name>'s house rules": what the teacher expects. Anchored at #house-rules (checkout links here). */
function HouseRulesCard({ first, rules }: { first: string; rules: HouseRules }) {
  const column = (title: string, items: string[], kind: "do" | "dont") =>
    items.length > 0 && (
      <div className="min-w-0">
        <h3 className="mt-0 mb-3 text-sm font-semibold text-muted">{title}</h3>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {items.map((r) => (
            <li key={r} className="flex items-start gap-2.5 text-base leading-[1.5]">
              {kind === "do" ? <TickIcon /> : <CrossIcon />}
              <span>
                <span className="sr-only">{kind === "do" ? "Please do: " : "Please don't: "}</span>
                {r}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <section id="house-rules" aria-labelledby="house-rules-title" className={`vt-in ${card} scroll-mt-24 gap-[18px]`}>
      <div>
        <h2 id="house-rules-title" className="m-0 text-[22px] font-semibold tracking-[-0.01em]">
          {first}&apos;s house rules
        </h2>
        <p className="mt-2 mb-0 text-[15px] leading-[1.6] text-muted">
          What {first} expects in their classes. You agree to these when you buy class credits. Cancellations, refunds and payments always
          follow the{" "}
          <Link href="/terms#class-rules" className="font-semibold text-brand hover:text-brand-dark">
            Vikidemy Teachers terms
          </Link>
          .
        </p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-[22px]">
        {column("Please do", rules.do, "do")}
        {column("Please don't", rules.dont, "dont")}
      </div>
    </section>
  );
}

function TagList({ label, items, highlight = false }: { label: string; items: string[]; highlight?: boolean }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mt-0 mb-2.5 text-sm font-semibold text-muted">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => (
          <span
            key={i}
            className={`rounded-full px-3 py-[7px] text-sm font-semibold ${highlight ? "bg-sky-tint text-brand-dark" : "bg-surface"}`}
          >
            {i}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  const card = "rounded-[28px_28px_28px_6px] bg-white p-[clamp(22px,3vw,32px)]";
  return (
    <SkeletonRegion label="Loading this teacher's profile" className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pt-7 pb-20 max-sm:px-4">
      <Skeleton className="h-3.5 w-64" />
      <div className={`${card} flex flex-wrap items-center gap-7`}>
        <Skeleton className="size-[148px] rounded-full max-sm:size-[112px]" />
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-3.5">
          <Skeleton className="h-10 w-72 max-w-full" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <Skeleton className="h-3.5 w-80 max-w-full" />
          <div className="flex gap-3">
            <Skeleton className="h-12 w-32 rounded-[10px]" />
            <Skeleton className="h-12 w-36 rounded-[10px]" />
            <Skeleton className="h-12 w-24 rounded-[10px]" />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <div className={`${card} flex flex-[999_1_560px] flex-col gap-4`}>
          <Skeleton className="h-6 w-32" />
          <SkeletonText lines={3} />
          <div className="mt-2 flex gap-3">
            <Skeleton className="h-8 w-36 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-full" />
          </div>
        </div>
        <div className={`${card} flex flex-[1_1_340px] flex-col gap-3`}>
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3.5 w-full" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[48px] w-full rounded-xl" />
          ))}
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </SkeletonRegion>
  );
}

// Icons
const iconProps = {
  "aria-hidden": true,
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function StarIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="#F79009" className="flex-none">
      <path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.2L12 17l-5.6 3 1.1-6.2L2.9 9.4l6.3-.9z" />
    </svg>
  );
}
function TickIcon() {
  return (
    <svg {...iconProps} className="mt-[3px] flex-none text-brand">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function CrossIcon() {
  return (
    <svg {...iconProps} className="mt-[3px] flex-none text-[#DC6803]">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg {...iconProps} className="flex-none text-brand">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg {...iconProps} className="flex-none text-brand">
      <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps} className="flex-none text-brand">
      <path d="M4 5h16v11H8l-4 4z" />
    </svg>
  );
}
function MonitorIcon() {
  return (
    <svg {...iconProps} className="flex-none text-brand">
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8" />
    </svg>
  );
}
function AwardIcon() {
  return (
    <svg {...iconProps} width={22} height={22} strokeWidth={1.8}>
      <circle cx="12" cy="9" r="5" />
      <path d="m9 13.5-1.5 7.5L12 18.5l4.5 2.5L15 13.5" />
    </svg>
  );
}

/**
 * The bundles as of now: during the teacher's free month, bundles over 8 class credits show when they open.
 * "From ₦… a class" only counts bundles a learner can buy today.
 */
async function BundleListNow({ offer }: { offer: TeacherOffer }) {
  await connection();
  const now = new Date();
  const held = Object.fromEntries(offer.bundles.map((b) => [b.credits, bundleHeldNote(b.credits, offer, now, offer.firstName)]));
  const buyable = offer.bundles.filter((b) => !held[b.credits]);
  const cheapest = Math.min(...(buyable.length ? buyable : offer.bundles).map((b) => b.perClassNgn));
  return (
    <>
      <FromPrice cheapest={cheapest} />
      <BundleList offer={offer} held={held} />
    </>
  );
}

function FromPrice({ cheapest }: { cheapest: number }) {
  return (
    <p className="-mt-2.5 mb-0 text-sm text-muted">
      From <span className="font-semibold text-ink">{naira(cheapest)}</span> a class. 1 class credit = 1 hour of class.
    </p>
  );
}

function BundleList({ offer, held }: { offer: TeacherOffer; held: Record<number, string | null> }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {offer.bundles.map((b) => (
        <li
          key={b.credits}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[15px] ${held[b.credits] ? "border-dashed border-line text-muted" : "border-line"}`}
        >
          <span>
            <span className="font-semibold">{b.credits} class credits</span>
            {held[b.credits] ? (
              <span className="ml-1.5 text-[13px]">{held[b.credits]}</span>
            ) : (
              b.savingNgn > 0 && <span className="ml-1.5 text-[13px] text-brand-dark">save {naira(b.savingNgn)}</span>
            )}
          </span>
          <span className="font-semibold tabular-nums">{naira(b.totalNgn)}</span>
        </li>
      ))}
    </ul>
  );
}

function OfferCard({ offer }: { offer: TeacherOffer }) {
  return (
    <section
      id="classes"
      aria-label={`Class credits for classes with ${offer.firstName}`}
      className="flex scroll-mt-24 flex-col gap-4 rounded-[28px_28px_28px_6px] bg-white p-6 shadow-[0_12px_32px_rgba(16,24,40,0.08)]"
    >
      <h2 className="m-0 text-xl font-semibold">Classes with {offer.firstName}</h2>
      <Suspense fallback={<BundleList offer={offer} held={{}} />}>
        <BundleListNow offer={offer} />
      </Suspense>
      <Link
        href={`/t/${offer.slug}/join`}
        className="flex min-h-[50px] items-center justify-center rounded-[10px] bg-brand px-6 text-base font-semibold text-white hover:bg-brand-dark"
      >
        Get started
      </Link>
      <p className="m-0 text-center text-[13px] text-muted">Pay securely with Paystack. Class credits never expire.</p>
    </section>
  );
}
