"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Field, btnGhost, btnPrimary, iconBtn, inputCls } from "@/components/ui";
import { QUESTION_TYPES, QUESTION_TYPE_LABELS, emptyQuestion, questionInputSchema, type QuestionInput } from "@/lib/exam/question-model";
import type { QuestionType } from "@/lib/exam/types";
import { saveQuestion } from "./actions";

const swap = <T,>(a: T[], i: number, j: number) => { const c = [...a]; [c[i], c[j]] = [c[j], c[i]]; return c; };

export type SaveFn = (q: QuestionInput) => Promise<{ error?: string; issues?: { path: string; message: string }[] }>;

/** `onSave` nélkül az adatbázisba ment; az import-előnézet saját mentő függvényt ad (helyi állapot). */
export function QuestionEditor({ examId, questionId, initial, lockType, onDone, onSave }: { examId: string; questionId: string | null; initial: QuestionInput; lockType: boolean; onDone: () => void; onSave?: SaveFn }) {
  const [q, setQ] = useState<QuestionInput>(initial);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const set = (patch: Partial<QuestionInput>) => setQ((p) => ({ ...p, ...patch }));
  const setScoring = (patch: Partial<QuestionInput["scoring"]>) => setQ((p) => ({ ...p, scoring: { ...p.scoring, ...patch } }));
  const changeType = (type: QuestionType) => setQ({ ...emptyQuestion(type), body: q.body, points: q.points, difficulty: q.difficulty, explanation: q.explanation, note: q.note });

  function submit() {
    const payload: QuestionInput = { ...q, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) };
    const check = questionInputSchema.safeParse(payload);
    if (!check.success) { setErrors(check.error.issues.map((i) => i.message)); return; }
    setErrors([]);
    start(async () => {
      const r = await (onSave ? onSave(check.data) : saveQuestion(examId, questionId, check.data));
      if (r.error) setErrors(r.issues?.map((i) => i.message) ?? [r.error]);
      else onDone();
    });
  }

  const optionList = (kind: "single" | "multiple") => (
    <div className="space-y-2">
      {q.options.map((o, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type={kind === "single" ? "radio" : "checkbox"} name="correct" aria-label={`A(z) ${i + 1}. válasz helyes`} className="accent-accent"
            checked={q.correct.includes(i)} onChange={(e) => set({ correct: kind === "single" ? [i] : e.target.checked ? [...q.correct, i] : q.correct.filter((c) => c !== i) })} />
          <span className="w-4 text-center text-xs font-medium text-subtle">{String.fromCharCode(65 + i)}</span>
          <input value={o} onChange={(e) => set({ options: q.options.map((x, k) => (k === i ? e.target.value : x)) })} placeholder={`Válasz ${String.fromCharCode(65 + i)}`} maxLength={500} className={inputCls} />
          <button type="button" aria-label="Válasz törlése" disabled={q.options.length <= 2} className={iconBtn}
            onClick={() => set({ options: q.options.filter((_, k) => k !== i), correct: q.correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c)) })}><X size={16} /></button>
        </div>
      ))}
      {q.options.length < 10 && <button type="button" className={`${btnGhost} !h-8 !px-2.5 !text-xs`} onClick={() => set({ options: [...q.options, ""] })}><Plus size={14} />Válasz</button>}
    </div>
  );

  return (
    <div className="space-y-5 rounded-lg border border-accent/40 bg-surface p-5">
      <div className="grid gap-4 md:grid-cols-[1fr_8rem_8rem]">
        <Field label="Kérdéstípus">
          <select value={q.type} disabled={lockType} onChange={(e) => changeType(e.target.value as QuestionType)} className={inputCls}>
            {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABELS[t]}</option>)}
          </select>
        </Field>
        <Field label="Pont"><input type="number" min={0} max={1000} step="0.5" value={q.points} onChange={(e) => set({ points: Number(e.target.value) })} className={inputCls} /></Field>
        <Field label="Nehézség">
          <select value={q.difficulty ?? ""} onChange={(e) => set({ difficulty: e.target.value ? Number(e.target.value) : null })} className={inputCls}>
            <option value="">–</option>{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
      </div>

      <Field label={q.type === "code" ? "Feladat leírása" : "Kérdés szövege"}>
        <textarea value={q.body} onChange={(e) => set({ body: e.target.value })} rows={3} maxLength={5000} className={`${inputCls} ${q.type === "code" ? "font-mono" : ""}`} />
      </Field>

      {(q.type === "single" || q.type === "multiple") && (
        <div><p className="mb-2 text-sm text-soft">Válaszlehetőségek (jelöld meg a helyeset)</p>{optionList(q.type)}</div>
      )}
      {q.type === "multiple" && (
        <div className="flex flex-wrap gap-4 text-sm text-soft">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={q.scoring.partial} onChange={(e) => setScoring({ partial: e.target.checked })} />Részpontozás</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-accent" checked={q.scoring.penalty} disabled={!q.scoring.partial} onChange={(e) => setScoring({ penalty: e.target.checked })} />Helytelen jelölés levonása</label>
        </div>
      )}
      {q.type === "truefalse" && (
        <div className="flex gap-6 text-sm text-soft">
          {[true, false].map((v) => <label key={String(v)} className="flex items-center gap-2"><input type="radio" name="tf" className="accent-accent" checked={q.boolValue === v} onChange={() => set({ boolValue: v })} />{v ? "Igaz" : "Hamis"}</label>)}
        </div>
      )}
      {q.type === "short" && (
        <div className="space-y-2">
          <Field label="Elfogadott válaszok (soronként egy)"><textarea value={q.accepted.join("\n")} rows={3} onChange={(e) => set({ accepted: e.target.value.split("\n") })} className={inputCls} /></Field>
          <label className="flex items-center gap-2 text-sm text-soft"><input type="checkbox" className="accent-accent" checked={q.scoring.caseSensitive} onChange={(e) => setScoring({ caseSensitive: e.target.checked })} />Kis- és nagybetű számít</label>
        </div>
      )}
      {q.type === "numeric" && q.numeric && (
        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Helyes érték"><input type="number" step="any" value={q.numeric.value} onChange={(e) => set({ numeric: { ...q.numeric!, value: Number(e.target.value) } })} className={inputCls} /></Field>
          <Field label="Tolerancia (±)"><input type="number" min={0} step="any" value={q.numeric.tolerance} onChange={(e) => set({ numeric: { ...q.numeric!, tolerance: Number(e.target.value) } })} className={inputCls} /></Field>
          <Field label="Mértékegység"><input value={q.numeric.unit ?? ""} maxLength={20} onChange={(e) => set({ numeric: { ...q.numeric!, unit: e.target.value || null } })} className={inputCls} /></Field>
          <label className="flex items-end gap-2 pb-2 text-sm text-soft"><input type="checkbox" className="accent-accent" checked={q.numeric.checkUnit} disabled={!q.numeric.unit} onChange={(e) => set({ numeric: { ...q.numeric!, checkUnit: e.target.checked } })} />Mértékegység ellenőrzése</label>
        </div>
      )}
      {q.type === "matching" && (
        <div className="space-y-2">
          <p className="text-sm text-soft">Párok (a diák a jobb oldalt keverve látja)</p>
          {q.pairs.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input value={p.left} placeholder="Bal" maxLength={300} onChange={(e) => set({ pairs: q.pairs.map((x, k) => (k === i ? { ...x, left: e.target.value } : x)) })} className={inputCls} />
              <span className="text-subtle">↔</span>
              <input value={p.right} placeholder="Jobb" maxLength={300} onChange={(e) => set({ pairs: q.pairs.map((x, k) => (k === i ? { ...x, right: e.target.value } : x)) })} className={inputCls} />
              <button type="button" aria-label="Pár törlése" disabled={q.pairs.length <= 2} className={iconBtn} onClick={() => set({ pairs: q.pairs.filter((_, k) => k !== i) })}><X size={16} /></button>
            </div>
          ))}
          <div className="flex items-center gap-4">
            {q.pairs.length < 10 && <button type="button" className={`${btnGhost} !h-8 !px-2.5 !text-xs`} onClick={() => set({ pairs: [...q.pairs, { left: "", right: "" }] })}><Plus size={14} />Pár</button>}
            <label className="flex items-center gap-2 text-sm text-soft"><input type="checkbox" className="accent-accent" checked={q.scoring.partial} onChange={(e) => setScoring({ partial: e.target.checked })} />Részpontozás</label>
          </div>
        </div>
      )}
      {q.type === "ordering" && (
        <div className="space-y-2">
          <p className="text-sm text-soft">Elemek a HELYES sorrendben (a diák keverve látja)</p>
          {q.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-right text-xs text-subtle">{i + 1}.</span>
              <input value={o} maxLength={500} onChange={(e) => set({ options: q.options.map((x, k) => (k === i ? e.target.value : x)) })} className={inputCls} />
              <button type="button" aria-label="Fel" disabled={i === 0} className={iconBtn} onClick={() => set({ options: swap(q.options, i, i - 1) })}><ArrowUp size={15} /></button>
              <button type="button" aria-label="Le" disabled={i === q.options.length - 1} className={iconBtn} onClick={() => set({ options: swap(q.options, i, i + 1) })}><ArrowDown size={15} /></button>
              <button type="button" aria-label="Elem törlése" disabled={q.options.length <= 2} className={iconBtn} onClick={() => set({ options: q.options.filter((_, k) => k !== i) })}><X size={16} /></button>
            </div>
          ))}
          <div className="flex items-center gap-4">
            {q.options.length < 10 && <button type="button" className={`${btnGhost} !h-8 !px-2.5 !text-xs`} onClick={() => set({ options: [...q.options, ""] })}><Plus size={14} />Elem</button>}
            <label className="flex items-center gap-2 text-sm text-soft"><input type="checkbox" className="accent-accent" checked={q.scoring.partial} onChange={(e) => setScoring({ partial: e.target.checked })} />Részpontozás</label>
          </div>
        </div>
      )}
      {(q.type === "essay" || q.type === "code") && <p className="text-xs text-subtle">Ezt a kérdést te javítod kézzel; a kód nem fut le a szerveren.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Címkék (vesszővel elválasztva)"><input value={tags} onChange={(e) => setTags(e.target.value)} className={inputCls} /></Field>
        <Field label="Magyarázat (opcionális)"><input value={q.explanation ?? ""} maxLength={5000} onChange={(e) => set({ explanation: e.target.value || null })} className={inputCls} /></Field>
      </div>
      <Field label="Megjegyzés magadnak (a diák nem látja)"><input value={q.note ?? ""} maxLength={2000} onChange={(e) => set({ note: e.target.value || null })} className={inputCls} /></Field>

      {errors.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-bad">{[...new Set(errors)].map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="flex gap-3"><button type="button" disabled={pending} onClick={submit} className={btnPrimary}>{pending ? "Mentés…" : "Kérdés mentése"}</button><button type="button" onClick={onDone} className={btnGhost}>Mégse</button></div>
    </div>
  );
}
