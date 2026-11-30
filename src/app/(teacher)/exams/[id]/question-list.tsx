"use client";
import { useState, useTransition } from "react";
import { Check, ChevronDown, ChevronUp, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { EmptyState, btnGhost, btnPrimary, iconBtn } from "@/components/ui";
import { QUESTION_TYPE_LABELS, emptyQuestion, type QuestionInput } from "@/lib/exam/question-model";
import { QuestionEditor } from "./question-editor";
import { deleteQuestion, duplicateQuestion, moveQuestion } from "./actions";

export interface QuestionItem { id: string; input: QuestionInput }

function Answers({ q }: { q: QuestionInput }) {
  const row = "flex items-start gap-2 text-sm";
  if (q.type === "single" || q.type === "multiple")
    return <ul className="mt-3 space-y-1">{q.options.map((o, i) => {
      const ok = q.correct.includes(i);
      return <li key={i} className={`${row} ${ok ? "text-ok" : "text-muted"}`}><span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded text-[11px] font-medium ${ok ? "bg-ok/15" : "bg-raised"}`}>{String.fromCharCode(65 + i)}</span><span className="flex-1">{o}</span>{ok && <Check size={14} className="mt-1 shrink-0" />}</li>;
    })}</ul>;
  if (q.type === "truefalse") return <p className="mt-3 text-sm text-ok">Helyes: {q.boolValue ? "igaz" : "hamis"}</p>;
  if (q.type === "short") return <p className="mt-3 text-sm text-ok">Elfogadott: {q.accepted.join(" | ")}</p>;
  if (q.type === "numeric" && q.numeric) return <p className="mt-3 text-sm text-ok">Helyes: {q.numeric.value}{q.numeric.unit ? ` ${q.numeric.unit}` : ""} (±{q.numeric.tolerance})</p>;
  if (q.type === "matching") return <ul className="mt-3 space-y-1 text-sm text-muted">{q.pairs.map((p, i) => <li key={i}>{p.left} <span className="text-subtle">↔</span> {p.right}</li>)}</ul>;
  if (q.type === "ordering") return <ol className="mt-3 space-y-1 text-sm text-muted">{q.options.map((o, i) => <li key={i}><span className="mr-2 text-subtle">{i + 1}.</span>{o}</li>)}</ol>;
  return null;
}

export function QuestionList({ examId, items, locked }: { examId: string; items: QuestionItem[]; locked: boolean }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { const r = await fn(); setError(r.error ?? null); });

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
      {items.length === 0 && editing !== "new" && <EmptyState title="Még nincs kérdés" text="Vigyél fel kérdést kézzel, vagy importálj Excelből, CSV-ből vagy Wordből." />}
      {items.map((it, idx) => editing === it.id ? (
        <QuestionEditor key={it.id} examId={examId} questionId={it.id} initial={it.input} lockType onDone={() => setEditing(null)} />
      ) : (
        <article key={it.id} className="rounded-lg border border-line bg-surface p-5 transition-colors hover:border-line-strong">
          <div className="flex items-start gap-4">
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-raised text-xs font-semibold text-soft">{idx + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap break-words font-medium leading-snug">{it.input.body}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded bg-raised px-2 py-0.5 text-muted">{QUESTION_TYPE_LABELS[it.input.type]}</span>
                <span className="rounded bg-raised px-2 py-0.5 text-muted">{it.input.points} pont</span>
                {it.input.difficulty && <span className="rounded bg-raised px-2 py-0.5 text-muted">nehézség {it.input.difficulty}</span>}
                {it.input.tags.map((t) => <span key={t} className="rounded bg-accent/10 px-2 py-0.5 text-accent-hover">{t}</span>)}
              </div>
              <Answers q={it.input} />
            </div>
            {!locked && (
              <div className="flex shrink-0 items-center gap-0.5">
                <button aria-label="Feljebb" title="Feljebb" disabled={pending || idx === 0} className={iconBtn} onClick={() => run(() => moveQuestion(examId, it.id, "up"))}><ChevronUp size={16} /></button>
                <button aria-label="Lejjebb" title="Lejjebb" disabled={pending || idx === items.length - 1} className={iconBtn} onClick={() => run(() => moveQuestion(examId, it.id, "down"))}><ChevronDown size={16} /></button>
                <button aria-label="Szerkesztés" title="Szerkesztés" disabled={pending} className={iconBtn} onClick={() => setEditing(it.id)}><Pencil size={15} /></button>
                <button aria-label="Másolás" title="Másolás" disabled={pending} className={iconBtn} onClick={() => run(() => duplicateQuestion(examId, it.id))}><Copy size={15} /></button>
                <button aria-label="Törlés" title="Törlés" disabled={pending} className={`${iconBtn} hover:!text-bad`} onClick={() => { if (confirm("Biztosan törlöd ezt a kérdést?")) run(() => deleteQuestion(examId, it.id)); }}><Trash2 size={15} /></button>
              </div>
            )}
          </div>
        </article>
      ))}
      {editing === "new" && <QuestionEditor examId={examId} questionId={null} initial={emptyQuestion("single")} lockType={false} onDone={() => setEditing(null)} />}
      {!locked && editing !== "new" && <button className={items.length ? btnGhost : btnPrimary} onClick={() => setEditing("new")}><Plus size={15} />Új kérdés</button>}
      {locked && <p className="text-xs text-subtle">Aktív vagy lezárt dolgozat kérdései nem módosíthatók. A szerkesztéshez duplikáld a dolgozatot.</p>}
    </div>
  );
}
