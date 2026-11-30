import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { createExam } from "../actions";
import { ExamForm, NEW_EXAM_DEFAULTS } from "../exam-form";

export const metadata = { title: "Új dolgozat – Exam Studio" };

export default function NewExamPage() {
  return (
    <>
      <PageHeader back={<Link href="/exams" className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft size={14} />Dolgozatok</Link>} title="Új dolgozat" subtitle="Add meg az alapadatokat, a kérdéseket a következő lépésben viheted fel." />
      <ExamForm action={createExam} defaults={NEW_EXAM_DEFAULTS} cancelHref="/exams" submitLabel="Létrehozás" />
    </>
  );
}
