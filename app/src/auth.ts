import NextAuth from "next-auth";
import Authentik from "next-auth/providers/authentik";
import { NextResponse, type NextRequest } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // kein Browser-Cross-Site-Request (z.B. curl/n8n)
  const allowed = new Set([request.nextUrl.origin]);
  try {
    if (process.env.AUTH_URL) allowed.add(new URL(process.env.AUTH_URL).origin);
  } catch {
    // ungueltige AUTH_URL -> nur die Origin der Anfrage selbst zulassen
  }
  return allowed.has(origin);
}

function normalize(email: string | null | undefined): string {
  return (email ?? "").toLowerCase().trim();
}

function ownerEmail(): string {
  return normalize(process.env.OWNER_EMAIL);
}

/** READER_EMAILS: kommagetrennte Liste (z. B. Ausbilder/in), die mitlesen und freigeben darf. */
function readerEmails(): string[] {
  return (process.env.READER_EMAILS ?? "").split(",").map(normalize).filter(Boolean);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Authentik],
  pages: {
    signIn: "/login",
    // Fehler (z.B. abgelehntes Konto) auf der Login-Seite anzeigen.
    error: "/login",
  },
  callbacks: {
    authorized: ({ auth, request }) => {
      // Schutz gegen Cross-Site-Request-Forgery: aendernde Anfragen muessen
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

    // Einloggen duerfen NUR der Owner (OWNER_EMAIL) und die Adressen aus
    // READER_EMAILS - alle anderen Authentik-Konten werden abgewiesen, auch
    // wenn READER_EMAILS leer ist (vorher durfte dann jedes Konto mitlesen).
    signIn({ user }) {
      const owner = ownerEmail();
      if (!owner) {
        console.error(
          "[auth] OWNER_EMAIL ist nicht gesetzt - Login fuer alle gesperrt. Bitte in .env eintragen.",
        );
        return false;
      }
      const email = normalize(user.email);
      return !!email && (email === owner || readerEmails().includes(email));
    },

    async jwt({ token }) {
      const email = normalize(token.email);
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
});
