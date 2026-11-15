import Image from "next/image";

type BrandLogoProps = {
  /** Use the light variant on dark backgrounds */
  onDark?: boolean;
};

export function BrandLogo({ onDark = false }: BrandLogoProps) {
  return (
    <span className="flex items-center gap-3">
      <Image
        src={onDark ? "/landing/logo-on-dark.svg" : "/landing/logo.svg"}
        alt=""
        width={44}
        height={37}
        className="block h-[37px] w-11"
      />
      <span className="flex flex-col leading-[1.1]">
        <span className={`text-base font-semibold tracking-[-0.01em] ${onDark ? "text-white" : "text-ink"}`}>
          Vikidemy Hub
        </span>
        <span
          className={`text-[13px] font-semibold uppercase tracking-[0.08em] ${onDark ? "text-sky-light" : "text-brand"}`}
        >
          Teachers
        </span>
      </span>
    </span>
  );
}
