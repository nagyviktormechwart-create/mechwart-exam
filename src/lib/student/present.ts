import { shuffleSeeded } from "@/lib/exam/shuffle";
import type { QuestionType } from "@/lib/exam/types";

/** Amit a diák böngészője megkaphat egy kérdésről. Szándékosan NINCS benne kulcs, pontszám, magyarázat, megjegyzés. */
export interface StudentOption { id: string; label: string }
export interface StudentQuestion {
  id: string; type: QuestionType; body: string; imageAlt: string | null;
  options: StudentOption[];   // single/multiple/ordering: lehetőségek; matching: bal oldal
  right: StudentOption[];     // matching: jobb oldal (mindig keverve)
}

export interface RawQuestion { id: string; position: number; type: QuestionType; body: string; image_alt: string | null }
export interface RawOption { id: string; question_id: string; position: number; label: string; side: "left" | "right" }

export function buildStudentQuestions(
  questions: RawQuestion[], options: RawOption[], cfg: { shuffleQuestions: boolean; shuffleOptions: boolean; seed: string },
): StudentQuestion[] {
  const ordered = [...questions].sort((a, b) => a.position - b.position);
  const arranged = cfg.shuffleQuestions ? shuffleSeeded(ordered, `${cfg.seed}:questions`) : ordered;

  return arranged.map((q) => {
    const mine = options.filter((o) => o.question_id === q.id);
    const left = mine.filter((o) => o.side === "left").sort((a, b) => a.position - b.position).map(({ id, label }) => ({ id, label }));
    const right = mine.filter((o) => o.side === "right").sort((a, b) => a.position - b.position).map(({ id, label }) => ({ id, label }));
    const seed = `${cfg.seed}:${q.id}`;
    let opts = left, rightOut = right;

    if (q.type === "single" || q.type === "multiple") {
      opts = cfg.shuffleOptions ? shuffleSeeded(left, seed) : left;
    } else if (q.type === "matching") {
      opts = cfg.shuffleOptions ? shuffleSeeded(left, seed) : left;
      rightOut = shuffleSeeded(right, `${seed}:r`); // a jobb oldal mindig keverve, különben a sorrend elárulná a párokat
    } else if (q.type === "ordering") {
      // a sorrendezésnél a keverés kötelező, és sosem lehet azonos a helyes sorrenddel
      let s = shuffleSeeded(left, seed);
      if (left.length > 1 && s.every((o, i) => o.id === left[i].id)) s = [...s.slice(1), s[0]];
      opts = s;
    }
    return { id: q.id, type: q.type, body: q.body, imageAlt: q.image_alt, options: opts, right: rightOut };
  });
}
