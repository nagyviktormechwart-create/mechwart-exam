import { Suspense } from "react";
import { redirect } from "next/navigation";
import { buildStudentQuestions } from "@/lib/student/present";
import { finalizeAttempt, isFinished, loadSession, loadStudentData, pastDeadline } from "@/lib/student/server";
import { normalizeJoinCode } from "@/lib/exam/code";
import { ExamTaker } from "./exam-taker";

export const metadata = { title: "Dolgozat – Exam Studio" };

async function Take({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeJoinCode((await params).code);
  const s = await loadSession(code);
  if (!s) redirect(`/exam/${code}`);
  if (isFinished(s.attempt.status)) redirect(`/exam/${code}/submitted`);
  if (s.attempt.status !== "working") redirect(`/exam/${code}/start`);
  // lejárt idő vagy lezárt dolgozat: szerveroldali lezárás, nem a böngészőre bízva
  if (pastDeadline(s.attempt)) { await finalizeAttempt(s.attempt, "expired"); redirect(`/exam/${code}/submitted`); }
  if (s.exam.status !== "active") { await finalizeAttempt(s.attempt, "closed_manually"); redirect(`/exam/${code}/submitted`); }

  const data = await loadStudentData(s.attempt);
  const questions = buildStudentQuestions(data.questions, data.options, { shuffleQuestions: s.exam.shuffle_questions, shuffleOptions: s.exam.shuffle_options, seed: s.attempt.shuffle_seed });
  return (
    <ExamTaker code={code} attemptId={s.attempt.id} title={s.exam.title} questions={questions} initialAnswers={data.answers}
      deadline={s.attempt.deadline_at} serverNow={new Date().toISOString()} allowBack={s.exam.allow_back} autoSubmit={s.exam.auto_submit} requireFullscreen={s.exam.require_fullscreen} />
  );
}

export default function TakePage({ params }: { params: Promise<{ code: string }> }) {
  return <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-muted">Betöltés…</div>}><Take params={params} /></Suspense>;
}
