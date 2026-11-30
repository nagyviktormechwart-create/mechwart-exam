import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { GraduationCap, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Nav } from "./nav";

export default function TeacherLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-surface/50 p-3">
        <Link href="/dashboard" className="mb-6 flex items-center gap-2.5 px-2.5 py-2">
          <span className="grid size-7 place-items-center rounded-md bg-accent text-white"><GraduationCap size={16} /></span>
          <span className="text-sm font-semibold tracking-tight">Exam Studio</span>
        </Link>
        <Suspense fallback={<div className="flex-1" />}><Nav /></Suspense>
        <form action={logout}>
          <button className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-subtle transition-colors hover:bg-raised/60 hover:text-fg">
            <LogOut size={16} strokeWidth={1.8} />Kijelentkezés
          </button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 px-10 py-10"><div className="mx-auto max-w-5xl">{children}</div></main>
    </div>
  );
}
