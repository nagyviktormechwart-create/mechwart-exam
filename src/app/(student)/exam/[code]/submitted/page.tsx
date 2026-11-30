import { Suspense } from "react";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { isFinished, loadSession } from "@/lib/student/server";
import { normalizeJoinCode } from "@/lib/exam/code";
import { gradeFor } from "@/lib/validation/exam";
import { Shell } from "../../../shell";

export const metadata = { title: "Dolgozat beadva – Exam Studio" };

async function Done({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeJoinCode((await params).code);
  const s = await loadSession(code);
  if (!s) redirect("/join");
  if (!isFinished(s.attempt.status)) redirect(`/exam/${code}/${s.attempt.status === "working" ? "take" : "start"}`);
  const { exam, attempt } = s;

  // eredmény csak akkor, ha a tanár engedélyezte és a javítás kész
  let result: { points: number; max: number; percent: number; grade: number } | null = null;
  if (exam.results_visibility !== "hidden" && attempt.grading_complete) {
    const { data } = await createAdminClient().from("questions").select("points").eq("exam_id", exam.id);
    const max = ((data ?? []) as { points: number }[]).reduce((n, q) => n + Number(q.points), 0);
    const points = Number(attempt.auto_points) + Number(attempt.manual_points);
    const percent = max ? Math.round((points / max) * 1000) / 10 : 0;
    result = { points, max, percent, grade: gradeFor(percent, exam.grade_thresholds) };
  }
  const note = attempt.status === "expired" ? "Az idő lejárt, a dolgozatod automatikusan beadásra került." : attempt.status === "closed_manually" ? "A tanár lezárta a dolgozatot." : "A dolgozatod beadva.";
  return (
    <Shell title="Köszönjük!" subtitle={attempt.student_name}>
      <div className="rounded-xl border border-line bg-surface p-6 text-center">
        <CheckCircle2 size={36} className="mx-auto text-ok" />
        <p className="mt-3 font-medium">{note}</p>
        {result
          ? <p className="mt-3 text-sm text-soft">Eredmény: <span className="font-semibold text-fg">{result.points} / {result.max} pont</span> ({result.percent}%) · jegy: {result.grade}</p>
          : <p className="mt-2 text-sm text-muted">Az eredményt a tanárod ismerteti. Most bezárhatod ezt az oldalt.</p>}
      </div>
    </Shell>
  );
}

export default function SubmittedPage({ params }: { params: Promise<{ code: string }> }) {
  return <Suspense fallback={null}><Done params={params} /></Suspense>;
}
