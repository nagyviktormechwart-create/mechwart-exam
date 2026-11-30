export type LiveStatus = "waiting" | "working" | "disconnected" | "submitted" | "expired" | "closed_manually";
export const LIVE_LABELS: Record<LiveStatus, string> = {
  waiting: "Várakozik", working: "Dolgozik", disconnected: "Megszakadt a kapcsolat", submitted: "Beadta", expired: "Lejárt az idő", closed_manually: "Manuálisan lezárva",
};
/** A diák böngészője ~15 másodpercenként jelez; ennyi csend után tekintjük megszakadtnak. */
export const STALE_AFTER_MS = 45_000;

export function deriveLiveStatus(a: { status: string; last_seen_at: string | null; started_at: string | null }, now: number): LiveStatus {
  switch (a.status) {
    case "waiting": return "waiting";
    case "submitted": return "submitted";
    case "expired": return "expired";
    case "closed_manually": return "closed_manually";
    default: {
      const seen = a.last_seen_at ?? a.started_at;
      return seen && now - new Date(seen).getTime() > STALE_AFTER_MS ? "disconnected" : "working";
    }
  }
}

export const EVENT_LABELS: Record<string, string> = {
  blur: "Elhagyta az ablakot", hidden: "Másik fülre váltott", focus: "Visszatért az ablakba", visible: "Visszatért a fülre",
  fullscreen_exit: "Kilépett a teljes képernyőből", fullscreen_enter: "Teljes képernyőbe lépett", reconnect: "Újra csatlakozott", save_error: "Mentési hiba",
};

export function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} mp`;
  if (s < 3600) return `${Math.floor(s / 60)} perc`;
  return `${Math.floor(s / 3600)} ó ${Math.floor((s % 3600) / 60)} p`;
}
