import { Suspense } from "react";
import { requireUser } from "@/lib/db/auth";
import { ImportWizard } from "./import-wizard";

export const metadata = { title: "Importálás – Exam Studio" };

async function Wizard({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  const { exam } = await searchParams;
  const { supabase } = await requireUser();
  const { data } = await supabase.from("exams").select("id,title").in("status", ["draft", "published"]).order("updated_at", { ascending: false });
  const exams = (data ?? []) as { id: string; title: string }[];
  if (exams.length === 0) return <p className="text-sm text-muted">Előbb hozz létre egy (piszkozat vagy közzétett) dolgozatot, amelybe importálhatsz.</p>;
  return <ImportWizard exams={exams} initialExamId={exams.some((e) => e.id === exam) ? exam! : ""} />;
}

export default function ImportsPage({ searchParams }: { searchParams: Promise<{ exam?: string }> }) {
  return (
    <>
      <h1 className="mb-2 text-xl font-semibold">Importálás</h1>
      <p className="mb-6 text-sm text-muted">Excel, CSV vagy Word fájlból. A Wordben a helyes válasz piros betűszínnel (vagy [HELYES], * jelöléssel) legyen megjelölve. Importálás előtt mindent átnézhetsz és javíthatsz.</p>
      <Suspense fallback={<p className="text-sm text-subtle">Betöltés…</p>}><Wizard searchParams={searchParams} /></Suspense>
    </>
  );
}
