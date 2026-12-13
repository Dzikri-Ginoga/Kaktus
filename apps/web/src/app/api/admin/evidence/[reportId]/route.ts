import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { readMonitoringPhoto } from "@/lib/supabase-storage";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ reportId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN)
    return new Response("Forbidden", { status: 403 });
  const { reportId } = await params;
  const field = new URL(request.url).searchParams.get("field") ?? "photoUrl";
  if (!["photoUrl", "beforePhotoUrl", "afterPhotoUrl"].includes(field))
    return new Response("Invalid evidence field", { status: 400 });
  const report = await db.monitoringReport.findUnique({
    where: { id: reportId },
    select: {
      photoUrl: true,
      beforePhotoUrl: true,
      afterPhotoUrl: true,
    },
  });
  if (!report) return new Response("Not found", { status: 404 });
  const photoReference =
    report[field as "photoUrl" | "beforePhotoUrl" | "afterPhotoUrl"];
  if (!photoReference) return new Response("Not found", { status: 404 });
  try {
    const file = await readMonitoringPhoto(photoReference);
    return new Response(new Uint8Array(file.body), {
      headers: {
        "Content-Type": file.mimeType,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return new Response("Evidence unavailable", { status: 502 });
  }
}
