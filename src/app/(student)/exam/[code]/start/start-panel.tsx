"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { btnPrimary } from "@/components/ui";
import { startExam } from "../../actions";

export function StartPanel({ code, active }: { code: string; active: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // amíg a tanár nem indította el, 4 másodpercenként ránézünk az állapotra
  useEffect(() => { if (active) return; const iv = setInterval(() => router.refresh(), 4000); return () => clearInterval(iv); }, [active, router]);
  if (!active) return (
    <div className="flex items-center justify-center gap-2.5 rounded-lg border border-line bg-surface px-4 py-4 text-sm text-muted"><Loader2 size={16} className="animate-spin" />Várakozás: a tanár még nem indította el a dolgozatot.</div>
  );
  return (
    <div>
      <button className={`${btnPrimary} !h-12 w-full text-base`} disabled={pending} onClick={() => start(async () => { const r = await startExam(code); if (r?.error) setError(r.error); })}>
        <Play size={16} />{pending ? "Indítás…" : "Dolgozat indítása"}
      </button>
      {error && <p role="alert" className="mt-3 text-center text-sm text-bad">{error}</p>}
      <p className="mt-3 text-center text-xs text-subtle">Az indítással elkezdődik az időmérés.</p>
    </div>
  );
}
