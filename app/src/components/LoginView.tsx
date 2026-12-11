"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { GraduationCap } from "lucide-react";
import type { AuthMode } from "@/lib/authMode";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surf-f5f9f7 px-4">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-surf-234f45 text-white shadow-sm">
          <GraduationCap className="size-7" strokeWidth={2.2} aria-hidden="true" />
        </div>
        <h1 className="text-[18px] font-semibold text-ink-173b34">Ausbildungstagebuch</h1>
        {children}
      </div>
    </main>
  );
}

function OidcLogin() {
  const params = useSearchParams();
  // Hat der Provider den Login abgelehnt (z.B. Konto nicht in
  // OWNER_EMAIL/READER_EMAILS), NICHT sofort wieder weiterleiten - sonst
  // entsteht eine Endlosschleife zwischen App und Provider.
  const error = params.get("error");

  useEffect(() => {
    if (error) return;
    void signIn("authentik", { callbackUrl: params.get("callbackUrl") ?? "/" });
  }, [params, error]);

  return (
    <Shell>
      {error ? (
        <>
          <p className="text-[14px] font-semibold text-ink-a3493c" role="alert">
            Kein Zugriff
          </p>
          <p className="text-[13px] text-ink-7c918c">
            Dieses Konto ist für das Ausbildungstagebuch nicht freigeschaltet. Bitte mit dem
            richtigen Konto anmelden (ggf. vorher beim Single-Sign-on-Anbieter abmelden).
          </p>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="rounded-lg bg-surf-28594d px-4 py-2 text-[13px] font-semibold text-white hover:bg-surf-1d493e"
          >
            Erneut versuchen
          </button>
        </>
      ) : (
        <p className="text-[13px] text-ink-7c918c">Weiterleitung zum Login …</p>
      )}
    </Shell>
  );
}

function LocalLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", { email, password, redirect: false });
    setBusy(false);
    if (!res || res.error) {
      setError(
        "E-Mail oder Passwort stimmt nicht – oder zu viele Fehlversuche. Bitte später erneut versuchen.",
      );
      return;
    }
    router.replace(params.get("callbackUrl") ?? "/");
    router.refresh();
  }

  const field =
    "h-11 w-full rounded-lg border border-line-e2ebe7 bg-surf-ffffff px-3 text-[14px] text-ink-31554c outline-none focus:border-line-75ae9f focus:ring-2 focus:ring-line-dcede8";

  return (
    <Shell>
      <form onSubmit={handleSubmit} className="flex w-full flex-col gap-3 text-left">
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-638078">
          E-Mail
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-638078">
          Passwort
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
        </label>
        {error && (
          <p className="text-[13px] text-ink-a3493c" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="mt-1 h-11 rounded-lg bg-surf-28594d text-[13px] font-semibold text-white hover:bg-surf-1d493e disabled:opacity-60"
        >
          {busy ? "Anmelden …" : "Anmelden"}
        </button>
      </form>
    </Shell>
  );
}

export function LoginView({ mode }: { mode: AuthMode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-surf-f5f9f7" />}>
      {mode === "oidc" ? <OidcLogin /> : <LocalLogin />}
    </Suspense>
  );
}
