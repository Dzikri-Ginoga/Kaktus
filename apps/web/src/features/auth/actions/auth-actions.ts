"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { Role } from "@prisma/client";

export type LoginResult =
  { success: true; role: Role } | { success: false; error: string };

export async function loginAction(input: {
  identifier: string;
  password: string;
}): Promise<LoginResult> {
  try {
    await signIn("credentials", {
      identifier: input.identifier,
      password: input.password,
      redirect: false,
    });

    const user = await db.user.findFirst({
      where: {
        OR: [{ email: input.identifier }, { phone: input.identifier }],
        isActive: true,
      },
      select: { role: true },
    });

    return { success: true, role: user?.role ?? Role.MEMBER };
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.type === "CredentialsSignin") {
        return {
          success: false,
          error: "Nomor WhatsApp / email atau kata sandi salah.",
        };
      }
      return { success: false, error: "Gagal masuk. Silakan coba lagi." };
    }
    throw error;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
