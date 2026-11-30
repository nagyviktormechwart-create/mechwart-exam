"use client";
import { useRef } from "react";
import { ArrowDown, ArrowUp, Check } from "lucide-react";
import { inputCls } from "@/components/ui";
import type { StudentQuestion } from "@/lib/student/present";

export type Value = unknown;
interface P { q: StudentQuestion; value: Value; onChange: (v: Value) => void }

const choice = "flex cursor-pointer items-start gap-3 rounded-lg border border-line-strong bg-surface p-4 transition-colors hover:border-subtle has-checked:border-accent has-checked:bg-accent/10 has-focus-visible:outline-2 has-focus-visible:outline-accent";
const letter = (i: number) => String.fromCharCode(65 + i);

function Choice({ q, value, onChange, multiple }: P & { multiple: boolean }) {
  const sel = multiple ? (Array.isArray(value) ? (value as string[]) : []) : typeof value === "string" ? value : "";
  return (
    <div role={multiple ? "group" : "radiogroup"} className="space-y-2.5">
      {q.options.map((o, i) => (
        <label key={o.id} className={choice}>
          <input className="sr-only" type={multiple ? "checkbox" : "radio"} name={q.id} checked={multiple ? (sel as string[]).includes(o.id) : sel === o.id}
            onChange={(e) => onChange(multiple ? (e.target.checked ? [...(sel as string[]), o.id] : (sel as string[]).filter((x) => x !== o.id)) : o.id)} />
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-raised text-xs font-semibold text-muted">{letter(i)}</span>
          <span className="flex-1 whitespace-pre-wrap break-words pt-0.5 text-[15px]">{o.label}</span>
        </label>
      ))}
      {multiple && <p className="text-xs text-subtle">Több válasz is helyes lehet.</p>}
    </div>
  );
}

function TrueFalse({ q, value, onChange }: P) {
  return (
    <div role="radiogroup" className="grid max-w-md grid-cols-2 gap-3">
      {[true, false].map((v) => (
        <label key={String(v)} className={`${choice} items-center justify-center py-5 text-base font-medium`}>
          <input className="sr-only" type="radio" name={q.id} checked={value === v} onChange={() => onChange(v)} />{v ? "Igaz" : "Hamis"}
        </label>
      ))}
    </div>
  );
}

function Matching({ q, value, onChange }: P) {
  const cur = (value && typeof value === "object" ? value : {}) as Record<string, string>;
  const set = (l: string, r: string) => { const n = { ...cur }; if (r) n[l] = r; else delete n[l]; onChange(Object.keys(n).length ? n : null); };
  return (
    <div className="space-y-3">
      {q.options.map((l) => (
        <div key={l.id} className="grid items-center gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-surface px-4 py-3 text-[15px]">{l.label}</div>
          <select aria-label={`Pár: ${l.label}`} value={cur[l.id] ?? ""} onChange={(e) => set(l.id, e.target.value)} className={inputCls}>
            <option value="">Válassz párt…</option>
            {q.right.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </div>
      ))}
    </div>
  );
}

function Ordering({ q, value, onChange }: P) {
  const order = Array.isArray(value) ? (value as string[]) : null;
  const ids = order ?? q.options.map((o) => o.id);
  const byId = new Map(q.options.map((o) => [o.id, o.label]));
  const move = (i: number, d: -1 | 1) => { const n = [...ids]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <div className="space-y-2.5">
      <ol className="space-y-2">
        {ids.map((id, i) => (
          <li key={id} className="flex items-center gap-3 rounded-lg border border-line-strong bg-surface p-3">
            <span className="grid size-6 place-items-center rounded-md bg-raised text-xs font-semibold text-muted">{i + 1}</span>
            <span className="flex-1 text-[15px]">{byId.get(id)}</span>
            <button type="button" aria-label="Feljebb" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:opacity-30"><ArrowUp size={16} /></button>
            <button type="button" aria-label="Lejjebb" disabled={i === ids.length - 1} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-fg disabled:opacity-30"><ArrowDown size={16} /></button>
          </li>
        ))}
      </ol>
      {!order && <button type="button" onClick={() => onChange(ids)} className="inline-flex items-center gap-2 rounded-md border border-line-strong px-3 py-2 text-sm text-soft hover:bg-raised"><Check size={14} />Így jó a sorrend</button>}
    </div>
  );
}

function CodeBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const esc = useRef(false);
  return (
    <div>
      <textarea value={value} spellCheck={false} autoCapitalize="off" autoCorrect="off" rows={14} maxLength={30000} aria-label="Kód"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { esc.current = true; return; }
          if (e.key === "Tab" && !esc.current) {
            e.preventDefault();
            // közvetlen beszúrás + input esemény: gyors gépelésnél sem vész el karakter az állapotfrissítés előtt
            const t = e.currentTarget;
            t.setRangeText("    ", t.selectionStart, t.selectionEnd, "end");
            t.dispatchEvent(new Event("input", { bubbles: true }));
          } else esc.current = false;
        }}
        className="w-full resize-y rounded-lg border border-line-strong bg-[#0d0d10] p-4 font-mono text-[13.5px] leading-relaxed text-fg outline-none [tab-size:4] focus:border-accent focus:ring-2 focus:ring-accent/25" />
      <p className="mt-1.5 text-xs text-subtle">Tab: behúzás · Esc, majd Tab: kilépés a mezőből · {value.split("\n").length} sor</p>
    </div>
  );
}

export function AnswerWidget({ q, value, onChange }: P) {
  const str = typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
  const text = (v: string) => onChange(v === "" ? null : v);
  switch (q.type) {
    case "single": return <Choice q={q} value={value} onChange={onChange} multiple={false} />;
    case "multiple": return <Choice q={q} value={value} onChange={(v) => onChange(Array.isArray(v) && v.length === 0 ? null : v)} multiple />;
    case "truefalse": return <TrueFalse q={q} value={value} onChange={onChange} />;
    case "short": return <input value={str} onChange={(e) => text(e.target.value)} maxLength={500} aria-label="Válasz" placeholder="Írd ide a választ" className={`${inputCls} max-w-xl !h-11 text-base`} />;
    case "numeric": return <input value={str} onChange={(e) => text(e.target.value)} inputMode="decimal" maxLength={50} aria-label="Szám" placeholder="Írd be a számot" className={`${inputCls} max-w-xs !h-11 font-mono text-base`} />;
    case "matching": return <Matching q={q} value={value} onChange={onChange} />;
    case "ordering": return <Ordering q={q} value={value} onChange={onChange} />;
    case "essay": return (
      <div>
        <textarea value={str} onChange={(e) => text(e.target.value)} rows={10} maxLength={10000} aria-label="Válasz" placeholder="Írd ide a válaszod…" className={`${inputCls} resize-y text-[15px] leading-relaxed`} />
        <p className="mt-1.5 text-right text-xs text-subtle">{str.length} / 10000 karakter</p>
      </div>
    );
    case "code": return <CodeBox value={str} onChange={text} />;
  }
}
