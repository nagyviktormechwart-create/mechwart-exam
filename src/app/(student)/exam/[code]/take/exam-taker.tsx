"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, Cloud, CloudOff, Maximize, Send, Timer } from "lucide-react";
import { btnGhost, btnPrimary } from "@/components/ui";
import { isAnswered } from "@/lib/student/answers";
import type { StudentQuestion } from "@/lib/student/present";
import { heartbeat, logExamEvent, saveAnswers, submitExam } from "../../actions";
import { AnswerWidget } from "./answer-widgets";

export interface TakerProps {
  code: string; attemptId: string; title: string; questions: StudentQuestion[]; initialAnswers: Record<string, unknown>;
  deadline: string | null; serverNow: string; allowBack: boolean; autoSubmit: boolean; requireFullscreen: boolean;
}
type SaveState = "saved" | "saving" | "error" | "rejected";

/** Beragadt kérés (pl. félig megszakadt hálózat) ne blokkolja örökre a további mentéseket. */
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout")), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });

const fmt = (ms: number) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60; return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(ss).padStart(2, "0")}`; };

/** Csak a kliensen renderel, így a localStorage-ban őrzött, még el nem mentett válaszok biztonságosan beolvashatók. */
export function ExamTaker(props: TakerProps) {
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  return mounted ? <Inner {...props} /> : <div className="grid min-h-screen place-items-center text-sm text-muted">Betöltés…</div>;
}

function Inner({ code, attemptId, title, questions, initialAnswers, deadline, serverNow, allowBack, autoSubmit, requireFullscreen }: TakerProps) {
  const router = useRouter();
  const storeKey = `es:${attemptId}`;
  const [skew] = useState(() => new Date(serverNow).getTime() - Date.now()); // a gép órájának eltérése a szerverétől (egyszer, betöltéskor)
  const now = useCallback(() => Date.now() + skew, [skew]);

  const [answers, setAnswers] = useState<Record<string, unknown>>(() => {
    try { const l = JSON.parse(localStorage.getItem(storeKey) ?? "null") as { a: Record<string, unknown>; d: string[] } | null; if (l) return { ...initialAnswers, ...Object.fromEntries(l.d.filter((id) => id in l.a).map((id) => [id, l.a[id]])) }; } catch { /* sérült helyi mentés */ }
    return initialAnswers;
  });
  const answersRef = useRef(answers);
  const dirty = useRef<Map<string, number>>(new Map(((): [string, number][] => { try { const l = JSON.parse(localStorage.getItem(storeKey) ?? "null") as { d: string[] } | null; return (l?.d ?? []).map((id, i) => [id, i + 1]); } catch { return []; } })()));
  const version = useRef(1000);
  const inflight = useRef(false);
  const retry = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [save, setSave] = useState<SaveState>("saved");
  const [idx, setIdx] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(deadline ? new Date(deadline).getTime() - now() : null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(() => !requireFullscreen || !!document.fullscreenElement);
  const dialog = useRef<HTMLDialogElement>(null);
  const done = useRef(false);

  const persistLocal = useCallback(() => {
    try { localStorage.setItem(storeKey, JSON.stringify({ a: answersRef.current, d: [...dirty.current.keys()] })); } catch { /* tele a tár – a szerveres mentés attól még megy */ }
  }, [storeKey]);

  const finish = useCallback(() => { done.current = true; try { localStorage.removeItem(storeKey); } catch { /* nincs teendő */ } router.replace(`/exam/${code}/submitted`); }, [code, router, storeKey]);

  const flushRef = useRef<() => Promise<void>>(async () => {});
  const flush = useCallback(async () => {
    if (inflight.current || done.current) return;
    if (dirty.current.size === 0) { setSave("saved"); return; }
    inflight.current = true; setSave((p) => (p === "error" || p === "rejected" ? p : "saving")); // hiba közben nem villogunk vissza "Mentés…"-re
    const snap = new Map(dirty.current);
    const payload = Object.fromEntries([...snap.keys()].map((id) => [id, answersRef.current[id] ?? null]));
    try {
      const r = await withTimeout(saveAnswers(code, payload), 12_000);
      if (r.ok) {
        for (const [id, v] of snap) if (dirty.current.get(id) === v) dirty.current.delete(id);
        retry.current = 0; persistLocal();
        setSave(dirty.current.size ? "saving" : "saved");
        if (dirty.current.size) { inflight.current = false; void flushRef.current(); return; }
      } else if (r.state === "expired" || r.state === "closed") { finish(); }
      else { setSave("rejected"); } // a szerver érvénytelennek ítélte (nem hálózati hiba): újrapróbálás nem segít
    } catch {
      setSave("error");
      retry.current = Math.min(retry.current + 1, 4);
      timer.current = setTimeout(() => { void flushRef.current(); }, 2000 * 2 ** (retry.current - 1)); // 2, 4, 8, 16 s
    } finally { inflight.current = false; }
  }, [code, finish, persistLocal]);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const setAnswer = useCallback((qid: string, v: unknown) => {
    answersRef.current = { ...answersRef.current, [qid]: v };
    setAnswers(answersRef.current);
    dirty.current.set(qid, ++version.current);
    persistLocal(); setSave("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 1200);
  }, [flush, persistLocal]);

  const submit = useCallback(async () => {
    if (done.current) return;
    setSubmitting(true); setSubmitError(null);
    try {
      const r = await withTimeout(submitExam(code, Object.fromEntries([...dirty.current.keys()].map((id) => [id, answersRef.current[id] ?? null]))), 20_000);
      if (r.ok) finish(); else setSubmitError(r.error ?? "A beadás nem sikerült.");
    } catch { setSubmitError("Nincs kapcsolat. A válaszaid megvannak ezen a gépen – próbáld újra, amint helyreáll a hálózat."); }
    setSubmitting(false);
  }, [code, finish]);

  // induláskor a gépen maradt, még el nem mentett válaszok feltöltése; időszakos és hálózat-visszatérési mentés
  useEffect(() => {
    if (dirty.current.size) void flush();
    const iv = setInterval(() => {
      if (dirty.current.size) void flush();
      else void withTimeout(heartbeat(code), 12_000).then((r) => { if (r.state === "expired" || r.state === "closed") finish(); }).catch(() => {});
    }, 15_000);
    const on = () => { void logExamEvent(code, "reconnect").catch(() => {}); void flush(); };
    window.addEventListener("online", on);
    return () => { clearInterval(iv); window.removeEventListener("online", on); if (timer.current) clearTimeout(timer.current); };
  }, [flush, code, finish]);

  // visszaszámláló (szerveridőhöz igazítva); lejáratkor automatikus beadás, hiba esetén 3 mp-enként újra
  useEffect(() => {
    if (!deadline) return;
    const dl = new Date(deadline).getTime();
    const iv = setInterval(() => {
      const left = dl - now(); setRemaining(left);
      if (left <= 0 && autoSubmit && !done.current && !submitting) void submit();
    }, 500);
    return () => clearInterval(iv);
  }, [deadline, now, autoSubmit, submit, submitting]);

  // fókusz / láthatóság / teljes képernyő naplózása (egy kieséshez egy esemény)
  useEffect(() => {
    let lost = false;
    const log = (k: string) => { void logExamEvent(code, k).catch(() => {}); };
    const lose = (k: string) => { if (!lost) { lost = true; log(k); } };
    const regain = (k: string) => { if (lost) { lost = false; log(k); } };
    const onBlur = () => lose("blur"), onFocus = () => regain("focus");
    const onVis = () => (document.hidden ? lose("hidden") : regain("visible"));
    const onFs = () => { const fs = !!document.fullscreenElement; setFullscreen(!requireFullscreen || fs); if (requireFullscreen) log(fs ? "fullscreen_enter" : "fullscreen_exit"); };
    window.addEventListener("blur", onBlur); window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis); document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("blur", onBlur); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVis); document.removeEventListener("fullscreenchange", onFs); };
  }, [code, requireFullscreen]);

  const q = questions[idx];
  const answered = questions.filter((x) => isAnswered(x.type, answers[x.id])).length;
  const go = (i: number) => { const n = Math.max(0, Math.min(questions.length - 1, i)); setIdx(n); setFurthest((f) => Math.max(f, n)); };
  const low = remaining !== null && remaining < 5 * 60_000, critical = remaining !== null && remaining < 60_000;

  if (!fullscreen) return (
    <div className="grid min-h-screen place-items-center px-4 text-center">
      <div className="max-w-sm">
        <span className="mx-auto mb-5 grid size-12 place-items-center rounded-xl bg-accent/15 text-accent"><Maximize size={22} /></span>
        <h1 className="text-lg font-semibold">Teljes képernyő szükséges</h1>
        <p className="mt-1.5 text-sm text-muted">A dolgozat csak teljes képernyős módban folytatható. A kilépést a tanár látja. A válaszaid közben mentve vannak.</p>
        <button className={`${btnPrimary} mt-6`} onClick={() => { void document.documentElement.requestFullscreen().catch(() => {}); }}>Teljes képernyő bekapcsolása</button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h1>
          <span aria-live="polite" className={`flex items-center gap-1.5 text-xs ${save === "error" || save === "rejected" ? "text-bad" : "text-subtle"}`}>
            {save === "error" || save === "rejected" ? <CloudOff size={14} /> : <Cloud size={14} />}
            {save === "saved" ? "Mentve" : save === "saving" ? "Mentés…" : save === "rejected" ? "Mentési hiba – szólj a tanárnak" : "Nincs kapcsolat – újrapróbálom"}
          </span>
          {remaining !== null && (
            <span role="timer" aria-label="Hátralévő idő" className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-sm tabular-nums ${critical ? "animate-pulse border-bad/50 bg-bad/10 text-bad" : low ? "border-warn/40 bg-warn/10 text-warn" : "border-line-strong text-soft"}`}>
              <Timer size={14} />{fmt(Math.max(0, remaining))}
            </span>
          )}
          <button className={`${btnGhost} !h-8 !text-xs`} onClick={() => dialog.current?.showModal()}><Send size={13} />Beadás</button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-8 lg:grid-cols-[13rem_1fr]">
        <nav aria-label="Kérdések" className="lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 text-xs text-subtle">{answered} / {questions.length} megválaszolva</p>
          <div className="grid grid-cols-6 gap-1.5 lg:grid-cols-5">
            {questions.map((x, i) => {
              const a = isAnswered(x.type, answers[x.id]);
              const locked = !allowBack && i < furthest && i !== idx;
              return (
                <button key={x.id} disabled={locked} onClick={() => go(i)} aria-label={`${i + 1}. kérdés${a ? ", megválaszolva" : ""}`} aria-current={i === idx ? "step" : undefined}
                  className={`grid h-9 place-items-center rounded-md border text-xs font-medium tabular-nums transition-colors disabled:opacity-30 ${i === idx ? "border-accent bg-accent text-white" : a ? "border-line-strong bg-raised text-fg" : "border-line text-muted hover:border-line-strong hover:text-fg"}`}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </nav>

        <main>
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-subtle">{idx + 1}. kérdés</div>
          <h2 className="mb-6 whitespace-pre-wrap break-words text-xl font-medium leading-snug">{q.body}</h2>
          <AnswerWidget key={q.id} q={q} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} />
          <div className="mt-10 flex items-center justify-between border-t border-line pt-5">
            {allowBack ? <button className={btnGhost} disabled={idx === 0} onClick={() => go(idx - 1)}><ChevronLeft size={16} />Előző</button> : <span />}
            {idx < questions.length - 1
              ? <button className={btnPrimary} onClick={() => go(idx + 1)}>Következő<ChevronRight size={16} /></button>
              : <button className={btnPrimary} onClick={() => dialog.current?.showModal()}><Send size={15} />Dolgozat beadása</button>}
          </div>
        </main>
      </div>

      <dialog ref={dialog} className="m-auto w-full max-w-md rounded-xl border border-line-strong bg-raised p-0 text-fg backdrop:bg-black/70">
        <div className="p-6">
          <h2 className="text-lg font-semibold">Beadod a dolgozatot?</h2>
          {answered < questions.length
            ? <p className="mt-2 flex items-start gap-2 text-sm text-warn"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{questions.length - answered} kérdésre még nem válaszoltál. Beadás után nem módosíthatod a válaszaidat.</p>
            : <p className="mt-2 text-sm text-muted">Minden kérdésre válaszoltál. Beadás után nem módosíthatod a válaszaidat.</p>}
          {submitError && <p role="alert" className="mt-3 rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{submitError}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button className={btnGhost} onClick={() => dialog.current?.close()} disabled={submitting}>Vissza a dolgozathoz</button>
            <button className={btnPrimary} onClick={() => void submit()} disabled={submitting}>{submitting ? "Beadás…" : "Beadás"}</button>
          </div>
        </div>
      </dialog>

      {remaining !== null && remaining <= 0 && !autoSubmit && (
        <div className="fixed inset-0 z-20 grid place-items-center bg-canvas/95 px-4 text-center">
          <div className="max-w-sm"><h2 className="text-lg font-semibold">Lejárt az idő</h2><p className="mt-1.5 text-sm text-muted">Add be a dolgozatot, a válaszaid mentve vannak.</p>
            {submitError && <p role="alert" className="mt-3 text-sm text-bad">{submitError}</p>}
            <button className={`${btnPrimary} mt-6`} onClick={() => void submit()} disabled={submitting}>{submitting ? "Beadás…" : "Dolgozat beadása"}</button></div>
        </div>
      )}
    </div>
  );
}
