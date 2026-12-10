import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";

const reviewSchema = z.object({
  name: z.string().trim().min(2).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  category: z.enum(["menu", "ruangan"]),
  item: z.string().trim().min(2).max(100),
  comment: z.string().trim().min(5).max(300),
  website: z.string().max(500).optional().default(""),
});

export async function POST(request: Request) {
  const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data ulasan tidak valid." },
      { status: 400 },
    );
  }

  const { name, rating, category, item, comment, website } = parsed.data;
  if (website) return NextResponse.json({ success: true }, { status: 202 });

  await db.review.create({
    data: {
      reviewerName: name,
      rating,
      category,
      menuName: item,
      comment,
      isPublished: false,
    },
  });

  return NextResponse.json({ success: true }, { status: 201 });
}
