import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { loadGrading } from "@/lib/teacher/grading";
import { EmptyState, PageHeader } from "@/components/ui";
import { GradingBoard } from "./grading-board";

export const metadata = { title: "Javítás – Exam Studio" };

async function Grading({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const data = await loadGrading(supabase, id);
  if (!data) notFound();
  return (
    <>
      <PageHeader back={<Link href={`/exams/${id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Vissza a dolgozathoz</Link>}
        title="Javítás" subtitle={`${data.exam.title} – kifejtős és programozási válaszok`} />
      {data.manualQuestions.length === 0 ? <EmptyState title="Nincs kézzel javítandó kérdés" text="Ebben a dolgozatban minden kérdést automatikusan javít a rendszer." />
        : data.finishedCount === 0 ? <EmptyState title="Még nincs beadott dolgozat" text="A javítás a dolgozatok beadása vagy lezárása után kezdhető el." />
        : data.items.length === 0 ? <EmptyState title="Nincs javítandó válasz" text="A diákok nem adtak választ a kézzel javítandó kérdésekre (azok automatikusan 0 pontot kaptak)." />
        : <GradingBoard examId={id} initial={data} />}
    </>
  );
}

export default function GradingPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}><Grading params={params} /></Suspense>;
}
