import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  validateDiscountOffer,
  validateVoucherEdit,
} from "@/features/admin/config/transaction-voucher";

const inputSchema = z.object({
  recommendationId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  voucherTitle: z.string().trim().min(2).max(100),
  recommendation: z.string().trim().min(5).max(500),
  discountPercent: z.number().finite().min(0).max(20),
  discountAmount: z.number().int().min(0).max(25000),
  validityDays: z.number().int().min(7).max(30),
  benefitType: z.enum(["discount", "free-extra-hour", "non-discount"]),
  reason: z.string().max(500),
});

type ReviewInput = z.infer<typeof inputSchema>;
type ExistingRecommendation = {
  id: string;
  userId: string;
  tierId?: string | null;
  status: string;
  predictedBehavior: string;
};
export type IssuedVoucherPayload = {
  userId: string;
  existingTierId: string | null;
  voucherTitle: string;
  discountAmount: number;
  validityDays: number;
  expiresAt: Date;
  code: string;
};
type RecommendationUpdate = {
  status: ReviewInput["decision"];
  reviewedById: string;
  reviewedAt: Date;
  adminNotes: string | null;
  predictedBehavior: string;
  issuedVoucher?: IssuedVoucherPayload;
};
type RecommendationStore = {
  find: (id: string) => Promise<ExistingRecommendation | null>;
  update: (id: string, data: RecommendationUpdate) => Promise<void>;
};

function generateRecommendationVoucherCode(): string {
  return `KAI-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function reviewVoucherRecommendation(
  input: ReviewInput,
  adminId: string,
  store: RecommendationStore,
) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success)
    return { success: false as const, error: "Data rekomendasi tidak valid." };

  const existing = await store.find(parsed.data.recommendationId);
  if (!existing || existing.status !== "PENDING")
    return {
      success: false as const,
      error: "Rekomendasi tidak ditemukan atau sudah ditinjau.",
    };
  let current: {
    requiresManualReview?: boolean;
    reason?: string;
    offer?: {
      type?: string;
      percent?: number;
      maxAmount?: number;
      validityDays?: number;
      minValidityDays?: number;
      maxValidityDays?: number;
      freeExtraHour?: boolean;
      minimumBookingHours?: number;
      benefits?: string[];
    };
  } = {};
  try {
    current = JSON.parse(existing.predictedBehavior) as typeof current;
  } catch {
    current = {};
  }
  if (current.requiresManualReview)
    return {
      success: false as const,
      error:
        "Label model belum dipetakan; perlu tinjauan manual sebelum keputusan.",
    };
  const recommendedDiscountPercent = current.offer?.percent ?? 0;
  const recommendedDiscountAmount = current.offer?.maxAmount ?? 0;
  const discountError = validateDiscountOffer(parsed.data);
  if (discountError) return { success: false as const, error: discountError };
  const editError = validateVoucherEdit({
    discountPercent: parsed.data.discountPercent,
    discountAmount: parsed.data.discountAmount,
    validityDays: parsed.data.validityDays,
    recommendedDiscountPercent,
    recommendedDiscountAmount,
    recommendedValidityDays:
      current.offer?.validityDays ?? current.offer?.maxValidityDays ?? 30,
    reason: parsed.data.reason,
    nonCombinable: true,
  });
  if (editError) return { success: false as const, error: editError };
  if (
    current.offer?.minValidityDays !== undefined &&
    parsed.data.validityDays < current.offer.minValidityDays
  ) {
    return {
      success: false as const,
      error: `Masa berlaku minimal ${current.offer.minValidityDays} hari untuk segmen ini.`,
    };
  }
  if (
    current.offer?.maxValidityDays !== undefined &&
    parsed.data.validityDays > current.offer.maxValidityDays
  ) {
    return {
      success: false as const,
      error: `Masa berlaku maksimal ${current.offer.maxValidityDays} hari untuk segmen ini.`,
    };
  }
  const canAddRoomHour =
    current.offer?.type === "room" &&
    parsed.data.benefitType === "free-extra-hour";
  const canUseNonDiscount =
    current.offer?.type === "non-discount" &&
    parsed.data.benefitType === "non-discount";
  if (
    parsed.data.benefitType !== "discount" &&
    !canAddRoomHour &&
    !canUseNonDiscount
  ) {
    return {
      success: false as const,
      error: "Jenis manfaat tidak sesuai rekomendasi segmen.",
    };
  }
  if (
    parsed.data.benefitType !== "discount" &&
    (parsed.data.discountPercent !== 0 || parsed.data.discountAmount !== 0)
  ) {
    return {
      success: false as const,
      error:
        "Pilih satu jenis manfaat; diskon harus nol untuk manfaat non-diskon.",
    };
  }
  const increased =
    parsed.data.discountPercent > recommendedDiscountPercent ||
    parsed.data.discountAmount > recommendedDiscountAmount ||
    parsed.data.validityDays >
      (current.offer?.validityDays ?? current.offer?.maxValidityDays ?? 30) ||
    (parsed.data.benefitType === "free-extra-hour" &&
      !current.offer?.freeExtraHour) ||
    (parsed.data.benefitType === "non-discount" &&
      current.offer?.type !== "non-discount");
  if (increased && parsed.data.reason.trim().length < 5) {
    return {
      success: false as const,
      error: "Alasan wajib diisi saat manfaat dinaikkan dari rekomendasi.",
    };
  }

  const reviewedAt = new Date();
  const issuedVoucher: IssuedVoucherPayload | undefined =
    parsed.data.decision === "APPROVED"
      ? {
          userId: existing.userId,
          existingTierId: existing.tierId ?? null,
          voucherTitle: parsed.data.voucherTitle,
          discountAmount: parsed.data.discountAmount,
          validityDays: parsed.data.validityDays,
          expiresAt: new Date(
            reviewedAt.getTime() +
              parsed.data.validityDays * 24 * 60 * 60 * 1000,
          ),
          code: generateRecommendationVoucherCode(),
        }
      : undefined;

  await store.update(existing.id, {
    status: parsed.data.decision,
    reviewedById: adminId,
    reviewedAt,
    adminNotes: increased ? parsed.data.reason.trim() : null,
    predictedBehavior: JSON.stringify({
      ...current,
      voucherTitle: parsed.data.voucherTitle,
      recommendation: parsed.data.recommendation,
      reason: current.reason ?? "",
      offer: {
        ...current.offer,
        selectedBenefit: parsed.data.benefitType,
        percent: parsed.data.discountPercent,
        maxAmount: parsed.data.discountAmount,
        validityDays: parsed.data.validityDays,
        nonCombinable: true,
      },
    }),
    ...(issuedVoucher ? { issuedVoucher } : {}),
  });
  return issuedVoucher
    ? { success: true as const, issuedVoucherCode: issuedVoucher.code }
    : { success: true as const };
}
