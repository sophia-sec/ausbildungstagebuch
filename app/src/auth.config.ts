import { NextResponse } from "next/server";
import type { NextAuthConfig } from "next-auth";

/**
 * Edge-taugliche Auth.js-Konfiguration (Middleware läuft im Edge-Runtime, daher
 * hier keine Node-Module). Die Provider werden in auth.ts ergänzt.
 */

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isSameOrigin(request: Request & { nextUrl: URL }): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // kein Browser-Cross-Site-Request (z.B. curl/Automatisierung)
  const allowed = new Set([request.nextUrl.origin]);
  try {
    if (process.env.AUTH_URL) allowed.add(new URL(process.env.AUTH_URL).origin);
  } catch {
    // ungültige AUTH_URL -> nur die Origin der Anfrage selbst zulassen
  }
  return allowed.has(origin);
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").toLowerCase().trim();
}

export function ownerEmail(): string {
  return normalizeEmail(process.env.OWNER_EMAIL);
}

/** READER_EMAILS: kommagetrennte Liste (z. B. Ausbilder/in), die mitlesen und freigeben darf. */
export function readerEmails(): string[] {
  return (process.env.READER_EMAILS ?? "").split(",").map(normalizeEmail).filter(Boolean);
}

export const authConfig = {
  providers: [],
  pages: {
    signIn: "/login",
    // Fehler (z.B. abgelehntes Konto) auf der Login-Seite anzeigen.
    error: "/login",
  },
  callbacks: {
    authorized: ({ auth, request }) => {
      // Schutz gegen Cross-Site-Request-Forgery: ändernde Anfragen müssen
      // von der eigenen Domain kommen (Browser senden "Origin" immer mit).
      if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request)) {
        return NextResponse.json(
          { error: "Anfrage von fremder Seite abgelehnt." },
          { status: 403 },
        );
      }
      const allowed = !!auth?.user && (auth.user.isOwner || auth.user.isReader);
      // API-Aufrufe bekommen ein klares 401 statt einer Weiterleitung auf die
      // Login-Seite (sonst scheitert im Browser res.json() mit kryptischem Fehler).
      if (!allowed && request.nextUrl.pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: "Sitzung abgelaufen – bitte Seite neu laden." },
          { status: 401 },
        );
      }
      return allowed;
    },

    // Einloggen dürfen NUR der Owner (OWNER_EMAIL) und die Adressen aus
    // READER_EMAILS - alle anderen Konten werden abgewiesen, auch wenn
    // READER_EMAILS leer ist.
    signIn({ user }) {
      const owner = ownerEmail();
      if (!owner) {
        console.error(
          "[auth] OWNER_EMAIL ist nicht gesetzt - Login für alle gesperrt. Bitte in .env eintragen.",
        );
        return false;
      }
      const email = normalizeEmail(user.email);
      return !!email && (email === owner || readerEmails().includes(email));
    },

    async jwt({ token }) {
      const email = normalizeEmail(token.email);
      const owner = ownerEmail();
      token.isOwner = !!owner && email === owner;
      token.isReader = !!email && readerEmails().includes(email);
      return token;
    },

    async session({ session, token }) {
      session.user.isOwner = Boolean(token.isOwner);
      session.user.isReader = Boolean(token.isReader);
      return session;
    },
  },
} satisfies NextAuthConfig;
