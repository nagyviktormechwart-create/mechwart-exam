"use client";
import { Fragment, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ChevronDown, ChevronRight, KeyRound, Lock, MonitorOff, Radio } from "lucide-react";
import { btnGhost, btnSm, card, EmptyState } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { EVENT_LABELS, LIVE_LABELS, ago, deriveLiveStatus, type LiveStatus } from "@/lib/student/live";
import type { LiveAttempt, LiveData } from "@/lib/teacher/live";
import { setExamStatus } from "../../actions";
import { closeAttempt, fetchEvents, fetchLive, setRejoin } from "./actions";

const STYLE: Record<LiveStatus, string> = {
  waiting: "text-muted bg-raised", working: "text-ok bg-ok/10", disconnected: "text-warn bg-warn/10",
  submitted: "text-accent-hover bg-accent/10", expired: "text-bad bg-bad/10", closed_manually: "text-muted bg-raised",
};
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const hhmm = (iso: string | null) => (iso ? new Intl.DateTimeFormat("hu-HU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso)) : "–");

export function LiveMonitor({ examId, initial }: { examId: string; initial: LiveData }) {
  const [data, setData] = useState(initial);
  const [skew, setSkew] = useState(() => new Date(initial.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState<string | null>(null);
  const [events, setEvents] = useState<Record<string, { kind: string; at: string }[]>>({});
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try { const d = await fetchLive(examId); if (d) { setData(d); setSkew(new Date(d.serverNow).getTime() - Date.now()); } } catch { /* a következő kör újrapróbálja */ }
    busy.current = false;
  }, [examId]);

  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(iv); }, []);
  // biztonsági frissítés 10 mp-enként: Realtime nélkül is naprakész marad (a szívverés miatt kell az állapotszámításhoz)
  useEffect(() => { const iv = setInterval(() => { void refresh(); }, 10_000); return () => clearInterval(iv); }, [refresh]);
  useEffect(() => {
    const sb = createClient();
    const ch = sb.channel(`exam-live-${examId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "student_attempts", filter: `exam_id=eq.${examId}` }, () => {
        if (debounce.current) clearTimeout(debounce.current);
        debounce.current = setTimeout(() => { void refresh(); }, 400);
      })
      .subscribe((s) => setLive(s === "SUBSCRIBED"));
    return () => { if (debounce.current) clearTimeout(debounce.current); void sb.removeChannel(ch); };
  }, [examId, refresh]);

  const t = now + skew;
  const rows = data.attempts.map((a) => ({ a, st: deriveLiveStatus(a, t) }));
  const n = (s: LiveStatus) => rows.filter((r) => r.st === s).length;
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { const r = await fn(); setError(r.error ?? null); await refresh(); });
  const toggle = async (a: LiveAttempt) => {
    if (open === a.id) { setOpen(null); return; }
    setOpen(a.id); const ev = await fetchEvents(examId, a.id); setEvents((e) => ({ ...e, [a.id]: ev }));
  };

  const summary: [string, number, string][] = [["Belépett", rows.length, ""], ["Dolgozik", n("working"), "text-ok"], ["Megszakadt", n("disconnected"), "text-warn"], ["Beadta", n("submitted") + n("expired") + n("closed_manually"), "text-accent-hover"]];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          {data.exam.join_code && <div><div className="text-xs uppercase tracking-wide text-subtle">Kód</div><div className="font-mono text-xl font-semibold tracking-[0.2em]">{data.exam.join_code}</div></div>}
          {summary.map(([l, v, c]) => <div key={l}><div className="text-xs uppercase tracking-wide text-subtle">{l}</div><div className={`text-xl font-semibold tabular-nums ${c}`}>{v}</div></div>)}
        </div>
        <div className="flex items-center gap-3">
          <span className={`flex items-center gap-1.5 text-xs ${live ? "text-ok" : "text-subtle"}`}><Radio size={13} />{live ? "Élő" : "Frissítés 10 mp-enként"}</span>
          {data.exam.status === "active" && (
            <button disabled={pending} className={`${btnGhost} !border-bad/30 !text-bad hover:!bg-bad/10`}
              onClick={() => { if (confirm("Lezárod az egész dolgozatot? Minden folyamatban lévő dolgozat azonnal lezárul és kiértékelődik.")) run(() => setExamStatus(examId, "closed")); }}><Lock size={14} />Teljes dolgozat lezárása</button>
          )}
        </div>
      </div>
      {error && <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}

      {rows.length === 0 ? <EmptyState title="Még senki nem lépett be" text={data.exam.join_code ? `A diákok a ${data.exam.join_code} kóddal csatlakozhatnak a /join oldalon.` : "A belépési kód a közzétételkor jön létre."} /> : (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-subtle">
              <th className="w-8 px-3 py-3" /><th className="px-2 py-3 font-medium">Név</th><th className="px-3 py-3 font-medium">Állapot</th><th className="px-3 py-3 font-medium">Haladás</th>
              <th className="px-3 py-3 font-medium">Utolsó mentés</th><th className="px-3 py-3 font-medium">Hátra</th><th className="px-3 py-3 text-center font-medium" title="Fókuszvesztések">Fókusz</th>
              <th className="px-3 py-3 text-center font-medium" title="Kilépés a teljes képernyőből">Teljes k.</th><th className="px-3 py-3 text-right font-medium">Művelet</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ a, st }) => {
                const working = st === "working" || st === "disconnected";
                const left = working && a.deadline_at ? new Date(a.deadline_at).getTime() - t : null;
                const pct = data.totalQuestions ? Math.round((a.answered / data.totalQuestions) * 100) : 0;
                return (
                  <Fragment key={a.id}>
                    <tr className="transition-colors hover:bg-raised/40">
                      <td className="px-3 py-3"><button aria-label="Események" aria-expanded={open === a.id} onClick={() => void toggle(a)} className="text-subtle hover:text-fg">{open === a.id ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button></td>
                      <td className="px-2 py-3"><div className="font-medium">{a.student_name}</div><div className="text-xs text-subtle">belépett: {hhmm(a.created_at)}</div></td>
                      <td className="px-3 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLE[st]}`}>{st === "disconnected" && <MonitorOff size={12} />}{LIVE_LABELS[st]}</span>{a.rejoin_allowed && <span className="ml-2 text-xs text-accent-hover">újrabelépés engedélyezve</span>}</td>
                      <td className="px-3 py-3"><div className="flex items-center gap-2"><div className="h-1.5 w-20 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent" style={{ width: `${pct}%` }} /></div><span className="text-xs tabular-nums text-muted">{a.answered}/{data.totalQuestions}</span></div></td>
                      <td className="px-3 py-3 text-xs text-muted">{a.last_saved_at ? `${ago(t - new Date(a.last_saved_at).getTime())} ezelőtt` : "–"}</td>
                      <td className={`px-3 py-3 font-mono text-xs tabular-nums ${left !== null && left < 60_000 ? "text-bad" : "text-soft"}`}>{left !== null ? clock(left) : "–"}</td>
                      <td className={`px-3 py-3 text-center tabular-nums ${a.focus_losses ? "font-medium text-warn" : "text-subtle"}`}>{a.focus_losses}</td>
                      <td className={`px-3 py-3 text-center tabular-nums ${a.fullscreen_exits ? "font-medium text-warn" : "text-subtle"}`}>{a.fullscreen_exits}</td>
                      <td className="px-3 py-3"><div className="flex justify-end gap-1.5">
                        {(st === "working" || st === "disconnected" || st === "waiting") && (
                          <button disabled={pending} className={`${btnGhost} ${btnSm}`} title={a.rejoin_allowed ? "Újrabelépés tiltása" : "A diák új gépről/böngészőből is folytathatja"} onClick={() => run(() => setRejoin(examId, a.id, !a.rejoin_allowed))}><KeyRound size={12} />{a.rejoin_allowed ? "Tiltás" : "Újrabelépés"}</button>)}
                        {st !== "submitted" && st !== "expired" && st !== "closed_manually" && (
                          <button disabled={pending} className={`${btnGhost} ${btnSm}`} onClick={() => { if (confirm(`Lezárod ${a.student_name} dolgozatát?`)) run(() => closeAttempt(examId, a.id)); }}>Lezárás</button>)}
                      </div></td>
                    </tr>
                    {open === a.id && (
                      <tr className="bg-surface/60"><td /><td colSpan={8} className="px-2 py-3">
                        {(events[a.id] ?? []).length === 0 ? <p className="text-xs text-subtle">Nincs rögzített esemény.</p> : (
                          <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">{(events[a.id] ?? []).map((e, i) => <li key={i} className="flex gap-3"><span className="w-16 font-mono text-subtle">{hhmm(e.at)}</span><span className={e.kind === "blur" || e.kind === "hidden" || e.kind === "fullscreen_exit" ? "text-warn" : "text-muted"}>{EVENT_LABELS[e.kind] ?? e.kind}</span></li>)}</ul>)}
                      </td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
