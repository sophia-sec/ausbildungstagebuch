/**
 * Sehr einfache Bremse gegen Passwort-Raten (pro Serverprozess, im Speicher).
 * Nach `max` Fehlversuchen innerhalb von `windowMs` wird die Quelle bis zum
 * Ablauf des Fensters gesperrt.
 */

interface Bucket {
  failures: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function isBlocked(key: string, max = 10): boolean {
  const b = buckets.get(key);
  if (!b) return false;
  if (Date.now() > b.resetAt) {
    buckets.delete(key);
    return false;
  }
  return b.failures >= max;
}

export function recordFailure(key: string, windowMs = 15 * 60_000): void {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) {
    buckets.set(key, { failures: 1, resetAt: now + windowMs });
  } else {
    b.failures += 1;
  }
  // Speicher begrenzen: abgelaufene Eintraege gelegentlich aufraeumen.
  if (buckets.size > 1000) {
    for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
  }
}

export function clientKey(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headers.get("x-real-ip") ??
    "unbekannt"
  );
}
