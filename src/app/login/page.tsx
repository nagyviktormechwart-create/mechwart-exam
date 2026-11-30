import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Bejelentkezés – Exam Studio" };

async function Form({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <LoginForm next={next ?? ""} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 grid size-11 place-items-center rounded-xl bg-accent text-white"><GraduationCap size={22} /></span>
          <h1 className="text-xl font-semibold tracking-tight">Exam Studio</h1>
          <p className="mt-1 text-sm text-muted">Tanári bejelentkezés</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-6">
          <Suspense fallback={<div className="h-48" />}><Form searchParams={searchParams} /></Suspense>
        </div>
      </div>
    </main>
  );
}
