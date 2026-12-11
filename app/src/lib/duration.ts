/**
 * Wandelt flexible Dauer-Eingaben ("1 Std 30 Min", "45 Min", "2,5", "2")
 * in Dezimalstunden um, wie sie in der NocoDB-Spalte "Stunden" gespeichert
 * werden. Grosszuegig beim Parsen, damit Azubis nicht auf ein starres
 * Format achten muessen.
 */
export function parseDuration(input: string): number {
  const text = input.trim().toLowerCase();
  if (!text) return 0;

  // Reines Dezimalstunden-Format: "2,5" oder "2.5" oder "2"
  const plainDecimal = text.match(/^(\d+(?:[.,]\d+)?)$/);
  if (plainDecimal) {
    return parseFloat(plainDecimal[1].replace(",", "."));
  }

  let totalMinutes = 0;
  const hoursMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:std|stunden|h)\b/);
  if (hoursMatch) {
    totalMinutes += parseFloat(hoursMatch[1].replace(",", ".")) * 60;
  }
  const minutesMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:min|minuten|m)\b/);
  if (minutesMatch) {
    totalMinutes += parseFloat(minutesMatch[1].replace(",", "."));
  }

  if (!hoursMatch && !minutesMatch) return 0;

  return Math.round((totalMinutes / 60) * 100) / 100;
}

/** Formatiert Dezimalstunden als "1 Std 30 Min" / "45 Min" / "2 Std" fuer die Anzeige. */
export function formatDuration(decimalHours: number): string {
  if (!decimalHours) return "";
  const totalMinutes = Math.round(decimalHours * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) return `${hours} Std ${minutes} Min`;
  if (hours > 0) return `${hours} Std`;
  return `${minutes} Min`;
}
