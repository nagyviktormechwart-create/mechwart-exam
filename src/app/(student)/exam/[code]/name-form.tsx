"use client";
import { useActionState } from "react";
import { btnPrimary, inputCls } from "@/components/ui";
import { joinWithName } from "../actions";

export function NameForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState(joinWithName.bind(null, code), undefined);
  return (
    <form action={action} className="rounded-xl border border-line bg-surface p-6">
      <label htmlFor="name" className="block text-sm font-medium text-soft">Teljes neved</label>
      <input id="name" name="name" autoFocus autoComplete="off" required minLength={2} maxLength={80} placeholder="Pl. Kovács Anna" className={`${inputCls} mt-2 !h-11 text-base`} />
      {state?.error && <p role="alert" className="mt-3 rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
      <button disabled={pending} className={`${btnPrimary} mt-4 !h-11 w-full`}>{pending ? "Belépés…" : "Belépés a dolgozatba"}</button>
    </form>
  );
}
