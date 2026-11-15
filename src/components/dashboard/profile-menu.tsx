"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { logOut } from "@/app/(auth)/actions";

/** The teacher's photo in the top-right corner; opens a small menu. */
export function ProfileMenu({
  name,
  email,
  photoUrl,
  publicSlug,
  isPublic,
}: {
  name: string;
  email: string;
  photoUrl: string | null;
  publicSlug: string | null;
  isPublic: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Close on outside click or Escape (and return focus to the photo).
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const initials =
    (name || email)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  const item =
    "flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[15px] font-medium text-ink hover:bg-surface";

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        aria-label="Your profile menu"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex size-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border-0 bg-ink p-0 text-sm font-semibold text-white ring-offset-2 hover:ring-2 hover:ring-sky focus-visible:ring-2 focus-visible:ring-sky"
      >
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- user photo from Supabase Storage or Google
          <img src={photoUrl} alt="" className="size-full object-cover" />
        ) : (
          initials
        )}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute top-[52px] right-0 z-30 flex w-64 max-w-[calc(100vw-32px)] max-sm:right-auto max-sm:left-0 flex-col gap-0.5 rounded-2xl border border-line bg-white p-2 shadow-[0_16px_40px_rgba(16,24,40,0.14)]"
        >
          <div className="border-b border-line px-3 pt-1.5 pb-2.5">
            <p className="m-0 truncate text-[15px] font-semibold">{name || "Your account"}</p>
            <p className="mt-0.5 mb-0 truncate text-[13px] text-muted">{email}</p>
          </div>
          <Link role="menuitem" href="/settings/profile" className={`${item} mt-1`} onClick={() => setOpen(false)}>
            Edit profile
          </Link>
          {publicSlug && (
            <Link
              role="menuitem"
              href={`/t/${publicSlug}`}
              target="_blank"
              className={item}
              onClick={() => setOpen(false)}
            >
              {isPublic ? "View public page" : "Preview your page"}
            </Link>
          )}
          <form action={logOut} className="mt-1 border-t border-line pt-1">
            <button role="menuitem" type="submit" className={`${item} cursor-pointer border-0 bg-transparent text-[#B42318]`}>
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
