"use server";

import { hash } from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { Role } from "@prisma/client";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
  phone: z.string().trim().min(9, "Nomor WhatsApp minimal 9 digit").max(20),
  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .optional()
    .or(z.literal("")),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

export type RegisterResult =
  { success: true } | { success: false; error: string };

export async function registerAction(input: {
  name: string;
  phone: string;
  email?: string;
  password: string;
}): Promise<RegisterResult> {
  const clientIp = await getClientIp();
  const rateLimitIp = await checkRateLimit(clientIp, {
    action: "register:ip",
    windowMs: 60 * 60 * 1000,
    maxAttempts: 5,
  });
  if (!rateLimitIp.allowed) {
    return {
      success: false,
      error: "Terlalu banyak percobaan pendaftaran. Silakan coba lagi nanti.",
    };
  }

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid.",
    };
  }

  const { name, phone, email, password } = parsed.data;
  const normalizedEmail = email ? email.toLowerCase() : null;

  const existing = await db.user.findFirst({
    where: {
      OR: [{ phone }, ...(normalizedEmail ? [{ email: normalizedEmail }] : [])],
    },
  });

  if (existing) {
    return {
      success: false,
      error: "Nomor WhatsApp atau email sudah terdaftar. Silakan login.",
    };
  }

  const passwordHash = await hash(password, 10);

  await db.user.create({
    data: {
      name,
      phone,
      email: normalizedEmail,
      passwordHash,
      role: Role.MEMBER,
      isActive: true,
    },
  });

  return { success: true };
}
