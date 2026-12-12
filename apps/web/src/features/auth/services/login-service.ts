import { compare } from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { getPhoneLookupCandidates } from "@/lib/phone";

export type LoginResult =
  { success: true; role: Role } | { success: false; error: string };

export const GENERIC_LOGIN_ERROR =
  "Nomor WhatsApp / email atau kata sandi salah.";

export async function authenticateWithRole(input: {
  identifier: string;
  password: string;
  expectedRole?: Role;
  signInFn: (identifier: string, password: string) => Promise<void>;
}): Promise<LoginResult> {
  const identifier = input.identifier.trim();
  if (!identifier || input.password.length < 6) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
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
    select: { role: true, passwordHash: true },
  });

  if (!user) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
  }

  // Verifikasi password terlebih dahulu sebelum cek role agar tidak membocorkan role akun
  const passwordMatches = await compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
  }

  if (input.expectedRole && user.role !== input.expectedRole) {
    return { success: false, error: GENERIC_LOGIN_ERROR };
  }

  await input.signInFn(identifier, input.password);
  return { success: true, role: user.role };
}
