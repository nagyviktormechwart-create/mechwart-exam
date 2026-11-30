import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { availability, findExam, isFinished, loadSession } from "@/lib/student/server";
import { normalizeJoinCode } from "@/lib/exam/code";
import { Shell } from "../../shell";
import { NameForm } from "./name-form";

export const metadata = { title: "Belépés – Exam Studio" };

async function Step({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeJoinCode((await params).code);
  const session = await loadSession(code);
  if (session) redirect(`/exam/${code}/${session.attempt.status === "working" ? "take" : isFinished(session.attempt.status) ? "submitted" : "start"}`);
  const exam = await findExam(code);
  const av = exam ? availability(exam) : "closed";
  if (!exam || av !== "ok")
    return <Shell title={av === "not_open" ? "Még nem kezdődött el" : "A dolgozat nem érhető el"} subtitle={av === "not_open" ? "Próbáld újra a megadott kezdés után." : "A kód hibás, vagy a dolgozat már lezárult."}><p className="text-center text-sm"><Link href="/join" className="text-accent hover:underline">Másik kód megadása</Link></p></Shell>;
  return <Shell title={exam.title} subtitle={exam.subject ?? undefined}><NameForm code={code} /></Shell>;
}

export default function ExamEntryPage({ params }: { params: Promise<{ code: string }> }) {
  return <Suspense fallback={null}><Step params={params} /></Suspense>;
}
