import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, products } from "@/db";
import { getSessionUser } from "@/lib/auth";

// 可编辑字段白名单（含手填可拍性、状态 D定品/X淘汰、以及各可评分子指标）
const EDITABLE = [
  "title", "category", "price", "commissionRate", "estimatedCommission",
  "sales30d", "sales7d", "sales7dPrev", "categoryHeat",
  "influencerCount", "competitorCount", "topMonopoly",
  "hasTargetedHigh", "shippingHours", "shopScore", "freeShipping", "returnRate",
  "visualDiffPoints", "needsProGear", "hasBeforeAfter", "filmabilityManual",
  "status", "eliminateReason", "notes", "url", "externalId", "shopName", "rating", "mainImage",
] as const;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await params;
  const pid = Number(id);

  const body = await req.json().catch(() => ({}));
  const patch: Record<string, unknown> = {};
  for (const k of EDITABLE) {
    if (k in body) patch[k] = body[k];
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "没有可更新的字段" }, { status: 400 });
  }
  patch.updatedAt = new Date();

  db.update(products).set(patch).where(eq(products.id, pid)).run();
  const row = db.select().from(products).where(eq(products.id, pid)).get();
  if (!row) return NextResponse.json({ error: "商品不存在" }, { status: 404 });
  return NextResponse.json({ ok: true, product: row });
}
