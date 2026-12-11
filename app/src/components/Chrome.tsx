"use client";

import { ThemeToggle } from "@/components/ThemeToggle";
import { signOut } from "next-auth/react";
import { Archive, CalendarDays, Eye, GraduationCap, LogOut, Settings } from "lucide-react";

export const navItems = [
  { id: "today", label: "Tagesansicht", icon: CalendarDays },
  { id: "weeks", label: "Wochenübersicht", icon: Archive },
  { id: "settings", label: "Einstellungen", icon: Settings },
] as const;

export type ViewId = (typeof navItems)[number]["id"];

/* ------------------------------------------------------------------ */
/* Chrome: Logo, Sidebar, MobileNav, PageHeader                        */
/* ------------------------------------------------------------------ */

export function Logo({ name }: { name?: string }) {
  const initial = name?.trim().charAt(0).toUpperCase();
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-10 items-center justify-center rounded-xl bg-surf-234f45 text-[15px] font-semibold text-white shadow-sm">
        {initial || <GraduationCap className="size-5" strokeWidth={2.2} />}
      </div>
      <div>
        <p className="text-[15px] font-semibold tracking-[-0.02em] text-ink-173b34">
          {name ? name : "Ausbildungsnachweis"}
        </p>
        <p className="text-xs text-ink-7c918c">Ausbildungsnachweis</p>
      </div>
    </div>
  );
}

export function Sidebar({
  active,
  onNavigate,
  name,
  isOwner,
}: {
  active: ViewId;
  onNavigate: (id: ViewId) => void;
  name?: string;
  isOwner: boolean;
}) {
  return (
    <aside className="hidden w-[252px] shrink-0 flex-col border-r border-line-e3ebe7 bg-surf-f8fbfa px-5 py-6 lg:flex">
      <Logo name={name} />
      {!isOwner && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-surf-fff6df px-3 py-2 text-xs font-semibold text-ink-a3703c">
          <Eye className="size-3.5" />
          Nur-Lese-Zugriff
        </div>
      )}
      <div className="mt-10">
        <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.16em] text-ink-9aada8">
          Bereich
        </p>
        <nav aria-label="Hauptnavigation" className="flex flex-col gap-1.5">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              aria-current={active === id ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium transition-colors ${
                active === id
                  ? "bg-surf-e4f1ed text-ink-1e5549"
                  : "text-ink-71827e hover:bg-surf-eef5f2 hover:text-ink-234f45"
              }`}
            >
              <Icon className="size-[17px]" strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-auto flex flex-col gap-1">
        <ThemeToggle className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-ink-8a9b97 transition-colors hover:bg-surf-eef5f2 hover:text-ink-234f45" />
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-ink-8a9b97 transition-colors hover:bg-surf-eef5f2 hover:text-ink-234f45"
        >
          <LogOut className="size-4" strokeWidth={1.8} />
          Abmelden
        </button>
      </div>
    </aside>
  );
}

export function MobileNav({
  active,
  onNavigate,
}: {
  active: ViewId;
  onNavigate: (id: ViewId) => void;
}) {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line-e3ebe7 bg-surf-ffffff/95 px-2 py-2 backdrop-blur lg:hidden"
    >
      {navItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => onNavigate(id)}
          aria-current={active === id ? "page" : undefined}
          className={`flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium ${
            active === id ? "text-ink-267260" : "text-ink-92a19d"
          }`}
        >
          <Icon className="size-[18px]" />
          {label}
        </button>
      ))}
    </nav>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  saved,
}: {
  eyebrow: string;
  title: string;
  description: string;
  saved?: boolean;
}) {
  return (
    <header className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-ink-579183">
          {eyebrow}
        </p>
        <h1 className="text-[28px] font-semibold tracking-[-0.04em] text-ink-173b34 sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-1 text-[13px] text-ink-81918d">{description}</p>
      </div>
      {saved !== undefined && (
        <div role="status" className="flex items-center gap-2 text-[13px] text-ink-7d908a">
          <div className={`size-2 rounded-full ${saved ? "bg-surf-72b9a4" : "bg-surf-e0b25a"}`} />
          {saved ? "Alles gespeichert" : "Speichert …"}
        </div>
      )}
    </header>
  );
}
