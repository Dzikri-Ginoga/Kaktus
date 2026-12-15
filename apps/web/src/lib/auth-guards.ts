import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { getDefaultRedirectForRole } from "@/lib/auth.config";

export type AuthenticatedSession = Session & {
  user: Session["user"] & {
    id: string;
    role: Role;
  };
};

export async function requirePageRole(
  allowedRoles: Role[],
  loginPath = "/login",
): Promise<AuthenticatedSession> {
  const session = await auth();
  if (!session?.user?.id) {
    redirect(loginPath);
  }
  if (!allowedRoles.includes(session.user.role)) {
    redirect(getDefaultRedirectForRole(session.user.role));
  }
  return session as AuthenticatedSession;
}

export async function requireActionRole(
  allowedRoles: Role[],
): Promise<AuthenticatedSession> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
  }
  if (!allowedRoles.includes(session.user.role)) {
    throw new Error("Anda tidak memiliki akses untuk tindakan ini.");
  }
  return session as AuthenticatedSession;
}

export async function requireApiRole(
  allowedRoles: Role[],
): Promise<
  | { ok: true; session: AuthenticatedSession }
  | { ok: false; response: NextResponse }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(session.user.role)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { ok: true, session: session as AuthenticatedSession };
}
