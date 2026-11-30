import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, FilePlus2, Upload } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { FINISHED_STATUSES } from "@/lib/teacher/grading";
import { formatDateTime } from "@/lib/time";
import { EmptyState, PageHeader, StatusBadge, btnPrimary, card } from "@/components/ui";
import type { ExamStatus } from "@/lib/validation/exam";

export const metadata = { title: "Áttekintés – Exam Studio" };

async function Summary() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("exams").select("id,title,subject,status,updated_at").order("updated_at", { ascending: false });
  const exams = (data ?? []) as { id: string; title: string; subject: string | null; status: ExamStatus; updated_at: string }[];
  const count = (s: ExamStatus) => exams.filter((e) => e.status === s).length;
  const { count: toGrade } = await supabase.from("student_attempts").select("id", { count: "exact", head: true }).in("status", FINISHED_STATUSES).eq("grading_complete", false);
  const stats = [
    { label: "Aktív", value: count("active"), hint: "most fut" },
    { label: "Befejezett", value: count("closed"), hint: "lezárt dolgozat" },
    { label: "Javításra vár", value: toGrade ?? 0, hint: "beadott dolgozat" },
    { label: "Összes", value: exams.length, hint: `${count("draft")} piszkozat` },
  ];
  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className={`${card} p-5`}>
            <div className="text-xs font-medium uppercase tracking-wide text-subtle">{s.label}</div>
            <div className="mt-2 text-3xl font-semibold tracking-tight">{s.value}</div>
            <div className="mt-0.5 text-xs text-muted">{s.hint}</div>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-soft">Legutóbbi dolgozatok</h2>
          {exams.length > 0 && <Link href="/exams" className="flex items-center gap-1 text-xs text-muted hover:text-fg">Mind <ArrowRight size={12} /></Link>}
        </div>
        {exams.length === 0 ? (
          <EmptyState title="Még nincs dolgozatod" text="Hozd létre az elsőt kézzel, vagy importálj kérdéseket Excelből vagy Wordből." action={<Link href="/exams/new" className={btnPrimary}>Első dolgozat létrehozása</Link>} />
        ) : (
          <ul className={`${card} divide-y divide-line overflow-hidden`}>
            {exams.slice(0, 6).map((e) => (
              <li key={e.id}>
                <Link href={`/exams/${e.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-raised/50">
                  <div className="min-w-0"><div className="truncate font-medium">{e.title}</div><div className="text-xs text-subtle">{e.subject ?? "–"} · {formatDateTime(e.updated_at)}</div></div>
                  <StatusBadge status={e.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Áttekintés" subtitle="Dolgozataid és a legutóbbi tevékenység." actions={<>
        <Link href="/imports" className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong px-3.5 text-sm font-medium text-soft transition-colors hover:bg-raised hover:text-fg"><Upload size={15} />Importálás</Link>
        <Link href="/exams/new" className={btnPrimary}><FilePlus2 size={15} />Új dolgozat</Link>
      </>} />
      <Suspense fallback={<div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-surface" />)}</div>}><Summary /></Suspense>
    </>
  );
}
