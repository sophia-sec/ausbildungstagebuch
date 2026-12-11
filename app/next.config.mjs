/** @type {import('next').NextConfig} */

// Sicherheits-Header fuer alle Antworten. Bewusst ohne strenge
// script-src-CSP (Next.js nutzt Inline-Skripte); die wichtigsten Schutz-
// mechanismen (kein Einbetten in fremde Seiten, kein MIME-Sniffing, keine
// Referrer an Dritte) sind trotzdem aktiv.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Die App nutzt keine next/image-Bilder -> Bildoptimierer abschalten
  // (in der Vergangenheit mehrfach Quelle von Sicherheitsluecken).
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
