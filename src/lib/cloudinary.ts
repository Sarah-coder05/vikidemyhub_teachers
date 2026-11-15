import "server-only";
import { createHash } from "node:crypto";

/**
 * Cloudinary (same account as Vikidemy Hub) for intro videos.
 * Uploads are signed by our server, so only signed-in teachers can upload, and only into
 * their own folder. After upload the server reads the video back from Cloudinary to check
 * its real duration and size before saving it to the profile.
 */

export const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 120;
const VIDEO_FORMATS = ["mp4", "mov"];

export function getCloudinaryConfig() {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function videoFolder(teacherId: string) {
  return `vikidemy-teachers/intro-videos/${teacherId}`;
}

function sign(params: Record<string, string | number>, apiSecret: string) {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(toSign + apiSecret).digest("hex");
}

/** Parameters the browser needs to upload one video straight to Cloudinary. */
export function signVideoUpload(teacherId: string) {
  const config = getCloudinaryConfig();
  if (!config) return null;
  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    folder: videoFolder(teacherId),
    public_id: `intro-${timestamp}`,
    timestamp,
  };
  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    ...params,
    signature: sign(params, config.apiSecret),
  };
}

type CloudinaryVideo = {
  public_id: string;
  format: string;
  bytes: number;
  duration?: number;
  secure_url: string;
  resource_type: string;
  video_metadata?: { format?: { duration?: string | number } };
};

function authHeader(config: NonNullable<ReturnType<typeof getCloudinaryConfig>>) {
  return `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString("base64")}`;
}

/** Reads the uploaded video's real details from Cloudinary (never trust the browser). */
export async function getVideo(publicId: string): Promise<CloudinaryVideo | null> {
  const config = getCloudinaryConfig();
  if (!config) return null;
  // media_metadata=true asks Cloudinary to include the probed length and format.
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/resources/video/upload/${publicId
      .split("/")
      .map(encodeURIComponent)
      .join("/")}?media_metadata=true`,
    { headers: { Authorization: authHeader(config) }, cache: "no-store" },
  );
  if (!res.ok) {
    console.warn(`Cloudinary resource lookup failed: ${res.status}`);
    return null;
  }
  const video = (await res.json()) as CloudinaryVideo;
  // Some files only report their length inside the probed metadata.
  if (!video.duration) {
    const probed = Number(video.video_metadata?.format?.duration);
    if (Number.isFinite(probed) && probed > 0) video.duration = probed;
  }
  if (!video.duration) {
    console.warn("Cloudinary video has no duration", {
      format: video.format,
      bytes: video.bytes,
      keys: Object.keys(video).join(","),
    });
  }
  return video;
}

export async function deleteVideo(publicId: string) {
  const config = getCloudinaryConfig();
  if (!config) return;
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, invalidate: "true", timestamp };
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    api_key: config.apiKey,
    signature: sign(params, config.apiSecret),
  });
  await fetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/video/destroy`, {
    method: "POST",
    body,
    cache: "no-store",
  }).catch(() => {});
}

/** Checks a freshly uploaded video belongs to this teacher and fits the limits. */
export function validateVideo(video: CloudinaryVideo, teacherId: string): string | null {
  if (!video.public_id.startsWith(`${videoFolder(teacherId)}/`)) return "That video doesn't belong to your account.";
  if (!VIDEO_FORMATS.includes(video.format.toLowerCase())) return "Please upload an MP4 or MOV video.";
  if (video.bytes > VIDEO_MAX_BYTES) return "Please upload a video under 200 MB.";
  if (!video.duration) return "We couldn't read that video. Please try a different file.";
  if (video.duration > VIDEO_MAX_SECONDS + 0.5) return "Please keep your intro video to 2 minutes or less.";
  return null;
}

/** A web-friendly version: Cloudinary converts and compresses it on first view. */
export function playbackUrl(cloudName: string, publicId: string) {
  return `https://res.cloudinary.com/${cloudName}/video/upload/q_auto,vc_auto/${publicId}.mp4`;
}

/** A still frame from the video, for the poster image. */
export function posterUrl(videoUrl: string) {
  return videoUrl.replace("/video/upload/q_auto,vc_auto/", "/video/upload/so_1,q_auto,f_jpg/").replace(/\.mp4$/, ".jpg");
}
