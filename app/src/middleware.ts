import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  // Alles ausser: Auth.js-eigene Routen, den PDF-Endpunkt für Automatisierungen
  // (hat seine eigene Basic-Auth-Prüfung, siehe api/weekly/pdf/route.ts), die
  // Login-Seite selbst, den Health-Check und statische Assets. Die Ausnahmen sind
  // bewusst exakt (mit "/" bzw. "$"), damit z.B. "/login-irgendwas" oder
  // "/api/weekly/pdfx" NICHT versehentlich ungeschützt bleiben.
  matcher: [
    "/((?!api/auth/|api/weekly/pdf$|api/health$|login$|_next/static/|_next/image/|favicon\\.ico$).*)",
  ],
};
