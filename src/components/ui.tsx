import type { ReactNode } from "react";
import { STATUS_LABELS, type ExamStatus } from "@/lib/validation/exam";

const btn = "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3.5 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50";
export const btnPrimary = `${btn} bg-accent text-white hover:bg-accent-hover`;
export const btnGhost = `${btn} border border-line-strong text-soft hover:bg-raised hover:text-fg`;
export const btnDanger = `${btn} border border-bad/30 text-bad hover:bg-bad/10`;
export const btnSm = "!h-8 !px-2.5 !text-xs";
export const iconBtn = "inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-30";
export const inputCls = "w-full min-h-9 rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm text-fg outline-none transition-colors placeholder:text-subtle hover:border-subtle/60 focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-50";
export const card = "rounded-lg border border-line bg-surface";

const STATUS_STYLE: Record<ExamStatus, { text: string; dot: string }> = {
  draft: { text: "text-muted", dot: "bg-subtle" },
  published: { text: "text-accent-hover", dot: "bg-accent" },
  active: { text: "text-ok", dot: "bg-ok" },
  closed: { text: "text-muted", dot: "bg-muted" },
  archived: { text: "text-subtle", dot: "bg-line-strong" },
};
export function StatusBadge({ status }: { status: ExamStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium ${s.text}`}>
      <span className={`size-1.5 rounded-full ${s.dot} ${status === "active" ? "animate-pulse" : ""}`} />{STATUS_LABELS[status]}
    </span>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-soft">
      {label}
      <div className="mt-1.5 font-normal">{children}</div>
      {hint && !error && <span className="mt-1.5 block text-xs font-normal text-subtle">{hint}</span>}
      {error && <span role="alert" className="mt-1.5 block text-xs font-normal text-bad">{error}</span>}
    </label>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-8">
      {back && <div className="mb-3 text-sm">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
