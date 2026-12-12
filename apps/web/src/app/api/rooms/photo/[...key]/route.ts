import { NextRequest, NextResponse } from "next/server";
import { readRoomPhoto, validateRoomPhotoPath } from "@/lib/room-photo-storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> },
) {
  const { key } = await context.params;
  const objectKey = validateRoomPhotoPath(key);
  if (!objectKey) {
    return NextResponse.json(
      { error: "Akses foto ditolak atau path tidak valid." },
      { status: 403 },
    );
  }

  try {
    const { mimeType, body } = await readRoomPhoto(objectKey);
    return new NextResponse(new Uint8Array(body), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Foto tidak ditemukan." },
      { status: 404 },
    );
  }
}
