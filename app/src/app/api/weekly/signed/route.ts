import { NextRequest, NextResponse } from "next/server";
import { requireOwner, requireOwnerOrReader } from "@/lib/authz";
import { hasSignedPdf, readSignedPdf, saveSignedPdf } from "@/lib/signedStorage";
import { setReview } from "@/lib/weeklyReview";
import { notifyReviewChange } from "@/lib/notify";
import { badRequest, serverError, weekMondayFromRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  const weekMonday = weekMondayFromRequest(req);
  if (!weekMonday) return badRequest("Ungültiges Datum.");
  const download = req.nextUrl.searchParams.get("download") === "1";

  if (download) {
    const pdf = await readSignedPdf(weekMonday);
    if (!pdf) {
      return NextResponse.json(
        { error: "Keine unterschriebene Version vorhanden." },
        {
          status: 404,
        },
      );
    }
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Ausbildungsnachweis_${weekMonday}_unterschrieben.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const signed = await hasSignedPdf(weekMonday);
  return NextResponse.json({ signed, weekMonday });
}

/** Upload der unterschriebenen Version. Nur der Owner (wie in der Oberflaeche). */
export async function POST(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const weekMonday = weekMondayFromRequest(req);
    if (!weekMonday) return badRequest("Ungültiges Datum.");

    const length = Number(req.headers.get("content-length") ?? 0);
    if (length > MAX_UPLOAD_BYTES + 64 * 1024) {
      return badRequest("Datei ist zu groß (max. 15 MB).");
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return badRequest("Keine Datei erhalten.");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return badRequest("Datei ist zu groß (max. 15 MB).");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    // Inhalt pruefen statt dem vom Browser gemeldeten Typ zu vertrauen:
    // Jede PDF-Datei beginnt mit "%PDF-".
    if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
      return badRequest("Nur PDF-Dateien werden akzeptiert.");
    }
    await saveSignedPdf(weekMonday, buffer);

    const review = await setReview(weekMonday, "freigegeben", "");
    void notifyReviewChange(weekMonday, "freigegeben", "");

    return NextResponse.json({ ok: true, weekMonday, review });
  } catch (err) {
    return serverError(err);
  }
}
