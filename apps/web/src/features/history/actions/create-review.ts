"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const createReviewSchema = z.object({
  rating: z.number().int().min(1, "Pilih rating 1 sampai 5 bintang").max(5),
  comment: z
    .string()
    .trim()
    .min(5, "Ulasan minimal 5 karakter")
    .max(300, "Ulasan maksimal 300 karakter"),
  menuName: z.string().trim().optional(),
});

export type CreateReviewResult =
  { success: true } | { success: false; error: string };

export async function createReviewAction(input: {
  rating: number;
  comment: string;
  menuName?: string;
}): Promise<CreateReviewResult> {
  const parsed = createReviewSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data ulasan tidak valid.",
    };
  }

  const session = await auth();
  if (!session?.user?.id) {
    return {
      success: false,
      error: "Silakan login terlebih dahulu untuk mengirim ulasan.",
    };
  }

  await db.review.create({
    data: {
      userId: session.user.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      menuName: parsed.data.menuName || null,
      isPublished: false,
    },
  });

  revalidatePath("/");
  revalidatePath("/menu");
  return { success: true };
}
