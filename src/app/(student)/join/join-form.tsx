"use client";
import { useActionState } from "react";
import { btnPrimary } from "@/components/ui";
import { lookupCode } from "../exam/actions";

export function JoinForm() {
  const [state, action, pending] = useActionState(lookupCode, undefined);
  return (
    <form action={action} className="rounded-xl border border-line bg-surface p-6">
      <label htmlFor="code" className="block text-sm font-medium text-soft">Dolgozatkód</label>
      <input id="code" name="code" autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={8} required placeholder="K7M2QX"
        className="mt-2 h-14 w-full rounded-md border border-line-strong bg-canvas text-center font-mono text-2xl font-semibold uppercase tracking-[0.3em] text-fg outline-none placeholder:text-subtle/50 focus:border-accent focus:ring-2 focus:ring-accent/25" />
      {state?.error && <p role="alert" className="mt-3 rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
      <button disabled={pending} className={`${btnPrimary} mt-4 !h-11 w-full`}>{pending ? "Keresés…" : "Tovább"}</button>
    </form>
  );
}
