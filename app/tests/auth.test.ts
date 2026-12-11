import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { authMode } from "@/lib/authMode";
import { passwordMatches, verifyLocalLogin } from "@/lib/localLogin";

describe("authMode", () => {
  it("nutzt AUTH_MODE, wenn gesetzt", () => {
    expect(authMode({ AUTH_MODE: "local", AUTH_AUTHENTIK_ISSUER: "https://sso" } as never)).toBe(
      "local",
    );
    expect(authMode({ AUTH_MODE: "OIDC" } as never)).toBe("oidc");
  });
  it("erkennt bestehende SSO-Installationen am Issuer", () => {
    expect(authMode({ AUTH_AUTHENTIK_ISSUER: "https://sso/application/o/x" } as never)).toBe(
      "oidc",
    );
    expect(authMode({} as never)).toBe("local");
  });
});

describe("lokaler Login", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.OWNER_EMAIL = "Owner@Example.org";
    process.env.OWNER_PASSWORD = "geheim-1";
    process.env.READER_EMAILS = "ausbilder@example.org, zweite@example.org";
    process.env.READER_PASSWORD = "lesen-2";
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("vergleicht Passwörter ohne Längenleck", () => {
    expect(passwordMatches("a", "a")).toBe(true);
    expect(passwordMatches("a", "ab")).toBe(false);
    expect(passwordMatches("a", "")).toBe(false);
  });

  it("lässt den Besitzer mit seinem Passwort ein (E-Mail unabhängig von Groß-/Kleinschreibung)", () => {
    expect(verifyLocalLogin("owner@example.org", "geheim-1")).toBe("owner@example.org");
    expect(verifyLocalLogin("owner@example.org", "falsch")).toBeNull();
  });

  it("lässt Leser nur mit dem Leser-Passwort ein", () => {
    expect(verifyLocalLogin("ausbilder@example.org", "lesen-2")).toBe("ausbilder@example.org");
    expect(verifyLocalLogin("ausbilder@example.org", "geheim-1")).toBeNull();
  });

  it("weist Unbekannte und leere Passwörter ab", () => {
    expect(verifyLocalLogin("fremd@example.org", "geheim-1")).toBeNull();
    process.env.OWNER_PASSWORD = "";
    expect(verifyLocalLogin("owner@example.org", "")).toBeNull();
  });
});
