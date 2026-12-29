import { notFound } from "next/navigation";
import { Suspense } from "react";
import { QuizTaker } from "@/components/assessments/quiz-taker";
import { assessmentRole, isUuid, loadAssessment, studentView, submitIfOverTime } from "@/lib/assessments";
import { getLearnerViewer } from "@/lib/auth/dal";
import { learnerTheme } from "@/lib/branding";
import { classTime } from "@/lib/slots";
import { createAdminClient } from "@/lib/supabase/admin";
import LearnerHomeLoading from "../../loading";

export const metadata = { title: "Assessment — Vikidemy Teachers" };

export default function AssessmentPage({ params }: { params: Promise<{ recipientId: string }> }) {
  return (
    <Suspense fallback={<LearnerHomeLoading />}>
      <Take params={params} />
    </Suspense>
  );
}

async function Take({ params }: { params: Promise<{ recipientId: string }> }) {
  const { recipientId } = await params;
  if (!isUuid(recipientId)) notFound();
  const who = await getLearnerViewer();
  const role = await assessmentRole(recipientId, who.userId);
  if (role !== "learner" && role !== "parent") notFound();
  const admin = createAdminClient();
  const { data: r0 } = await admin.from("assessment_recipients").select("*").eq("id", recipientId).single();
  const loaded = r0 ? await loadAssessment(r0.assessment_id) : null;
  if (!r0 || !loaded) notFound();
  // If time ran out while they were away, what they answered is submitted now.
  const r = role === "learner" ? await submitIfOverTime(r0, loaded.assessment, loaded.questions) : r0;
  const { data: t } = await admin.from("teachers").select("full_name, brand_color").eq("id", loaded.assessment.teacher_id).single();
  const teacherName = t?.full_name ?? "Your teacher";
  const view = studentView(loaded.assessment, r, loaded.questions, teacherName);
  const zone = who.learner.timezone || "Africa/Lagos";
  return (
    <div style={learnerTheme(t?.brand_color) as React.CSSProperties}>
      <QuizTaker
        key={`${r.id}:${r.attempt}:${r.submitted_at ?? ""}`}
        view={view}
        readOnly={role === "parent"}
        teacherFirst={teacherName.split(" ")[0]}
        updatedLabel={r.score_updated_at ? classTime(r.score_updated_at, zone, { weekday: "short" }) : null}
      />
    </div>
  );
}
