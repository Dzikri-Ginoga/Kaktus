import NextAuth, { type DefaultSession } from "next-auth";
import "@auth/core/jwt";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { getPhoneLookupCandidates } from "@/lib/phone";
import { Role } from "@prisma/client";

declare module "next-auth" {
  interface Session {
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
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    phone?: string;
  }
}

const loginSchema = z.object({
  identifier: z.string().min(1, "Nomor telepon atau email wajib diisi"),
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 hari
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        identifier: { label: "Email atau No. HP", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { identifier: rawIdentifier, password } = parsed.data;
        const identifier = rawIdentifier.trim();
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
        });

        if (!user || !user.passwordHash) {
          return null;
        }

        const isValid = await compare(password, user.passwordHash);
        if (!isValid) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.phone = user.phone;
      }
      if (token.id) {
        const dbUser = await db.user.findUnique({
          where: { id: token.id as string },
          select: { isActive: true, role: true },
        });
        if (!dbUser || !dbUser.isActive) {
          return null;
        }
        token.role = dbUser.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.phone = token.phone as string;
      }
      return session;
    },
  },
});
