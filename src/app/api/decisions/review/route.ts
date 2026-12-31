import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, products, decisionReasons } from "@/db";
import { getSessionUser } from "@/lib/auth";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

// 淘汰回头看：淘汰已满 30 天、且当前销量或佣金较决策时回升的商品
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const cutoff = Date.now() - THIRTY_DAYS;
  const eliminated = db
    .select()
    .from(decisionReasons)
    .where(eq(decisionReasons.decision, "eliminated"))
    .all()
    .filter((d) => (d.createdAt?.getTime() ?? 0) <= cutoff);

  // 每个商品取最近一次淘汰决策
  const latestByProduct = new Map<number, (typeof eliminated)[number]>();
  for (const d of eliminated) {
    const prev = latestByProduct.get(d.productId);
    if (!prev || (d.createdAt?.getTime() ?? 0) > (prev.createdAt?.getTime() ?? 0)) latestByProduct.set(d.productId, d);
  }

  const items: Array<Record<string, unknown>> = [];
  for (const d of latestByProduct.values()) {
    const p = db.select().from(products).where(eq(products.id, d.productId)).get();
    if (!p || p.mergedInto != null) continue;
    const salesThen = d.sales30dAtDecision ?? 0;
    const salesNow = p.sales30d ?? 0;
    const commThen = d.commissionRateAtDecision ?? 0;
    const commNow = p.commissionRate ?? 0;
    const salesUp = salesNow > salesThen;
    const commUp = commNow > commThen + 1e-9;
    if (!salesUp && !commUp) continue;
    items.push({
      productId: p.id,
      title: p.title,
      category: p.category,
      status: p.status,
      tag: d.tag,
      note: d.note,
      decidedAt: d.createdAt,
      daysAgo: Math.floor((Date.now() - (d.createdAt?.getTime() ?? 0)) / (24 * 60 * 60 * 1000)),
      salesThen,
      salesNow,
      salesDelta: salesNow - salesThen,
      commThen,
      commNow,
      commUp,
      salesUp,
    });
  }

  items.sort((a, b) => (b.salesDelta as number) - (a.salesDelta as number));
  return NextResponse.json({ items, count: items.length });
}
