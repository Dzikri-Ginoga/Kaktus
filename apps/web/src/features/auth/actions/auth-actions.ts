"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { Role } from "@prisma/client";
import { auth, signIn, signOut } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPhoneLookupCandidates } from "@/lib/phone";
import {
  resolvePostLoginRedirect,
  sanitizeCallbackUrl,
} from "@/lib/auth.config";
import { GENERIC_LOGIN_ERROR } from "@/features/auth/services/login-service";

export type LoginActionResult =
  | { success: true; role: Role; redirectTo: string }
  | { success: false; error: string };

const ALLOWED_LOGOUT_TARGETS = new Set(["/", "/login", "/worker/login"]);

function resolveSafeLogoutTarget(raw?: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (ALLOWED_LOGOUT_TARGETS.has(trimmed)) {
    return trimmed;
  }
  return sanitizeCallbackUrl(trimmed) ?? "/";
}

export async function loginAction(input: {
  identifier: string;
  password: string;
  expectedRole?: Role;
  callbackUrl?: string | null;
}): Promise<LoginActionResult> {
  const identifier = input.identifier.trim();
  if (!identifier || input.password.length < 6) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
  }

  try {
    await signIn("credentials", {
      identifier,
      password: input.password,
      expectedRole: input.expectedRole ?? "",
      redirect: false,
    });
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      if (error.code === "rate_limited_ip") {
        return {
          success: false,
          error:
            "Terlalu banyak percobaan login dari IP ini. Silakan coba lagi nanti.",
        };
      }
      if (error.code === "rate_limited") {
        return {
          success: false,
          error: "Terlalu banyak percobaan login. Silakan coba lagi nanti.",
        };
      }
      return { success: false, error: GENERIC_LOGIN_ERROR };
    }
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

  const isEmail = identifier.includes("@");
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
        : [{ phone: { in: getPhoneLookupCandidates(identifier) } }],
      isActive: true,
    },
    select: { role: true },
  });

  if (!user) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
  }

  const redirectTo = resolvePostLoginRedirect(user.role, input.callbackUrl);
  return { success: true, role: user.role, redirectTo };
}

export async function getAuthenticatedRole(): Promise<Role | null> {
  const session = await auth();
  return session?.user?.role ?? null;
}

export async function logoutAction(redirectTo?: string) {
  await signOut({ redirectTo: resolveSafeLogoutTarget(redirectTo) });
}
