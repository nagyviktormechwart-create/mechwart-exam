import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, PenLine } from "lucide-react";
import { requireUser } from "@/lib/db/auth";
import { loadResults } from "@/lib/teacher/grading";
import { percentOf } from "@/lib/exam/results";
import { gradeFor } from "@/lib/validation/exam";
import { EmptyState, PageHeader, btnPrimary, card } from "@/components/ui";

export const metadata = { title: "Eredmények – Exam Studio" };

const hu = (n: number) => String(n).replace(".", ",");
const dur = (a: string | null, b: string | null) => (a && b ? `${Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000))} perc` : "–");
const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("hu-HU", { timeZone: "Europe/Budapest", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "–");
const STATUS = { submitted: "Beadta", expired: "Lejárt az idő", closed_manually: "Lezárva" } as Record<string, string>;
const GRADE_COLOR: Record<number, string> = { 1: "text-bad bg-bad/10", 2: "text-warn bg-warn/10", 3: "text-soft bg-raised", 4: "text-accent-hover bg-accent/10", 5: "text-ok bg-ok/10" };

async function Results({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const d = await loadResults(supabase, id);
  if (!d) notFound();
  const rows = d.rows.map((r) => { const total = r.autoPoints + r.manualPoints; const pct = percentOf(total, d.maxPoints); return { ...r, total: Math.round(total * 100) / 100, pct, grade: gradeFor(pct, d.exam.thresholds) }; });
  const pendingTotal = rows.reduce((s, r) => s + r.pendingManual, 0);
  const complete = rows.filter((r) => r.complete);
  const avg = complete.length ? Math.round((complete.reduce((s, r) => s + r.pct, 0) / complete.length) * 10) / 10 : null;
  return (
    <>
      <PageHeader back={<Link href={`/exams/${id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Vissza a dolgozathoz</Link>}
        title="Eredmények" subtitle={d.exam.title}
        actions={pendingTotal > 0 ? <Link href={`/exams/${id}/grading`} className={btnPrimary}><PenLine size={15} />Javítás ({pendingTotal} válasz vár)</Link> : undefined} />
      {rows.length === 0 ? <EmptyState title="Még nincs beadott dolgozat" text={d.inProgress ? `${d.inProgress} diák még dolgozik.` : "Az eredmények a dolgozatok beadása után jelennek meg."} /> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[["Beadott dolgozat", String(rows.length)], ["Még dolgozik", String(d.inProgress)], ["Javításra vár", String(rows.filter((r) => !r.complete).length)], ["Átlag (kész dolgozatok)", avg === null ? "–" : `${hu(avg)}%`]].map(([l, v]) => (
              <div key={l} className={`${card} p-5`}><div className="text-xs font-medium uppercase tracking-wide text-subtle">{l}</div><div className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{v}</div></div>
            ))}
          </div>
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-subtle">
                <th className="px-5 py-3 font-medium">Diák</th><th className="px-3 py-3 text-right font-medium">Automatikus</th><th className="px-3 py-3 text-right font-medium">Kézi</th><th className="px-3 py-3 text-right font-medium">Összesen</th>
                <th className="px-3 py-3 text-right font-medium">%</th><th className="px-3 py-3 font-medium">Jegy</th><th className="px-3 py-3 font-medium">Javítás</th><th className="px-3 py-3 font-medium">Idő</th><th className="px-5 py-3 font-medium">Beadva</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-raised/40">
                    <td className="px-5 py-3"><div className="font-medium">{r.name}</div><div className="text-xs text-subtle">{STATUS[r.status] ?? r.status}</div></td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{hu(r.autoPoints)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{hu(r.manualPoints)}</td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">{hu(r.total)} <span className="font-normal text-subtle">/ {hu(d.maxPoints)}</span></td>
                    <td className="px-3 py-3 text-right tabular-nums">{hu(r.pct)}%</td>
                    <td className="px-3 py-3">{r.complete ? <span className={`inline-block min-w-7 rounded-md px-2 py-0.5 text-center text-xs font-semibold ${GRADE_COLOR[r.grade] ?? "bg-raised"}`}>{r.grade}</span> : <span className="text-xs text-subtle" title="A jegy a javítás befejezése után végleges">({r.grade})</span>}</td>
                    <td className="px-3 py-3 text-xs">{r.complete ? <span className="text-ok">Kész</span> : <span className="text-warn">{r.pendingManual} hátra</span>}</td>
                    <td className="px-3 py-3 text-xs text-muted">{dur(r.startedAt, r.submittedAt)}</td>
                    <td className="px-5 py-3 text-xs text-muted">{when(r.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

export default function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}><Results params={params} /></Suspense>;
}
