"use server";

import { escapeHtml, sendEmail, emailConfigured } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";

export type RequestState =
  | { sent?: boolean; error?: string; fields?: Record<string, string> }
  | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(fd: FormData, name: string) {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export async function requestClass(_prev: RequestState, fd: FormData): Promise<RequestState> {
  const teacherId = text(fd, "teacher_id");
  const name = text(fd, "name");
  const email = text(fd, "email").toLowerCase();
  const subject = text(fd, "subject");
  const level = text(fd, "level");
  const message = text(fd, "message");
  const fields = { name, email, subject, level, message };

  // Hidden field real people never fill in; bots usually do. Pretend it worked.
  if (text(fd, "website")) return { sent: true };

  if (!name || name.length > 100) return { error: "Please enter your name.", fields };
  if (!EMAIL_RE.test(email) || email.length > 254) return { error: "Please enter a valid email address.", fields };
  if (subject.length > 80) return { error: "Please choose a subject.", fields };
  if (message.length > 1000) return { error: "Please keep your message under 1000 characters.", fields };
  if (fd.get("agree") !== "on") {
    return { error: "Please agree to the Terms and Privacy Policy so the teacher can contact you.", fields };
  }

  // Inserted as a logged-out visitor: the database only accepts it for a public
  // teacher who accepts requests, and limits how many arrive per day.
  const supabase = createPublicClient();

  // The grade must be one this teacher teaches.
  if (level) {
    const { data: teacher } = await supabase.from("teachers").select("grades").eq("id", teacherId).maybeSingle();
    if (!teacher?.grades.includes(level)) return { error: "Please choose one of the grades this teacher teaches.", fields };
  }
  const { error } = await supabase.from("class_requests").insert({
    teacher_id: teacherId,
    name,
    email,
    subject: subject || null,
    level: level || null,
    message: message || null,
  });
  if (error) {
    if (error.hint === "rate_limited") return { error: "You've sent a few requests already. Please try again tomorrow.", fields };
    if (error.code === "42501") return { error: "This teacher isn't taking new requests right now.", fields };
    return { error: "Couldn't send your request. Please try again.", fields };
  }

  await notifyTeacher(teacherId, { name, email, subject, level, message });
  return { sent: true };
}

/** Emails the teacher about a new request, when email sending is set up. */
async function notifyTeacher(
  teacherId: string,
  r: { name: string; email: string; subject: string; level: string; message: string },
) {
  if (!emailConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const admin = createAdminClient();
    const { data: teacher } = await admin.from("teachers").select("email, full_name").eq("id", teacherId).single();
    if (!teacher) return;
    const site = process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com";
    const first = teacher.full_name?.split(" ")[0] ?? "there";
    const rows = [
      ["From", `${r.name} (${r.email})`],
      ["Subject", r.subject],
      ["Grade", r.level],
      ["Message", r.message],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `<p style="margin:0 0 8px"><strong>${k}:</strong> ${escapeHtml(v).replace(/\n/g, "<br>")}</p>`)
      .join("");
    await sendEmail({
      to: teacher.email,
      replyTo: r.email,
      subject: `New class request from ${r.name}`,
      html: `<p>Hi ${escapeHtml(first)},</p><p>Someone asked for a class through your Vikidemy Teachers profile.</p>${rows}<p>Reply to this email to answer them, or see it in your <a href="${site}/dashboard">dashboard</a>.</p>`,
    });
  } catch {
    // Never fail the visitor's request because the notification couldn't be sent.
  }
}
