export { auth as middleware } from "@/auth";

export const config = {
  // Alles ausser: Auth.js-eigene Routen, den n8n-PDF-Endpunkt (hat seine
  // eigene Basic-Auth-Pruefung, siehe api/weekly/pdf/route.ts), die
  // Login-Seite selbst und statische Assets. Die Ausnahmen sind bewusst
  // exakt (mit "/" bzw. "$"), damit z.B. "/login-irgendwas" oder
  // "/api/weekly/pdfx" NICHT versehentlich ungeschuetzt bleiben.
  matcher: [
    "/((?!api/auth/|api/weekly/pdf$|login$|_next/static/|_next/image/|favicon\\.ico$).*)",
  ],
};
