"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { ReactNode } from "react";
import { Field, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { RESULTS_LABELS } from "@/lib/validation/exam";
import type { FormState } from "./actions";

export interface ExamDefaults {
  title: string; subject: string; topic: string; instructions: string; time_limit_minutes: string; opens_at: string; closes_at: string;
  shuffle_questions: boolean; shuffle_options: boolean; allow_back: boolean; allow_restart: boolean; allow_duplicate_names: boolean;
  auto_submit: boolean; require_fullscreen: boolean; results_visibility: keyof typeof RESULTS_LABELS; g2: number; g3: number; g4: number; g5: number;
}
export const NEW_EXAM_DEFAULTS: ExamDefaults = {
  title: "", subject: "Informatika", topic: "", instructions: "", time_limit_minutes: "45", opens_at: "", closes_at: "",
  shuffle_questions: true, shuffle_options: true, allow_back: true, allow_restart: false, allow_duplicate_names: false,
  auto_submit: true, require_fullscreen: false, results_visibility: "hidden", g2: 40, g3: 55, g4: 70, g5: 85,
};

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-6">
      <h2 className="font-medium">{title}</h2>
      {text && <p className="mt-0.5 text-sm text-muted">{text}</p>}
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

function Check({ name, label, hint, def }: { name: string; label: string; hint?: string; def: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line p-3 transition-colors hover:border-line-strong hover:bg-raised/40">
      <input type="checkbox" name={name} defaultChecked={def} className="mt-0.5 size-4 accent-accent" />
      <span className="text-sm text-soft">{label}{hint && <span className="mt-0.5 block text-xs text-subtle">{hint}</span>}</span>
    </label>
  );
}

export function ExamForm({ action, defaults, cancelHref, submitLabel }: { action: (s: FormState, fd: FormData) => Promise<FormState>; defaults: ExamDefaults; cancelHref: string; submitLabel: string }) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const err = state?.fieldErrors ?? {};
  return (
    <form action={formAction} className="max-w-3xl space-y-6">
      <Section title="Alapadatok" text="Ezt látják a diákok a dolgozat indítása előtt.">
        <Field label="Dolgozat neve" error={err.title}><input name="title" defaultValue={defaults.title} required maxLength={200} className={inputCls} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Tantárgy"><input name="subject" defaultValue={defaults.subject} maxLength={100} className={inputCls} /></Field>
          <Field label="Téma"><input name="topic" defaultValue={defaults.topic} maxLength={200} className={inputCls} /></Field>
        </div>
        <Field label="Leírás / instrukció a diákoknak"><textarea name="instructions" defaultValue={defaults.instructions} rows={4} maxLength={5000} className={inputCls} /></Field>
      </Section>

      <Section title="Időzítés" text="A határidőt a szerver számolja, a böngésző frissítése nem ad plusz időt.">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Időlimit (perc)" hint="Üresen hagyva nincs időkorlát." error={err.time_limit_minutes}><input name="time_limit_minutes" type="number" min={1} max={600} defaultValue={defaults.time_limit_minutes} className={inputCls} /></Field>
          <Field label="Kezdés (opcionális)" error={err.opens_at}><input name="opens_at" type="datetime-local" defaultValue={defaults.opens_at} className={inputCls} /></Field>
          <Field label="Zárás (opcionális)" error={err.closes_at}><input name="closes_at" type="datetime-local" defaultValue={defaults.closes_at} className={inputCls} /></Field>
        </div>
      </Section>

      <Section title="Működés">
        <div className="grid gap-2 md:grid-cols-2">
          <Check name="shuffle_questions" label="Kérdések sorrendjének keverése" hint="Minden diák más sorrendet kap" def={defaults.shuffle_questions} />
          <Check name="shuffle_options" label="Válaszlehetőségek keverése" def={defaults.shuffle_options} />
          <Check name="allow_back" label="Visszalépés engedélyezése" def={defaults.allow_back} />
          <Check name="allow_restart" label="Újrakezdés engedélyezése" def={defaults.allow_restart} />
          <Check name="allow_duplicate_names" label="Ugyanaz a név többször beléphet" def={defaults.allow_duplicate_names} />
          <Check name="auto_submit" label="Automatikus beadás az idő lejártakor" def={defaults.auto_submit} />
          <Check name="require_fullscreen" label="Teljes képernyő kötelező" hint="A kilépést naplózzuk" def={defaults.require_fullscreen} />
        </div>
        <Field label="Eredmény megjelenítése a diáknak">
          <select name="results_visibility" defaultValue={defaults.results_visibility} className={inputCls}>
            {Object.entries(RESULTS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Osztályzat-határok" text="A maximális pontszám hány százalékától jár az adott jegy.">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {(["g2", "g3", "g4", "g5"] as const).map((k, i) => <Field key={k} label={`${i + 2}-es`} error={err[k]}><input name={k} type="number" min={1} max={99} defaultValue={defaults[k]} className={inputCls} /></Field>)}
        </div>
      </Section>

      {state?.error && !Object.keys(err).length && <p role="alert" className="text-sm text-bad">{state.error}</p>}
      <div className="sticky bottom-0 -mx-2 flex gap-3 border-t border-line bg-canvas/90 px-2 py-4 backdrop-blur"><button disabled={pending} className={btnPrimary}>{pending ? "Mentés…" : submitLabel}</button><Link href={cancelHref} className={btnGhost}>Mégse</Link></div>
    </form>
  );
}
