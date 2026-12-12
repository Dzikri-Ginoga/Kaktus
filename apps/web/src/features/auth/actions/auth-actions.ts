"use server";

import { AuthError } from "next-auth";
import { signIn, signOut, auth } from "@/lib/auth";
import { Role } from "@prisma/client";
import {
  authenticateWithRole,
  GENERIC_LOGIN_ERROR,
  type LoginResult,
} from "@/features/auth/services/login-service";

export type { LoginResult };

export async function loginAction(input: {
  identifier: string;
  password: string;
  expectedRole?: Role;
}): Promise<LoginResult> {
  try {
    return await authenticateWithRole({
      identifier: input.identifier,
      password: input.password,
      expectedRole: input.expectedRole,
      signInFn: async (identifier, password) => {
        await signIn("credentials", {
          identifier,
          password,
          redirect: false,
        });
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        success: false,
        error:
          error.type === "CredentialsSignin"
            ? GENERIC_LOGIN_ERROR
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
