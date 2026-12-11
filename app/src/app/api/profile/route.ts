import { NextRequest, NextResponse } from "next/server";
import { isRegion } from "@/lib/holidays";
import { getProfile, saveProfile, type Profile } from "@/lib/profile";
import { requireOwner, requireOwnerOrReader } from "@/lib/authz";
import { badRequest, isIsoDate, serverError, shortText } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  const profile = await getProfile();
  return NextResponse.json({ profile });
}

export async function PUT(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return badRequest();

    const current = await getProfile();
    const text = (key: string, fallback: string) => {
      if (!(key in body)) return fallback;
      const t = shortText(body[key]);
      if (t === null) throw new RangeError(`Feld '${key}' muss Text mit max. 200 Zeichen sein.`);
      return t;
    };

    const jahr = text("ausbildungsjahr", current.ausbildungsjahr);
    if (!["1", "2", "3", "4"].includes(jahr)) return badRequest("Ausbildungsjahr muss 1–4 sein.");

    const beginn = body.ausbildungsbeginn;
    if (beginn !== undefined && beginn !== "" && !isIsoDate(beginn)) {
      return badRequest("Ungültiger Ausbildungsbeginn (erwartet JJJJ-MM-TT).");
    }

    const stunden = body.wochenstunden;
    if (
      stunden !== undefined &&
      (typeof stunden !== "number" || !Number.isFinite(stunden) || stunden < 1 || stunden > 60)
    ) {
      return badRequest("Wochenstunden müssen zwischen 1 und 60 liegen.");
    }

    const bundesland = body.bundesland;
    if (bundesland !== undefined && !isRegion(bundesland)) {
      return badRequest("Ungültiges Bundesland (erwartet Kürzel wie BB, BE, NW).");
    }

    const updated: Profile = {
      ...current,
      traineeName: text("traineeName", current.traineeName),
      traineeBeruf: text("traineeBeruf", current.traineeBeruf),
      companyName: text("companyName", current.companyName),
      ausbildungsjahr: jahr,
      ausbildungsbeginn: typeof beginn === "string" ? beginn : current.ausbildungsbeginn,
      wochenstunden: typeof stunden === "number" ? stunden : current.wochenstunden,
      bundesland: isRegion(bundesland) ? bundesland : current.bundesland,
    };
    await saveProfile(updated);
    return NextResponse.json({ profile: updated });
  } catch (err) {
    if (err instanceof RangeError) return badRequest(err.message);
    return serverError(err);
  }
}
