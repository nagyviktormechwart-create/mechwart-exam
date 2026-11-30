import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/db/auth";
import { isoToLocal } from "@/lib/time";
import type { ExamRow } from "@/lib/db/types";
import { updateExam } from "../../actions";
import { ExamForm, type ExamDefaults } from "../../exam-form";

export const metadata = { title: "Dolgozat szerkesztése – Exam Studio" };

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const e = data as ExamRow;
  const th = (g: number) => e.grade_thresholds.find((t) => t.grade === g)?.min ?? 0;
  const defaults: ExamDefaults = {
    title: e.title, subject: e.subject ?? "", topic: e.topic ?? "", instructions: e.instructions ?? "", time_limit_minutes: e.time_limit_minutes?.toString() ?? "",
    opens_at: isoToLocal(e.opens_at), closes_at: isoToLocal(e.closes_at), shuffle_questions: e.shuffle_questions, shuffle_options: e.shuffle_options,
    allow_back: e.allow_back, allow_restart: e.allow_restart, allow_duplicate_names: e.allow_duplicate_names, auto_submit: e.auto_submit,
    require_fullscreen: e.require_fullscreen, results_visibility: e.results_visibility, g2: th(2), g3: th(3), g4: th(4), g5: th(5),
  };
  return <ExamForm action={updateExam.bind(null, id)} defaults={defaults} cancelHref={`/exams/${id}`} submitLabel="Mentés" />;
}

async function Back({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Link href={`/exams/${id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Vissza a dolgozathoz</Link>;
}

export default function EditExamPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <PageHeader back={<Suspense fallback={null}><Back params={params} /></Suspense>} title="Dolgozat beállításai" />
      <Suspense fallback={<p className="text-sm text-subtle">Betöltés…</p>}><Edit params={params} /></Suspense>
    </>
  );
}
