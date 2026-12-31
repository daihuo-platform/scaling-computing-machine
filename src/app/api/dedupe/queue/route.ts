import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, dedupeCandidates, products } from "@/db";
import { getSessionUser } from "@/lib/auth";

function safeParse(s: string | null): Record<string, unknown> {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
}

// 待确认队列：疑似重复（不自动合并），两张卡并排 + 相似原因
export async function GET(_req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const cands = db
    .select()
    .from(dedupeCandidates)
    .where(eq(dedupeCandidates.status, "pending"))
    .orderBy(dedupeCandidates.id)
    .all();
  const ids = Array.from(new Set(cands.flatMap((c) => [c.leftProductId, c.rightProductId])));
  const prods = ids.length ? db.select().from(products).where(inArray(products.id, ids)).all() : [];
  const byId = new Map(prods.map((p) => [p.id, p]));

  const items = cands
    .map((c) => ({
      id: c.id,
      level: c.level,
      similarity: c.similarity,
      reason: safeParse(c.reason),
      createdAt: c.createdAt,
      left: byId.get(c.leftProductId) ?? null,
      right: byId.get(c.rightProductId) ?? null,
    }))
    .filter((x) => x.left && x.right);

  return NextResponse.json({ items, count: items.length });
}
