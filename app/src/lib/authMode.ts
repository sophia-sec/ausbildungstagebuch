/**
 * Anmeldeverfahren der App.
 *  - "local": E-Mail + Passwort aus der .env (OWNER_PASSWORD / READER_PASSWORD), ideal für Einzelnutzer
 *  - "oidc":  Single Sign-on über einen OpenID-Connect-Provider (Authentik)
 *
 * AUTH_MODE legt das explizit fest. Ohne Angabe wird "oidc" verwendet, sobald
 * AUTH_AUTHENTIK_ISSUER gesetzt ist (so laufen bestehende Installationen
 * unverändert weiter), sonst "local".
 */
export type AuthMode = "local" | "oidc";

export function authMode(env: NodeJS.ProcessEnv = process.env): AuthMode {
  const explicit = env.AUTH_MODE?.trim().toLowerCase();
  if (explicit === "local" || explicit === "oidc") return explicit;
  return env.AUTH_AUTHENTIK_ISSUER?.trim() ? "oidc" : "local";
}
