import { NextResponse } from "next/server";
import { auth } from "@/auth";

export async function requireOwner(): Promise<NextResponse | null> {
  const session = await auth();
  if (!session?.user?.isOwner) {
    return NextResponse.json(
      { error: "Nur-Lese-Zugriff: Du hast keine Berechtigung, Änderungen vorzunehmen." },
      { status: 403 },
    );
  }
  return null;
}

/** Owner oder eingetragene/r Leser/in (READER_EMAILS), z. B. fuer Wochen-Freigaben. */
export async function requireOwnerOrReader(): Promise<NextResponse | null> {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  }
  if (!session.user.isOwner && !session.user.isReader) {
    return NextResponse.json(
      { error: "Keine Berechtigung. Zugriff haben nur OWNER_EMAIL und Konten aus READER_EMAILS." },
      { status: 403 },
    );
  }
  return null;
}
