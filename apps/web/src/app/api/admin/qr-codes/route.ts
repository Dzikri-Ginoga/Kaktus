import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { generateQrPng } from "@/lib/qr-generator";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN) {
    return new Response("Forbidden", { status: 403 });
  }

  const url = new URL(request.url);
  const roomId = url.searchParams.get("roomId");
  if (!roomId) {
    return new Response("roomId required", { status: 400 });
  }

  const room = await db.room.findUnique({
    where: { id: roomId },
    select: { name: true, qrToken: true },
  });

  if (!room) {
    return new Response("Room not found", { status: 404 });
  }

  try {
    const png = await generateQrPng(room.qrToken);
    return new Response(png as unknown as BodyInit, {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="qr-${room.name}.png"`,
      },
    });
  } catch (error) {
    console.error("QR generation failed:", error);
    return new Response("QR generation failed", { status: 500 });
  }
}
