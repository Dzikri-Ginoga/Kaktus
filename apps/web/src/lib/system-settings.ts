import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { HOLD_DURATION_MINUTES } from "@/lib/time";

export const DEFAULT_POINTS_MULTIPLIER_IDR = 1000;
export const DEFAULT_ADMIN_WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6287703637788";

type SystemSettingReader =
  Pick<typeof db, "systemSetting"> | Prisma.TransactionClient;

export async function getHoldDurationMinutes(
  client: SystemSettingReader = db,
): Promise<number> {
  const setting = await client.systemSetting.findUnique({
    where: { key: "hold_duration_minutes" },
    select: { value: true },
  });
  const parsed = Number.parseInt(setting?.value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
    return HOLD_DURATION_MINUTES;
  }
  return parsed;
}

export async function getAdminWhatsAppNumber(
  client: SystemSettingReader = db,
): Promise<string> {
  const setting = await client.systemSetting.findUnique({
    where: { key: "admin_whatsapp_number" },
    select: { value: true },
  });
  const raw = setting?.value?.trim();
  return raw && raw.replace(/\D/g, "").length >= 9
    ? raw
    : DEFAULT_ADMIN_WHATSAPP_NUMBER;
}

export async function getPointsMultiplierIdr(
  client: SystemSettingReader = db,
): Promise<number> {
  const setting = await client.systemSetting.findUnique({
    where: { key: "points_multiplier_idr" },
    select: { value: true },
  });
  const parsed = Number.parseInt(setting?.value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return DEFAULT_POINTS_MULTIPLIER_IDR;
  }
  return parsed;
}
