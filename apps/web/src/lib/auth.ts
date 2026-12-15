import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import "@auth/core/jwt";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getPhoneLookupCandidates,
  normalizePhoneForRateLimit,
} from "@/lib/phone";
import {
  authConfig,
  getSessionMaxAgeMsForRole,
  isSessionRoleExpired,
} from "@/lib/auth.config";

declare module "next-auth" {
  interface Session {
    roleExpiresAt?: number;
    sessionVersion?: number;
    user: {
      id: string;
      role: Role;
      phone: string;
    } & DefaultSession["user"];
  }

  interface User {
    id?: string;
    role: Role;
    phone: string;
    sessionVersion?: number;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    phone?: string;
    sessionVersion?: number;
    roleExpiresAt?: number;
  }
}

export class RateLimitAuthError extends CredentialsSignin {
  code = "rate_limited";
}

export class IpRateLimitAuthError extends CredentialsSignin {
  code = "rate_limited_ip";
}

const loginSchema = z.object({
  identifier: z.string().min(1, "Nomor telepon atau email wajib diisi"),
  password: z.string().min(6, "Password minimal 6 karakter"),
  expectedRole: z.nativeEnum(Role).optional(),
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email atau No. HP", type: "text" },
        password: { label: "Password", type: "password" },
        expectedRole: { label: "Expected Role", type: "text" },
      },
      async authorize(credentials) {
        const rawExpectedRole =
          typeof credentials?.expectedRole === "string" &&
          credentials.expectedRole.length > 0
            ? credentials.expectedRole
            : undefined;

        const parsed = loginSchema.safeParse({
          identifier: credentials?.identifier,
          password: credentials?.password,
          expectedRole: rawExpectedRole,
        });
        if (!parsed.success) {
          return null;
        }

        const {
          identifier: rawIdentifier,
          password,
          expectedRole,
        } = parsed.data;
        const identifier = rawIdentifier.trim();
        const isEmail = identifier.includes("@");

        const clientIp = await getClientIp();
        const rateLimitIp = await checkRateLimit(clientIp, {
          action: "login:ip",
          windowMs: 15 * 60 * 1000,
          maxAttempts: 20,
        });
        if (!rateLimitIp.allowed) {
          throw new IpRateLimitAuthError();
        }

        const identityKey = isEmail
          ? identifier.toLowerCase()
          : normalizePhoneForRateLimit(identifier);
        const rateLimitIdentity = await checkRateLimit(identityKey, {
          action: "login:identity",
          windowMs: 15 * 60 * 1000,
          maxAttempts: 5,
        });
        if (!rateLimitIdentity.allowed) {
          throw new RateLimitAuthError();
        }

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
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            passwordHash: true,
            sessionVersion: true,
          },
        });

        if (!user || !user.passwordHash) {
          return null;
        }

        const isValid = await compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        if (expectedRole && user.role !== expectedRole) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.phone = user.phone;
        token.name = user.name;
        token.email = user.email;
        token.sessionVersion = user.sessionVersion ?? 1;
        token.roleExpiresAt = Date.now() + getSessionMaxAgeMsForRole(user.role);
        return token;
      }

      if (!token.id) {
        return null;
      }

      if (isSessionRoleExpired(token.roleExpiresAt)) {
        return null;
      }

      const dbUser = await db.user.findUnique({
        where: { id: token.id },
        select: {
          isActive: true,
          role: true,
          sessionVersion: true,
          name: true,
          email: true,
          phone: true,
        },
      });

      if (!dbUser || !dbUser.isActive) {
        return null;
      }

      if (
        typeof token.sessionVersion === "number" &&
        dbUser.sessionVersion !== token.sessionVersion
      ) {
        return null;
      }

      if (token.sessionVersion === undefined) {
        if (dbUser.sessionVersion !== 1) {
          return null;
        }
        token.sessionVersion = dbUser.sessionVersion;
      }

      if (token.roleExpiresAt === undefined) {
        token.roleExpiresAt =
          Date.now() + getSessionMaxAgeMsForRole(dbUser.role);
      }

      token.role = dbUser.role;
      token.name = dbUser.name;
      token.email = dbUser.email;
      token.phone = dbUser.phone;
      return token;
    },
  },
});
