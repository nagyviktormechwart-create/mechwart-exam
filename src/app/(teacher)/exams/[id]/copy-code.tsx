"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label="Belépési kód másolása" title="Másolás"
      onClick={async () => { try { await navigator.clipboard.writeText(code); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* a vágólap nem elérhető */ } }}
      className="group inline-flex items-center gap-3 rounded-md font-mono text-2xl font-semibold tracking-[0.2em] text-fg">
      {code}
      <span className="text-subtle transition-colors group-hover:text-fg">{done ? <Check size={16} className="text-ok" /> : <Copy size={16} />}</span>
    </button>
  );
}
