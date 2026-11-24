import { brandColorOrDefault, tint, type Banner } from "@/lib/branding";

/**
 * A teacher's banner, 1600:440 and rounded: their uploaded image (the 800px copy on phones),
 * or the automatic one in their colour with their photo, "Learn with <name>" and what they teach.
 */
export function TeacherBanner({
  banner,
  color,
  name,
  className = "",
  priority = false,
  flatBottom = false,
}: {
  banner: Banner;
  color: string | null | undefined;
  /** For the image's alt text, e.g. "Ngozi Okafor". */
  name: string;
  className?: string;
  priority?: boolean;
  /** Square bottom corners, when the banner sits on top of a card. */
  flatBottom?: boolean;
}) {
  const corners = flatBottom ? "rounded-t-[24px] max-sm:rounded-t-[18px]" : "rounded-[24px] max-sm:rounded-[18px]";
  const frame = `relative aspect-[1600/440] w-full overflow-hidden ${corners} ${className}`;
  if (banner.kind === "image") {
    return (
      <div className={frame}>
        <picture>
          <source media="(max-width: 640px)" srcSet={banner.srcSmall} />
          {/* Already resized to 1600 and 800 wide in Storage, so a plain img is right here. */}
          <img
            src={banner.src}
            alt={`${name}'s banner`}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className="absolute inset-0 size-full object-cover object-left"
          />
        </picture>
      </div>
    );
  }

  const c = brandColorOrDefault(color);
  return (
    <div
      className={`${frame} flex items-center gap-[clamp(14px,3vw,36px)] px-[clamp(18px,4.5vw,64px)]`}
      style={{ background: `linear-gradient(110deg, ${tint(c, 0.16)} 0%, ${tint(c, 0.08)} 55%, ${tint(c, 0.28)} 100%)` }}
    >
      <span aria-hidden="true" className="absolute -right-[6%] -bottom-[60%] aspect-square w-[38%] rounded-full opacity-90" style={{ background: c }} />
      <span aria-hidden="true" className="absolute top-[-30%] right-[22%] aspect-square w-[16%] rounded-full" style={{ background: tint(c, 0.35) }} />
      {banner.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- teacher photo from Supabase Storage or Google
        <img
          src={banner.photoUrl}
          alt=""
          className="relative aspect-square w-[clamp(52px,11vw,132px)] flex-none rounded-full border-[clamp(3px,0.5vw,6px)] border-white object-cover shadow-[0_10px_30px_rgba(16,24,40,0.15)]"
        />
      )}
      <div className="relative min-w-0">
        <p className="m-0 text-[clamp(20px,3.6vw,46px)] leading-[1.05] font-semibold tracking-[-0.025em]" style={{ color: c }}>
          {banner.title}
        </p>
        {banner.line && (
          <p className="mt-[clamp(4px,0.8vw,12px)] mb-0 line-clamp-2 text-[clamp(12px,1.5vw,19px)] leading-[1.35] font-medium text-ink/75">
            {banner.line}
          </p>
        )}
      </div>
    </div>
  );
}
