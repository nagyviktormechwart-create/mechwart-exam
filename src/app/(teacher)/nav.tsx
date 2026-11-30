"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, LayoutDashboard, Upload } from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "Áttekintés", Icon: LayoutDashboard },
  { href: "/exams", label: "Dolgozatok", Icon: FileText },
  { href: "/imports", label: "Importálás", Icon: Upload },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-0.5" aria-label="Fő navigáció">
      {NAV.map(({ href, label, Icon }) => {
        const active = path === href || path.startsWith(href + "/");
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${active ? "bg-raised text-fg" : "text-muted hover:bg-raised/60 hover:text-fg"}`}>
            <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />{label}
          </Link>
        );
      })}
    </nav>
  );
}
