"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signOut } from "next-auth/react";
import { GraduationCap } from "lucide-react";

function LoginRedirect() {
  const params = useSearchParams();
  // Hat Authentik/Auth.js den Login abgelehnt (z.B. Konto nicht in
  // OWNER_EMAIL/READER_EMAILS), NICHT sofort wieder weiterleiten - sonst
  // entsteht eine Endlosschleife zwischen App und Authentik.
  const error = params.get("error");

  useEffect(() => {
    if (error) return;
    signIn("authentik", { callbackUrl: params.get("callbackUrl") ?? "/" });
  }, [params, error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f9f7] px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-[#234f45] text-white shadow-sm">
          <GraduationCap className="size-7" strokeWidth={2.2} />
        </div>
        {error ? (
          <>
            <p className="text-[14px] font-semibold text-[#a3493c]">Kein Zugriff</p>
            <p className="text-[13px] text-[#7c918c]">
              Dieses Konto ist für das Ausbildungstagebuch nicht freigeschaltet. Bitte mit dem
              richtigen Konto anmelden (ggf. vorher bei Authentik abmelden).
            </p>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="rounded-lg bg-[#28594d] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#1d493e]"
            >
              Erneut versuchen
            </button>
          </>
        ) : (
          <p className="text-[13px] text-[#7c918c]">Weiterleitung zum Login …</p>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f5f9f7]" />}>
      <LoginRedirect />
    </Suspense>
  );
}
