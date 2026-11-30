"use client";
import { useActionState, useState, useTransition } from "react";
import { btnGhost, btnPrimary, inputCls, Field } from "@/components/ui";
import { QUESTION_TYPE_LABELS, questionInputSchema, type QuestionInput } from "@/lib/exam/question-model";
import { QuestionEditor } from "../exams/[id]/question-editor";
import { commitImport, importPreview, type PreviewItem } from "./actions";

export interface ExamOption { id: string; title: string }

export function ImportWizard({ exams, initialExamId }: { exams: ExamOption[]; initialExamId: string }) {
  const [state, action, parsing] = useActionState(importPreview, undefined);
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [committing, start] = useTransition();

  // új előnézeti eredménynél a helyi (szerkesztett) állapot újraindul – renderelés közbeni állapot-igazítás
  const [seen, setSeen] = useState(state);
  if (state !== seen) { setSeen(state); setItems(state?.items ?? []); setEditing(null); setError(null); }

  const valid = (i: PreviewItem) => questionInputSchema.safeParse(i.input).success;
  const invalidCount = items.filter((i) => !valid(i)).length;
  const examId = state?.examId ?? initialExamId;
  const update = (key: string, input: QuestionInput) => setItems((l) => l.map((i) => (i.key === key ? { ...i, input, warnings: [] } : i)));

  function commit() {
    start(async () => {
      const r = await commitImport(examId, items.map((i) => i.input));
      if (r?.error) setError(r.error);
    });
  }

  return (
    <div className="space-y-8">
      <form action={action} className="space-y-4 rounded-lg border border-line p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_1fr_8rem]">
          <Field label="Melyik dolgozatba?">
            <select name="examId" required defaultValue={initialExamId} className={inputCls}>
              <option value="" disabled>Válassz…</option>
              {exams.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select>
          </Field>
          <Field label="Fájl (.xlsx, .csv, .docx – max 3,5 MB)"><input name="file" type="file" required accept=".xlsx,.csv,.docx" className={inputCls} /></Field>
          <Field label="Alap pontszám" hint="Ha a Wordben nincs megadva."><input name="defaultPoints" type="number" min={0} step="0.5" defaultValue={1} className={inputCls} /></Field>
        </div>
        <div className="flex items-center gap-4">
          <button disabled={parsing} className={btnPrimary}>{parsing ? "Feldolgozás…" : "Feldolgozás és előnézet"}</button>
          <a href="/imports/template" className="text-sm text-accent hover:underline">Excel-sablon letöltése</a>
        </div>
        {state?.error && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      </form>

      {state?.items && (
        <section className="space-y-4">
          <header>
            <h2 className="text-base font-medium">Előnézet – {state.fileName}</h2>
            <p className="mt-1 text-sm text-muted">{items.length} kérdés felismerve{invalidCount ? `, ebből ${invalidCount} javítandó` : ""}. Ellenőrizd, szükség esetén javítsd, és csak utána importálj.</p>
          </header>

          {state.docWarnings?.map((w) => <p key={w} className="rounded-md border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">{w}</p>)}
          {state.rowErrors && state.rowErrors.length > 0 && (
            <div className="rounded-md border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">
              <p className="mb-1 font-medium">Figyelmeztetések a fájlban:</p>
              <ul className="list-disc pl-5">{state.rowErrors.map((e, i) => <li key={i}>{e.row}. sor: {e.message}</li>)}</ul>
              <p className="mt-1 text-xs text-warn">A hibás sorok nem kerültek az előnézetbe; javítsd a fájlban és töltsd fel újra, vagy vidd fel kézzel.</p>
            </div>
          )}

          {items.map((it, idx) => editing === it.key ? (
            <QuestionEditor key={it.key} examId={examId} questionId={null} initial={it.input} lockType={false} onDone={() => setEditing(null)}
              onSave={async (q) => { update(it.key, q); return {}; }} />
          ) : (
            <div key={it.key} className={`rounded-lg border p-4 ${valid(it) ? "border-line" : "border-bad/30"}`}>
              <div className="flex items-start gap-3">
                <span className="w-6 pt-0.5 text-right text-xs text-subtle">{idx + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-sm">{it.input.body}</p>
                  <ul className="mt-2 space-y-0.5 text-sm">
                    {it.input.options.map((o, i) => (
                      <li key={i} className={it.input.type === "ordering" || !it.input.correct.includes(i) ? "text-muted" : "text-ok"}>
                        {it.input.type === "ordering" ? `${i + 1}.` : `${String.fromCharCode(65 + i)})`} {o}{it.input.correct.includes(i) && it.input.type !== "ordering" ? "  ✓" : ""}
                      </li>
                    ))}
                    {it.input.type === "truefalse" && <li className="text-ok">Helyes: {it.input.boolValue ? "igaz" : "hamis"}</li>}
                    {it.input.type === "short" && <li className="text-ok">Elfogadott: {it.input.accepted.join(" | ")}</li>}
                    {it.input.type === "numeric" && it.input.numeric && <li className="text-ok">Helyes: {it.input.numeric.value}{it.input.numeric.unit ? ` ${it.input.numeric.unit}` : ""} (±{it.input.numeric.tolerance})</li>}
                  </ul>
                  <p className="mt-2 text-xs text-subtle">{QUESTION_TYPE_LABELS[it.input.type]} · {it.input.points} pont</p>
                  {!valid(it) && <p className="mt-1 text-xs text-bad">Hiányos vagy hibás – szerkeszd, vagy hagyd ki.</p>}
                  {it.warnings.map((w) => <p key={w} className="mt-1 text-xs text-warn">⚠ {w}</p>)}
                </div>
                <div className="flex shrink-0 gap-1 text-xs">
                  <button className={btnGhost} onClick={() => setEditing(it.key)}>Szerkesztés</button>
                  <button className={btnGhost} onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}>Kihagyás</button>
                </div>
              </div>
            </div>
          ))}

          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <div className="flex items-center gap-3">
            <button className={btnPrimary} disabled={committing || items.length === 0 || invalidCount > 0 || editing !== null} onClick={commit}>
              {committing ? "Importálás…" : `${items.length} kérdés importálása`}
            </button>
            {invalidCount > 0 && <span className="text-xs text-subtle">Előbb javítsd vagy hagyd ki a hibás kérdéseket.</span>}
          </div>
        </section>
      )}
    </div>
  );
}
