import Link from "next/link";
import { Suspense } from "react";
import { FilePlus2 } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { formatDateTime } from "@/lib/time";
import { EmptyState, PageHeader, StatusBadge, btnPrimary, card } from "@/components/ui";
import type { ExamStatus } from "@/lib/validation/exam";

export const metadata = { title: "Dolgozatok – Exam Studio" };

async function List() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("exams").select("id,title,subject,status,join_code,updated_at,questions(count)").order("updated_at", { ascending: false });
  if (error) return <p role="alert" className="text-sm text-bad">A dolgozatok betöltése nem sikerült. Frissítsd az oldalt.</p>;
  const rows = (data ?? []) as unknown as { id: string; title: string; subject: string | null; status: ExamStatus; join_code: string | null; updated_at: string; questions: { count: number }[] }[];
  if (rows.length === 0) return <EmptyState title="Még nincs dolgozatod" text="Hozd létre az elsőt, és vigyél fel kérdéseket kézzel vagy fájlból." action={<Link href="/exams/new" className={btnPrimary}>Első dolgozat létrehozása</Link>} />;
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-subtle">
            <th className="px-5 py-3 font-medium">Dolgozat</th><th className="px-4 py-3 font-medium">Kérdés</th><th className="px-4 py-3 font-medium">Kód</th><th className="px-4 py-3 font-medium">Állapot</th><th className="px-5 py-3 text-right font-medium">Módosítva</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((e) => (
            <tr key={e.id} className="transition-colors hover:bg-raised/50">
              <td className="px-5 py-3.5"><Link href={`/exams/${e.id}`} className="block font-medium hover:text-accent-hover">{e.title}</Link><span className="text-xs text-subtle">{e.subject ?? "–"}</span></td>
              <td className="px-4 py-3.5 tabular-nums text-muted">{e.questions[0]?.count ?? 0}</td>
              <td className="px-4 py-3.5 font-mono text-sm tracking-wider text-soft">{e.join_code ?? <span className="text-subtle">–</span>}</td>
              <td className="px-4 py-3.5"><StatusBadge status={e.status} /></td>
              <td className="px-5 py-3.5 text-right text-xs text-subtle">{formatDateTime(e.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ExamsPage() {
  return (
    <>
      <PageHeader title="Dolgozatok" subtitle="Minden dolgozatod egy helyen." actions={<Link href="/exams/new" className={btnPrimary}><FilePlus2 size={15} />Új dolgozat</Link>} />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}><List /></Suspense>
    </>
  );
}
