import Link from "next/link";
import { Shell } from "../shell";
import { JoinForm } from "./join-form";

export const metadata = { title: "Belépés a dolgozatba – Exam Studio" };

export default function JoinPage() {
  return (
    <Shell title="Dolgozat" subtitle="Írd be a tanárodtól kapott kódot.">
      <JoinForm />
      <p className="mt-6 text-center text-xs text-subtle"><Link href="/login" className="hover:text-muted">Tanári bejelentkezés</Link></p>
    </Shell>
  );
}
