"use client";

import { type OpenDay } from "@/lib/luecken";
import { fmtDayShort } from "@/lib/dates";

/* ------------------------------------------------------------------ */
/* Offene Tage (Luecken seit Ausbildungsbeginn)                        */
/* ------------------------------------------------------------------ */

export function GapsPanel({
  open,
  onJumpToDay,
}: {
  open: OpenDay[];
  onJumpToDay: (date: string) => void;
}) {
  if (open.length === 0) return null;

  const shown = open.slice(0, 40);
  const hiddenCount = open.length - shown.length;

  return (
    <section className="mb-5 rounded-2xl border border-line-f0d9c2 bg-surf-fffaf3 p-4">
      <p className="text-[13px] font-semibold text-ink-a3703c">
        {open.length} offene{open.length === 1 ? "r" : ""} Werktag{open.length === 1 ? "" : "e"} bis
        gestern
      </p>
      <p className="mt-1 text-xs text-ink-a38a6d">
        Werktage (Mo–Fr, ohne gesetzliche Feiertage deines Bundeslands) ohne Eintrag oder mit
        Tätigkeiten ohne Dauer. Zum Nachtragen anklicken.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {shown.map((d) => (
          <button
            key={d.date}
            onClick={() => onJumpToDay(d.date)}
            title={d.status === "fehlt" ? "Kein Eintrag" : "Tätigkeit ohne Dauer"}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium hover:bg-surf-fdf3ea ${
              d.status === "fehlt"
                ? "border-line-f0d9c2 bg-surf-ffffff text-ink-a3703c"
                : "border-dashed border-line-e3c9a6 bg-surf-fffdf9 text-ink-b38a57"
            }`}
          >
            {fmtDayShort(d.date)}
            {d.status === "ohneDauer" ? " · Dauer" : ""}
          </button>
        ))}
      </div>
      {hiddenCount > 0 && (
        <p className="mt-2 text-xs text-ink-b3987a">
          + {hiddenCount} weitere offene Tage – nach dem Nachtragen erscheinen sie hier.
        </p>
      )}
    </section>
  );
}
