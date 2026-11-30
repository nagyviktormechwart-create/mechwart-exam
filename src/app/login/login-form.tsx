"use client";
import { useActionState } from "react";
import { Field, btnPrimary, inputCls } from "@/components/ui";
import { login } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field label="E-mail"><input name="email" type="email" autoComplete="username" required className={inputCls} /></Field>
      <Field label="Jelszó"><input name="password" type="password" autoComplete="current-password" required className={inputCls} /></Field>
      {state?.error && <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
      <button disabled={pending} className={`${btnPrimary} w-full`}>{pending ? "Belépés…" : "Belépés"}</button>
    </form>
  );
}
