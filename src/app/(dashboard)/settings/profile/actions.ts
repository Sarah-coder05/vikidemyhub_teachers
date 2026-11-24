"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getUserId } from "@/lib/auth/dal";
import { deleteVideo, getCloudinaryConfig, getVideo, playbackUrl, signVideoUpload, validateVideo } from "@/lib/cloudinary";
import { countryNames } from "@/lib/countries";
import { ABOUT_MAX, HEADLINE_MAX, isValidSlug, missingForPublic, profileTag } from "@/lib/profile";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { sortGrades } from "@/lib/grades";
import { validateHouseRules } from "@/lib/house-rules";
import { BANNER, checkBannerFile, isBrandColor } from "@/lib/branding";
import { CURRICULA } from "@/lib/teacher-options";

export type ProfileState = { ok?: boolean; error?: string; message?: string } | undefined;

function text(fd: FormData, name: string) {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function list(fd: FormData, name: string) {
  return [
    ...new Set(
      fd
        .getAll(name)
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ];
}

async function requireTeacher() {
  const { supabase, userId } = await getUserId();
  if (!userId) redirect("/login");
  return { supabase, userId };
}

/** Clears the cached public page(s) so edits show straight away. */
function refreshPublicPage(...slugs: (string | null | undefined)[]) {
  for (const s of new Set(slugs)) if (s) updateTag(profileTag(s));
}

// ---------------------------------------------------------------------------
// Profile form ("Save changes")
// ---------------------------------------------------------------------------

export async function saveProfile(_prev: ProfileState, fd: FormData): Promise<ProfileState> {
  const { supabase, userId } = await requireTeacher();

  const fullName = text(fd, "full_name");
  const headline = text(fd, "headline");
  const about = text(fd, "about").replace(/\r\n/g, "\n");
  const yearsRaw = text(fd, "years_teaching");
  const city = text(fd, "city");
  const country = text(fd, "country");
  const languages = list(fd, "languages").slice(0, 15);
  const subjects = list(fd, "subjects");
  const grades = sortGrades(list(fd, "grades"));
  const curricula = list(fd, "curricula").filter((c) => (CURRICULA as readonly string[]).includes(c));
  const slug = text(fd, "public_slug").toLowerCase();
  const isPublic = fd.get("is_public") === "on";
  const acceptsRequests = fd.get("accepts_requests") === "on";
  const photoUrl = text(fd, "photo_url") || null;
  const bannerUrl = text(fd, "banner_url") || null;
  const brandColorRaw = text(fd, "brand_color");
  if (brandColorRaw && !isBrandColor(brandColorRaw)) return { error: "Please choose one of the colours shown." };
  const brandColor = brandColorRaw ? brandColorRaw.toUpperCase() : null;
  // Every row is sent (empty ones too), so read them raw rather than with list().
  const rawRules = (name: string) => fd.getAll(name).filter((v): v is string => typeof v === "string");
  const houseRules = validateHouseRules({ do: rawRules("rule_do"), dont: rawRules("rule_dont") });
  if ("error" in houseRules) return { error: houseRules.error };

  if (!fullName) return { error: "Please enter your name." };
  if (fullName.length > 120) return { error: "That name is too long." };
  if (headline.length > HEADLINE_MAX) return { error: `Keep your headline to ${HEADLINE_MAX} characters.` };
  if (about.length > ABOUT_MAX) return { error: `Keep About me to ${ABOUT_MAX} characters.` };
  const years = yearsRaw === "" ? null : Number(yearsRaw);
  if (years !== null && (!Number.isInteger(years) || years < 0 || years > 70)) {
    return { error: "Years teaching should be a whole number between 0 and 70." };
  }
  if (city.length > 80) return { error: "That city name is too long." };
  if (country && !countryNames().includes(country)) return { error: "Please choose your country from the list." };
  if (languages.some((l) => l.length > 40)) return { error: "Please shorten that language name." };
  if (subjects.length === 0) return { error: "Please choose at least one subject." };
  if (subjects.length > 30 || subjects.some((s) => s.length > 60)) return { error: "Please shorten your subject list." };
  if (slug && !isValidSlug(slug)) {
    return { error: "Your link can use lowercase letters, numbers and hyphens (3 to 40 characters)." };
  }

  const { data: current } = await supabase
    .from("teachers")
    .select("photo_url, public_slug, banner_url")
    .eq("id", userId)
    .single();

  // Only accept a photo from this teacher's avatars folder, or the one already saved.
  const avatarPrefix = `${getSupabaseEnv().url}/storage/v1/object/public/avatars/${userId}/`;
  if (photoUrl && !photoUrl.startsWith(avatarPrefix) && photoUrl !== current?.photo_url) {
    return { error: "Please upload your photo again." };
  }

  // Only accept a banner this teacher uploaded (processed into their banners folder), or the one already saved.
  const bannerPrefix = `${getSupabaseEnv().url}/storage/v1/object/public/banners/${userId}/`;
  if (bannerUrl && !(bannerUrl.startsWith(bannerPrefix) && bannerUrl.endsWith("-1600.webp")) && bannerUrl !== current?.banner_url) {
    return { error: "Please upload your banner again." };
  }

  if (isPublic) {
    const missing = missingForPublic({ photo_url: photoUrl, headline, about, subjects });
    if (!slug) missing.push("a link");
    if (missing.length) return { error: `To make your profile public, add ${missing.join(", ")}.` };
  }

  const { error } = await supabase
    .from("teachers")
    .update({
      full_name: fullName,
      photo_url: photoUrl,
      headline: headline || null,
      about: about || null,
      years_teaching: years,
      city: city || null,
      country: country || null,
      languages,
      subjects,
      grades,
      curricula,
      public_slug: slug || null,
      is_public: isPublic,
      accepts_requests: acceptsRequests,
      banner_url: bannerUrl,
      brand_color: brandColor,
    })
    .eq("id", userId);

  if (error) {
    if (error.code === "23505") return { error: "That link is already taken. Please try another." };
    if (error.hint === "profile_incomplete") return { error: error.message };
    return { error: "Couldn't save your profile. Please try again." };
  }

  const { error: rulesError } = await supabase.rpc("replace_house_rules", {
    p_do: houseRules.rules.do,
    p_dont: houseRules.rules.dont,
  });
  if (rulesError) {
    if (rulesError.hint === "too_many_house_rules") return { error: rulesError.message };
    return { error: "Your profile saved, but your house rules didn't. Please try again." };
  }

  // The old banner (and its phone copy) is no longer used.
  if (current?.banner_url && current.banner_url !== bannerUrl && current.banner_url.startsWith(bannerPrefix)) {
    const old = current.banner_url.slice(bannerPrefix.length - `${userId}/`.length);
    await supabase.storage.from("banners").remove([old, old.replace(/-1600\.webp$/, "-800.webp")]);
  }

  refreshPublicPage(current?.public_slug, slug);
  return { ok: true, message: "All changes saved" };
}

// ---------------------------------------------------------------------------
// Banner: the browser uploads the original to {userId}/upload-…; this resizes it to
// 1600×440 (cover crop, keeping the left side) plus an 800×220 copy for phones.
// The new URL is saved with "Save changes".
// ---------------------------------------------------------------------------

export async function processBanner(uploadPath: string): Promise<{ url: string } | { error: string }> {
  const { supabase, userId } = await requireTeacher();
  if (typeof uploadPath !== "string" || !uploadPath.startsWith(`${userId}/upload-`) || uploadPath.includes("..")) {
    return { error: "Please upload your banner again." };
  }
  const bucket = supabase.storage.from("banners");
  try {
    const { data: original, error } = await bucket.download(uploadPath);
    if (error || !original) return { error: "Please upload your banner again." };
    const problem = checkBannerFile({ type: original.type, size: original.size });
    if (problem) return { error: problem };

    const sharp = (await import("sharp")).default;
    const input = Buffer.from(await original.arrayBuffer());
    const resize = (width: number, height: number) =>
      sharp(input, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize(width, height, { fit: "cover", position: "left" })
        .webp({ quality: 82 })
        .toBuffer();
    const [large, small] = await Promise.all([resize(BANNER.width, BANNER.height), resize(BANNER.smallWidth, BANNER.smallHeight)]);

    const base = `${userId}/banner-${Date.now()}`;
    const opts = { contentType: "image/webp", cacheControl: "31536000" };
    const [a, b] = await Promise.all([bucket.upload(`${base}-1600.webp`, large, opts), bucket.upload(`${base}-800.webp`, small, opts)]);
    if (a.error || b.error) return { error: "Couldn't save your banner. Please try again." };
    return { url: bucket.getPublicUrl(`${base}-1600.webp`).data.publicUrl };
  } catch {
    return { error: "We couldn't read that image. Please try a different JPG or PNG." };
  } finally {
    await bucket.remove([uploadPath]);
  }
}

// ---------------------------------------------------------------------------
// Intro video (Cloudinary)
// ---------------------------------------------------------------------------

export async function getVideoUploadParams(): Promise<
  { params: NonNullable<ReturnType<typeof signVideoUpload>> } | { error: string }
> {
  const { userId } = await requireTeacher();
  const params = signVideoUpload(userId);
  if (!params) return { error: "Video uploads aren't set up yet. Please try again later." };
  return { params };
}

export async function saveIntroVideo(publicId: string, filename: string): Promise<ProfileState> {
  const { supabase, userId } = await requireTeacher();
  const config = getCloudinaryConfig();
  if (!config) return { error: "Video uploads aren't set up yet." };

  const video = await getVideo(publicId);
  if (!video) return { error: "We couldn't find that upload. Please try again." };
  const problem = validateVideo(video, userId);
  if (problem) {
    if (video.public_id.startsWith(`vikidemy-teachers/intro-videos/${userId}/`)) await deleteVideo(video.public_id);
    return { error: problem };
  }

  const { data: current } = await supabase
    .from("teachers")
    .select("intro_video_public_id, public_slug")
    .eq("id", userId)
    .single();

  const { error } = await supabase
    .from("teachers")
    .update({
      intro_video_url: playbackUrl(config.cloudName, video.public_id),
      intro_video_public_id: video.public_id,
      intro_video_duration_s: Math.max(1, Math.round(video.duration!)),
      intro_video_bytes: video.bytes,
      intro_video_filename: filename.slice(0, 200) || `${video.public_id.split("/").pop()}.${video.format}`,
      intro_video_uploaded_at: new Date().toISOString(),
    })
    .eq("id", userId);
  if (error) return { error: "Couldn't save your video. Please try again." };

  if (current?.intro_video_public_id && current.intro_video_public_id !== video.public_id) {
    await deleteVideo(current.intro_video_public_id);
  }
  refreshPublicPage(current?.public_slug);
  return { ok: true };
}

export async function removeIntroVideo(): Promise<ProfileState> {
  const { supabase, userId } = await requireTeacher();
  const { data: current } = await supabase
    .from("teachers")
    .select("intro_video_public_id, public_slug")
    .eq("id", userId)
    .single();

  const { error } = await supabase
    .from("teachers")
    .update({
      intro_video_url: null,
      intro_video_public_id: null,
      intro_video_duration_s: null,
      intro_video_bytes: null,
      intro_video_filename: null,
      intro_video_uploaded_at: null,
    })
    .eq("id", userId);
  if (error) return { error: "Couldn't remove your video. Please try again." };

  if (current?.intro_video_public_id) await deleteVideo(current.intro_video_public_id);
  refreshPublicPage(current?.public_slug);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Certifications
// ---------------------------------------------------------------------------

export type CertificationInput = {
  id?: string;
  title: string;
  issuer: string;
  year: string;
  file_url: string | null;
  file_path: string | null;
  file_name: string | null;
};

function validateCertification(c: CertificationInput, userId: string) {
  const title = c.title.trim();
  const issuer = c.issuer.trim();
  const year = c.year.trim() === "" ? null : Number(c.year);
  if (!title) return { error: "Please enter the certification title." } as const;
  if (title.length > 120 || issuer.length > 120) return { error: "Please shorten the title or issuer." } as const;
  if (year !== null && (!Number.isInteger(year) || year < 1950 || year > new Date().getFullYear() + 1)) {
    return { error: "Please enter a valid year." } as const;
  }
  const prefix = `${getSupabaseEnv().url}/storage/v1/object/public/certificates/${userId}/`;
  if (c.file_url && (!c.file_url.startsWith(prefix) || !c.file_path?.startsWith(`${userId}/`))) {
    return { error: "Please upload the certificate again." } as const;
  }
  return {
    row: {
      title,
      issuer: issuer || null,
      year,
      file_url: c.file_url,
      file_path: c.file_path,
      file_name: c.file_name?.slice(0, 200) ?? null,
    },
  } as const;
}

async function currentSlug(supabase: Awaited<ReturnType<typeof requireTeacher>>["supabase"], userId: string) {
  const { data } = await supabase.from("teachers").select("public_slug").eq("id", userId).single();
  return data?.public_slug;
}

export async function saveCertification(input: CertificationInput): Promise<ProfileState & { id?: string }> {
  const { supabase, userId } = await requireTeacher();
  const checked = validateCertification(input, userId);
  if ("error" in checked) return { error: checked.error };

  if (input.id) {
    const { data: old } = await supabase
      .from("teacher_certifications")
      .select("file_path")
      .eq("id", input.id)
      .single();
    const { error } = await supabase.from("teacher_certifications").update(checked.row).eq("id", input.id);
    if (error) return { error: "Couldn't save the certification. Please try again." };
    if (old?.file_path && old.file_path !== checked.row.file_path) {
      await supabase.storage.from("certificates").remove([old.file_path]);
    }
    refreshPublicPage(await currentSlug(supabase, userId));
    return { ok: true, id: input.id };
  }

  const { data, error } = await supabase
    .from("teacher_certifications")
    .insert({ teacher_id: userId, ...checked.row })
    .select("id")
    .single();
  if (error) {
    if (error.code === "P0001") return { error: error.message };
    return { error: "Couldn't add the certification. Please try again." };
  }
  refreshPublicPage(await currentSlug(supabase, userId));
  return { ok: true, id: data.id };
}

export async function deleteCertification(id: string): Promise<ProfileState> {
  const { supabase, userId } = await requireTeacher();
  const { data: cert } = await supabase.from("teacher_certifications").select("file_path").eq("id", id).single();
  const { error } = await supabase.from("teacher_certifications").delete().eq("id", id);
  if (error) return { error: "Couldn't delete the certification. Please try again." };
  if (cert?.file_path) await supabase.storage.from("certificates").remove([cert.file_path]);
  refreshPublicPage(await currentSlug(supabase, userId));
  return { ok: true };
}
