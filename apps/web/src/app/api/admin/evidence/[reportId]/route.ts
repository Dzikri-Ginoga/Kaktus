import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { readMonitoringPhoto } from "@/lib/google-drive";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ reportId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== Role.ADMIN)
    return new Response("Forbidden", { status: 403 });
  const { reportId } = await params;
  const report = await db.monitoringReport.findUnique({
    where: { id: reportId },
    select: { photoUrl: true },
  });
  if (!report?.photoUrl) return new Response("Not found", { status: 404 });
  try {
    const file = await readMonitoringPhoto(report.photoUrl);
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
