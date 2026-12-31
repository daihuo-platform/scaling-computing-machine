import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dedupeCandidates, products, productSources } from "@/db";
import { getSessionUser } from "@/lib/auth";

// 裁决：dup=确认同一个（保留最早记录、累加收录次数、挂来源）；notdup=永久标记不是同一个
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await params;
  const candId = Number(id);
  const body = await req.json().catch(() => ({}));
  const decision = body.decision === "dup" ? "dup" : body.decision === "notdup" ? "notdup" : null;
  if (!decision) return NextResponse.json({ error: "decision 需为 dup 或 notdup" }, { status: 400 });

  const cand = db.select().from(dedupeCandidates).where(eq(dedupeCandidates.id, candId)).get();
  if (!cand) return NextResponse.json({ error: "记录不存在" }, { status: 404 });
  if (cand.status !== "pending") return NextResponse.json({ error: "该记录已裁决" }, { status: 400 });

  if (decision === "notdup") {
    db.update(dedupeCandidates)
      .set({ status: "not_dup", resolvedAt: new Date() })
      .where(eq(dedupeCandidates.id, candId))
      .run();
    return NextResponse.json({ ok: true, action: "not_dup" });
  }

  const left = db.select().from(products).where(eq(products.id, cand.leftProductId)).get();
  const right = db.select().from(products).where(eq(products.id, cand.rightProductId)).get();
  if (!left || !right) return NextResponse.json({ error: "商品不存在" }, { status: 404 });

  // 保留最早收录的记录为主
  const keep = (left.createdAt?.getTime() ?? 0) <= (right.createdAt?.getTime() ?? 0) ? left : right;
  const drop = keep.id === left.id ? right : left;

  db.update(products)
    .set({ collectedCount: (keep.collectedCount ?? 1) + 1, updatedAt: new Date() })
    .where(eq(products.id, keep.id))
    .run();
  db.insert(productSources)
    .values({
      productId: keep.id,
      sourceType: "merge",
      batchName: "去重合并",
      detail: drop.url ?? drop.externalId ?? drop.title,
    })
    .run();
  db.update(products).set({ mergedInto: keep.id }).where(eq(products.id, drop.id)).run();
  db.update(dedupeCandidates)
    .set({ status: "confirmed_dup", resolvedAt: new Date() })
    .where(eq(dedupeCandidates.id, candId))
    .run();

  return NextResponse.json({ ok: true, action: "merged", keepId: keep.id, dropId: drop.id });
}
