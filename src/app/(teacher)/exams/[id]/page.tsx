import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { PageHeader, StatusBadge, card } from "@/components/ui";
import { fromDbQuestion } from "@/lib/exam/question-model";
import type { ExamRow, OptionRow, QuestionRow } from "@/lib/db/types";
import { RESULTS_LABELS } from "@/lib/validation/exam";
import { CopyCode } from "./copy-code";
import { ExamActions } from "./exam-actions";
import { QuestionList } from "./question-list";

export const metadata = { title: "Dolgozat – Exam Studio" };

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const exam = data as ExamRow;
  const { data: qs } = await supabase.from("questions").select("*").eq("exam_id", id).order("position");
  const questions = (qs ?? []) as QuestionRow[];
  const { data: os } = questions.length ? await supabase.from("question_options").select("*").in("question_id", questions.map((q) => q.id)) : { data: [] };
  const options = (os ?? []) as OptionRow[];
  const items = questions.map((q) => ({ id: q.id, input: fromDbQuestion(q, options.filter((o) => o.question_id === q.id)) }));
  const maxPoints = items.reduce((s, i) => s + i.input.points, 0);
  const stat = "text-xl font-semibold tracking-tight";
  return (
    <>
      <PageHeader
        back={<Link href="/exams" className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Dolgozatok</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{exam.title}<StatusBadge status={exam.status} /></span>}
        subtitle={[exam.subject, exam.topic].filter(Boolean).join(" · ") || undefined}
        actions={<ExamActions id={exam.id} status={exam.status} />}
      />

      <div className="mb-10 grid gap-4 md:grid-cols-4">
        <div className={`${card} p-5 md:col-span-2`}>
          <div className="text-xs font-medium uppercase tracking-wide text-subtle">Belépési kód</div>
          <div className="mt-2">{exam.join_code ? <CopyCode code={exam.join_code} /> : <span className="text-sm text-muted">A kód a közzétételkor jön létre.</span>}</div>
        </div>
        <div className={`${card} p-5`}><div className="text-xs font-medium uppercase tracking-wide text-subtle">Kérdések</div><div className={`mt-2 ${stat}`}>{items.length}<span className="ml-1.5 text-sm font-normal text-muted">· {maxPoints} pont</span></div></div>
        <div className={`${card} p-5`}><div className="text-xs font-medium uppercase tracking-wide text-subtle">Időlimit</div><div className={`mt-2 ${stat}`}>{exam.time_limit_minutes ? <>{exam.time_limit_minutes}<span className="ml-1.5 text-sm font-normal text-muted">perc</span></> : <span className="text-muted">nincs</span>}</div></div>
      </div>
      <p className="-mt-6 mb-10 text-xs text-subtle">{RESULTS_LABELS[exam.results_visibility]}</p>

      <section>
        <h2 className="mb-3 text-sm font-medium text-soft">Kérdések</h2>
        <QuestionList examId={exam.id} items={items} locked={exam.status === "active" || exam.status === "closed"} />
      </section>
    </>
  );
}

export default function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}><Detail params={params} /></Suspense>;
}
