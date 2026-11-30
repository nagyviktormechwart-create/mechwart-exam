"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { BarChart3, Copy, MoreHorizontal, PenLine, Radio, Settings2, Trash2, Upload } from "lucide-react";
import { btnGhost, btnPrimary, iconBtn } from "@/components/ui";
import type { ExamStatus } from "@/lib/validation/exam";
import { deleteExam, duplicateExam, setExamStatus } from "../actions";

const NEXT: Partial<Record<ExamStatus, { to: ExamStatus; label: string; primary?: boolean }[]>> = {
  draft: [{ to: "published", label: "Közzététel", primary: true }],
  published: [{ to: "active", label: "Dolgozat indítása", primary: true }, { to: "draft", label: "Vissza piszkozatba" }],
  active: [{ to: "closed", label: "Dolgozat lezárása" }],
  closed: [{ to: "active", label: "Újraindítás" }, { to: "archived", label: "Archiválás" }],
  archived: [{ to: "draft", label: "Visszaállítás" }],
};
const item = "flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-sm text-soft transition-colors hover:bg-surface hover:text-fg";

export function ExamActions({ id, status }: { id: string; status: ExamStatus }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string } | void>) => start(async () => { const r = await fn(); setError((r && r.error) || null); });
  const close = (e: React.MouseEvent) => e.currentTarget.closest("details")?.removeAttribute("open");
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex items-center gap-2">
        {status === "active" && <Link href={`/exams/${id}/live`} className={btnPrimary}><Radio size={15} />Élő monitor</Link>}
        {(status === "active" || status === "closed" || status === "archived") && <Link href={`/exams/${id}/results`} className={status === "closed" ? btnPrimary : btnGhost}><BarChart3 size={15} />Eredmények</Link>}
        {(NEXT[status] ?? []).map((n) => <button key={n.to} disabled={pending} className={n.primary ? btnPrimary : btnGhost} onClick={() => run(() => setExamStatus(id, n.to))}>{n.label}</button>)}
        <details className="relative">
          <summary className={`${iconBtn} cursor-pointer border border-line-strong`} aria-label="További műveletek"><MoreHorizontal size={16} /></summary>
          <div className="absolute right-0 z-20 mt-1.5 w-52 rounded-lg border border-line-strong bg-raised p-1 shadow-xl shadow-black/40">
            {(status === "active" || status === "closed" || status === "archived") && <Link href={`/exams/${id}/grading`} className={item}><PenLine size={15} />Javítás</Link>}
            {status !== "active" && status !== "closed" && <Link href={`/imports?exam=${id}`} className={item}><Upload size={15} />Importálás fájlból</Link>}
            {status !== "active" && <Link href={`/exams/${id}/edit`} className={item}><Settings2 size={15} />Beállítások</Link>}
            <button disabled={pending} className={item} onClick={(e) => { close(e); run(() => duplicateExam(id)); }}><Copy size={15} />Duplikálás</button>
            {status !== "active" && (
              <button disabled={pending} className={`${item} !text-bad hover:!bg-bad/10`} onClick={(e) => { close(e); if (confirm("Biztosan törlöd a dolgozatot és minden hozzá tartozó adatot? Ez nem vonható vissza.")) run(() => deleteExam(id)); }}><Trash2 size={15} />Törlés</button>
            )}
          </div>
        </details>
      </div>
      {error && <p role="alert" className="max-w-sm text-right text-sm text-bad">{error}</p>}
    </div>
  );
}
