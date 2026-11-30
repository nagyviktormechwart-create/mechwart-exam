"use client";
import { useMemo, useState, useTransition } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { btnGhost, btnPrimary, card, inputCls } from "@/components/ui";
import { parsePoints } from "@/lib/exam/results";
import type { GradeItem, GradingData } from "@/lib/teacher/grading";
import { saveGrade } from "./actions";

export function GradingBoard({ examId, initial }: { examId: string; initial: GradingData }) {
  const [items, setItems] = useState<GradeItem[]>(initial.items);
  const [filterQ, setFilterQ] = useState<string>("all");
  const [onlyPending, setOnlyPending] = useState(false);
  const [curKey, setCurKey] = useState<string>(initial.items[0].key);
  const [drafts, setDrafts] = useState<Record<string, { points: string; comment: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const visible = useMemo(() => items.filter((i) => (filterQ === "all" || i.questionId === filterQ) && (!onlyPending || i.points === null)), [items, filterQ, onlyPending]);
  const cur = items.find((i) => i.key === curKey) ?? null;
  const idx = visible.findIndex((i) => i.key === curKey);
  const graded = items.filter((i) => i.points !== null).length;
  const draft = cur ? (drafts[cur.key] ?? { points: cur.points === null ? "" : String(cur.points).replace(".", ","), comment: cur.comment }) : { points: "", comment: "" };
  const setDraft = (patch: Partial<typeof draft>) => cur && setDrafts((d) => ({ ...d, [cur.key]: { ...draft, ...patch } }));
  const go = (k: string) => { setCurKey(k); setError(null); };

  function save(advance: boolean) {
    if (!cur) return;
    const p = parsePoints(draft.points, cur.max);
    if (p === null) { setError(`Adj meg 0 és ${cur.max} közötti pontszámot.`); return; }
    setError(null);
    start(async () => {
      const r = await saveGrade(examId, cur.attemptId, cur.questionId, p, draft.comment || null);
      if (r.error) { setError(r.error); return; }
      setItems((l) => l.map((i) => (i.key === cur.key ? { ...i, points: p, comment: draft.comment } : i)));
      setDrafts((d) => { const n = { ...d }; delete n[cur.key]; return n; });
      if (advance) {
        const after = visible.slice(idx + 1).find((i) => i.points === null) ?? visible.slice(0, idx).find((i) => i.points === null);
        if (after) setCurKey(after.key);
        else if (visible[idx + 1]) setCurKey(visible[idx + 1].key);
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-48 flex-1">
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span>{graded} / {items.length} válasz javítva</span><span>{Math.round((graded / items.length) * 100)}%</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent transition-all" style={{ width: `${(graded / items.length) * 100}%` }} /></div>
        </div>
        <select aria-label="Kérdés szűrése" value={filterQ} onChange={(e) => setFilterQ(e.target.value)} className={`${inputCls} !w-auto`}>
          <option value="all">Minden kérdés</option>
          {initial.manualQuestions.map((q) => <option key={q.id} value={q.id}>{q.no}. kérdés ({q.max} pont)</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-soft"><input type="checkbox" className="accent-accent" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />Csak a javítatlanok</label>
      </div>

      <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
        <ul className={`${card} max-h-[70vh] divide-y divide-line overflow-y-auto`} aria-label="Javítandó válaszok">
          {visible.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Nincs a szűrésnek megfelelő válasz.</li>}
          {visible.map((i) => (
            <li key={i.key}>
              <button onClick={() => go(i.key)} aria-current={i.key === curKey} className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm transition-colors hover:bg-raised/60 ${i.key === curKey ? "bg-raised" : ""}`}>
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.studentName}</span><span className="text-xs text-subtle">{i.questionNo}. kérdés</span></span>
                {i.points !== null ? <span className="flex items-center gap-1 text-xs text-ok"><Check size={13} />{i.points}</span> : <span className="size-2 rounded-full bg-warn" aria-label="javítatlan" />}
              </button>
            </li>
          ))}
        </ul>

        {cur && (
          <section className={`${card} p-6`} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); save(true); } }}>
            <div className="mb-1 text-xs uppercase tracking-wide text-subtle">{cur.questionNo}. kérdés · {cur.max} pont</div>
            <h2 className="whitespace-pre-wrap break-words font-medium leading-snug">{cur.questionBody}</h2>
            <div className="mt-5 text-xs uppercase tracking-wide text-subtle">{cur.studentName} válasza</div>
            {cur.type === "code"
              ? <pre className="mt-2 max-h-[28rem] overflow-auto rounded-lg border border-line bg-[#0d0d10] p-4 font-mono text-[13px] leading-relaxed [tab-size:4]">{cur.answer}</pre>
              : <p className="mt-2 max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-canvas p-4 text-[15px] leading-relaxed">{cur.answer}</p>}

            <div className="mt-6 grid gap-4 md:grid-cols-[11rem_1fr]">
              <div>
                <label htmlFor="pts" className="block text-sm font-medium text-soft">Pont (max. {cur.max})</label>
                <input id="pts" value={draft.points} onChange={(e) => setDraft({ points: e.target.value })} inputMode="decimal" className={`${inputCls} mt-1.5 !h-11 text-lg font-semibold`} />
                <div className="mt-2 flex gap-1.5">
                  {[0, cur.max / 2, cur.max].map((v, k) => <button key={k} type="button" className={`${btnGhost} !h-7 !px-2.5 !text-xs`} onClick={() => setDraft({ points: String(v).replace(".", ",") })}>{String(v).replace(".", ",")}</button>)}
                </div>
              </div>
              <div>
                <label htmlFor="cmt" className="block text-sm font-medium text-soft">Megjegyzés a diáknak (opcionális)</label>
                <textarea id="cmt" value={draft.comment} onChange={(e) => setDraft({ comment: e.target.value })} rows={3} maxLength={2000} className={`${inputCls} mt-1.5`} />
              </div>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button className={btnGhost} disabled={idx <= 0} onClick={() => go(visible[idx - 1].key)}><ChevronLeft size={15} />Előző</button>
              <button className={btnGhost} disabled={idx < 0 || idx >= visible.length - 1} onClick={() => go(visible[idx + 1].key)}>Következő<ChevronRight size={15} /></button>
              <span className="flex-1" />
              <button className={btnGhost} disabled={pending} onClick={() => save(false)}>Mentés</button>
              <button className={btnPrimary} disabled={pending} onClick={() => save(true)}>{pending ? "Mentés…" : "Mentés és következő"}</button>
            </div>
            <p className="mt-2 text-right text-xs text-subtle">Ctrl + Enter: mentés és következő</p>
          </section>
        )}
      </div>
    </div>
  );
}
