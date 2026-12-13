"use server";

import { AuthError } from "next-auth";
import { signIn, signOut, auth } from "@/lib/auth";
import { Role } from "@prisma/client";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { normalizePhoneForRateLimit } from "@/lib/phone";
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
  const clientIp = await getClientIp();

  const rateLimitIp = await checkRateLimit(clientIp, {
    action: "login:ip",
    windowMs: 15 * 60 * 1000,
    maxAttempts: 20,
  });
  if (!rateLimitIp.allowed) {
    return {
      success: false,
      error:
        "Terlalu banyak percobaan login dari IP ini. Silakan coba lagi nanti.",
    };
  }

  const identifier = input.identifier.trim();
  const rateLimitIdentity = await checkRateLimit(
    identifier.includes("@")
      ? identifier.toLowerCase()
      : normalizePhoneForRateLimit(identifier),
    {
      action: "login:identity",
      windowMs: 15 * 60 * 1000,
      maxAttempts: 5,
    },
  );
  if (!rateLimitIdentity.allowed) {
    return {
      success: false,
      error: "Terlalu banyak percobaan login. Silakan coba lagi nanti.",
    };
  }

  try {
    return await authenticateWithRole({
      identifier,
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
