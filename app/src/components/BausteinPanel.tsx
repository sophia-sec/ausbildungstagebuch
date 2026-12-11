"use client";

import { useState } from "react";
import { FISI_BAUSTEINE } from "@/lib/textbausteine";
import { X as CloseIcon } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Tagesansicht                                                        */
/* ------------------------------------------------------------------ */

// Auswahl-Panel fuer Textbausteine (vorgefertigte FiSi-Bausteine + eigene).
export function BausteinPanel({
  custom,
  onPick,
  onDeleteCustom,
  onClose,
}: {
  custom: string[];
  onPick: (text: string) => void;
  onDeleteCustom: (text: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("Alle");
  const q = query.trim().toLowerCase();
  const match = (t: string) => !q || t.toLowerCase().includes(q);
  const customShown = cat === "Alle" || cat === "Eigene" ? custom.filter(match) : [];
  const groups = FISI_BAUSTEINE.filter((g) => cat === "Alle" || g.kategorie === cat)
    .map((g) => ({ kategorie: g.kategorie, items: g.items.filter(match) }))
    .filter((g) => g.items.length > 0);
  const chips = [
    "Alle",
    ...(custom.length > 0 ? ["Eigene"] : []),
    ...FISI_BAUSTEINE.map((g) => g.kategorie),
  ];

  return (
    <div className="mt-3 w-full basis-full rounded-xl border border-line-dfeae5 bg-surf-fbfdfc p-3">
      <div className="flex items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Textbaustein suchen …"
          className="h-9 flex-1 rounded-lg border border-line-e4ece9 bg-surf-ffffff px-3 text-[13px] text-ink-31554c outline-none focus:border-line-75ae9f"
        />
        <button
          aria-label="Textbausteine schließen"
          onClick={onClose}
          className="flex size-9 items-center justify-center rounded-lg text-ink-9fb5ae hover:bg-surf-e8f4f0 hover:text-ink-2d7769"
        >
          <CloseIcon className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
              cat === c
                ? "bg-surf-234f45 text-white"
                : "bg-surf-edf3f0 text-ink-5f7e75 hover:bg-surf-e2efe9"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="mt-3 max-h-72 overflow-y-auto pr-1">
        {customShown.length > 0 && (
          <div className="mb-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-9aaaa5">
              Eigene
            </p>
            {customShown.map((t) => (
              <div key={t} className="flex items-start gap-1">
                <button
                  onClick={() => onPick(t)}
                  className="flex-1 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-ink-31554c hover:bg-surf-edf7f3"
                >
                  {t}
                </button>
                <button
                  aria-label="Eigenen Textbaustein löschen"
                  title="Löschen"
                  onClick={() => onDeleteCustom(t)}
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-b4c0bc hover:bg-surf-fff2f1 hover:text-ink-c47770"
                >
                  <CloseIcon className="size-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {groups.map((g) => (
          <div key={g.kategorie} className="mb-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-[0.12em] text-ink-9aaaa5">
              {g.kategorie}
            </p>
            {g.items.map((t) => (
              <button
                key={t}
                onClick={() => onPick(t)}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] text-ink-31554c hover:bg-surf-edf7f3"
              >
                {t}
              </button>
            ))}
          </div>
        ))}
        {customShown.length === 0 && groups.length === 0 && (
          <p className="text-[13px] text-ink-93a19d">Kein Textbaustein gefunden.</p>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-a0ada9">
        Ein Klick legt eine neue Tätigkeit an. Bitte den Text an das anpassen, was du wirklich
        gemacht hast.
      </p>
    </div>
  );
}

// Immer sichtbare Leiste: wie viele Werktage seit Ausbildungsbeginn noch
// offen sind - mit EINEM Klick zum naechsten offenen Tag.
