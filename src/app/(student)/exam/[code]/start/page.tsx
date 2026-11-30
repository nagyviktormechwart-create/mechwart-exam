import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isFinished, loadSession } from "@/lib/student/server";
import { normalizeJoinCode } from "@/lib/exam/code";
import { Shell } from "../../../shell";
import { StartPanel } from "./start-panel";

export const metadata = { title: "Dolgozat indítása – Exam Studio" };

async function Step({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeJoinCode((await params).code);
  const s = await loadSession(code);
  if (!s) redirect(`/exam/${code}`);
  if (s.attempt.status === "working") redirect(`/exam/${code}/take`);
  if (isFinished(s.attempt.status)) redirect(`/exam/${code}/submitted`);
  const { count } = await createAdminClient().from("questions").select("id", { count: "exact", head: true }).eq("exam_id", s.exam.id);
  const e = s.exam;
  const facts = [
    `${count ?? 0} kérdés`, e.time_limit_minutes ? `${e.time_limit_minutes} perc` : "nincs időkorlát",
    e.allow_back ? "visszalépés engedélyezett" : "visszalépés nem lehetséges", e.require_fullscreen ? "teljes képernyő kötelező" : null,
  ].filter(Boolean) as string[];
  return (
    <Shell wide title={e.title} subtitle={`Üdv, ${s.attempt.student_name}!`}>
      <div className="space-y-5 rounded-xl border border-line bg-surface p-6">
        <ul className="flex flex-wrap gap-2 text-xs">{facts.map((f) => <li key={f} className="rounded-full border border-line-strong px-3 py-1 text-soft">{f}</li>)}</ul>
        {e.instructions && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-soft">{e.instructions}</p>}
        <p className="text-sm text-muted">A válaszaid automatikusan mentődnek. Ha megszakad a kapcsolat, a dolgozat nem vész el, és az idő a szerver szerint telik.</p>
        <StartPanel code={code} active={e.status === "active"} />
      </div>
    </Shell>
  );
}

export default function StartPage({ params }: { params: Promise<{ code: string }> }) {
  return <Suspense fallback={null}><Step params={params} /></Suspense>;
}
