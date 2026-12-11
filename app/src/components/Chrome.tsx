"use client";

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
      <div className="flex size-10 items-center justify-center rounded-xl bg-[#234f45] text-[15px] font-semibold text-white shadow-sm">
        {initial || <GraduationCap className="size-5" strokeWidth={2.2} />}
      </div>
      <div>
        <p className="text-[15px] font-semibold tracking-[-0.02em] text-[#173b34]">
          {name ? name : "Ausbildungsnachweis"}
        </p>
        <p className="text-[11px] text-[#7c918c]">Ausbildungsnachweis</p>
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
    <aside className="hidden w-[252px] shrink-0 flex-col border-r border-[#e3ebe7] bg-[#f8fbfa] px-5 py-6 lg:flex">
      <Logo name={name} />
      {!isOwner && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#fff6df] px-3 py-2 text-[10px] font-semibold text-[#a3703c]">
          <Eye className="size-3.5" />
          Nur-Lese-Zugriff
        </div>
      )}
      <div className="mt-10">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9aada8]">
          Bereich
        </p>
        <nav className="flex flex-col gap-1.5">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[13px] font-medium transition-colors ${
                active === id
                  ? "bg-[#e4f1ed] text-[#1e5549]"
                  : "text-[#71827e] hover:bg-[#eef5f2] hover:text-[#234f45]"
              }`}
            >
              <Icon className="size-[17px]" strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </nav>
      </div>
      <div className="mt-auto flex flex-col gap-3">
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium text-[#8a9b97] transition-colors hover:bg-[#eef5f2] hover:text-[#234f45]"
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
    <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-[#e3ebe7] bg-white/95 px-2 py-2 backdrop-blur lg:hidden">
      {navItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => onNavigate(id)}
          className={`flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium ${
            active === id ? "text-[#267260]" : "text-[#92a19d]"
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
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#579183]">
          {eyebrow}
        </p>
        <h1 className="text-[28px] font-semibold tracking-[-0.04em] text-[#173b34] sm:text-[32px]">
          {title}
        </h1>
        <p className="mt-1 text-[13px] text-[#81918d]">{description}</p>
      </div>
      {saved !== undefined && (
        <div className="flex items-center gap-2 text-[12px] text-[#7d908a]">
          <div className={`size-2 rounded-full ${saved ? "bg-[#72b9a4]" : "bg-[#e0b25a]"}`} />
          {saved ? "Alles gespeichert" : "Speichert …"}
        </div>
      )}
    </header>
  );
}
