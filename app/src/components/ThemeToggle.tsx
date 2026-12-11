"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/** Wechselt zwischen hellem und dunklem Farbschema und merkt sich die Wahl im Browser. */
export function ThemeToggle({
  className = "",
  iconOnly = false,
}: {
  className?: string;
  iconOnly?: boolean;
}) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Speicher nicht verfügbar (z. B. privater Modus): Wahl gilt nur für diese Sitzung.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? "Helles Farbschema verwenden" : "Dunkles Farbschema verwenden"}
      className={className}
    >
      {dark ? (
        <Sun className="size-4" strokeWidth={1.8} aria-hidden="true" />
      ) : (
        <Moon className="size-4" strokeWidth={1.8} aria-hidden="true" />
      )}
      {!iconOnly && (dark ? "Helles Design" : "Dunkles Design")}
    </button>
  );
}
