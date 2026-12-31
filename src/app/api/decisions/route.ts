import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { db, products, decisionReasons } from "@/db";
import { getSessionUser } from "@/lib/auth";

export const DECISION_TAGS = ["佣金低", "竞争大", "退货高", "不好拍", "供应链不稳", "其他"] as const;

// 定品/淘汰必须留痕：写理由（含当时销量/佣金快照，供"淘汰回头看"对比）并置状态
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const decision = body.decision === "selected" ? "selected" : body.decision === "eliminated" ? "eliminated" : null;
  if (!decision) return NextResponse.json({ error: "decision 需为 selected 或 eliminated" }, { status: 400 });

  const tag = String(body.tag ?? "");
  if (!(DECISION_TAGS as readonly string[]).includes(tag)) {
    return NextResponse.json({ error: "请选择理由标签" }, { status: 400 });
  }
  const note = String(body.note ?? "").trim().slice(0, 200) || null;

  const ids: number[] = Array.isArray(body.ids)
    ? body.ids.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n))
    : [];
  if (!ids.length) return NextResponse.json({ error: "未指定商品" }, { status: 400 });

  const rows = db.select().from(products).where(inArray(products.id, ids)).all();
  const now = new Date();
  for (const p of rows) {
    db.update(products).set({ status: decision, updatedAt: now }).where(eq(products.id, p.id)).run();
    db.insert(decisionReasons)
      .values({
        productId: p.id,
        decision,
        tag,
        note,
        sales30dAtDecision: p.sales30d ?? null,
        commissionRateAtDecision: p.commissionRate ?? null,
        createdAt: now,
      })
      .run();
  }

  return NextResponse.json({ ok: true, count: rows.length, decision, tag });
}
