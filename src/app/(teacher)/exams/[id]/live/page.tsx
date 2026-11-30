import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { loadLive } from "@/lib/teacher/live";
import { PageHeader, StatusBadge } from "@/components/ui";
import type { ExamStatus } from "@/lib/validation/exam";
import { LiveMonitor } from "./live-monitor";

export const metadata = { title: "Élő monitor – Exam Studio" };

async function Monitor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const data = await loadLive(supabase, id);
  if (!data) notFound();
  return (
    <>
      <PageHeader
        back={<Link href={`/exams/${id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Vissza a dolgozathoz</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{data.exam.title}<StatusBadge status={data.exam.status as ExamStatus} /></span>}
        subtitle="Élő felügyelet – a lista magától frissül."
      />
      <LiveMonitor examId={id} initial={data} />
    </>
  );
}

export default function LivePage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}><Monitor params={params} /></Suspense>;
}
