"use server";

import { AuthError } from "next-auth";
import { signIn, signOut, auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { Role } from "@prisma/client";

export type LoginResult =
  { success: true; role: Role } | { success: false; error: string };

export async function loginAction(input: {
  identifier: string;
  password: string;
}): Promise<LoginResult> {
  try {
    const identifier = input.identifier.trim();
    const isEmail = identifier.includes("@");
    await signIn("credentials", {
      identifier,
      password: input.password,
      redirect: false,
    });
    const user = await db.user.findFirst({
      where: {
        OR: isEmail
          ? [
              {
                email: {
                  equals: identifier.toLowerCase(),
                  mode: "insensitive",
                },
              },
            ]
          : [{ phone: identifier }],
        isActive: true,
      },
      select: { role: true },
    });
    if (!user) {
      return {
        success: false,
        error: "Nomor WhatsApp / email atau kata sandi salah.",
      };
    }
    return { success: true, role: user.role };
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        success: false,
        error:
          error.type === "CredentialsSignin"
            ? "Nomor WhatsApp / email atau kata sandi salah."
            : "Gagal masuk. Silakan coba lagi.",
      };
    }
    throw error;
  }
}

export async function getAuthenticatedRole(): Promise<Role | null> {
  const session = await auth();
  return session?.user?.role ?? null;
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
