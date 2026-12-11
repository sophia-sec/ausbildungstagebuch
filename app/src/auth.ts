import { createHash, timingSafeEqual } from "node:crypto";
import NextAuth from "next-auth";
import Authentik from "next-auth/providers/authentik";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { authConfig, normalizeEmail, ownerEmail, readerEmails } from "@/auth.config";
import { authMode } from "@/lib/authMode";
import { clientKey, isBlocked, recordFailure } from "@/lib/rateLimit";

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

function buildProviders(): Provider[] {
  if (authMode() === "oidc") return [Authentik];
  return [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize(credentials, request) {
        const key = `login:${clientKey(request.headers)}`;
        if (isBlocked(key, 8) || isBlocked("login:global", 100)) return null;
        const email = verifyLocalLogin(
          String(credentials?.email ?? ""),
          String(credentials?.password ?? ""),
        );
        if (!email) {
          recordFailure(key);
          recordFailure("login:global");
          return null;
        }
        return { id: email, email, name: email };
      },
    }),
  ];
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: buildProviders(),
  session: { strategy: "jwt" },
});
