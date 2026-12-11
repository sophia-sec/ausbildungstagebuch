import { createHash, timingSafeEqual } from "crypto";
import { normalizeEmail, ownerEmail, readerEmails } from "@/auth.config";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Zeitangriffssicherer Passwortvergleich (über SHA-256, damit die Längen gleich sind). */
export function passwordMatches(input: string, expected: string): boolean {
  if (!expected) return false;
  return timingSafeEqual(digest(input), digest(expected));
}

/** Prüft E-Mail + Passwort gegen OWNER_* bzw. READER_*; liefert die E-Mail bei Erfolg. */
export function verifyLocalLogin(emailInput: string, password: string): string | null {
  const email = normalizeEmail(emailInput);
  if (!email) return null;
  if (email === ownerEmail()) {
    return passwordMatches(password, process.env.OWNER_PASSWORD ?? "") ? email : null;
  }
  if (readerEmails().includes(email)) {
    return passwordMatches(password, process.env.READER_PASSWORD ?? "") ? email : null;
  }
  return null;
}
