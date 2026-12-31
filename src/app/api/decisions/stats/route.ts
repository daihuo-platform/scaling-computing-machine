import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db, decisionReasons } from "@/db";
import { getSessionUser } from "@/lib/auth";

const DECISION_TAGS = ["佣金低", "竞争大", "退货高", "不好拍", "供应链不稳", "其他"] as const;

// 按理由标签统计定品/淘汰次数
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const rows = db
    .select({ tag: decisionReasons.tag, decision: decisionReasons.decision, n: sql<number>`count(*)` })
    .from(decisionReasons)
    .groupBy(decisionReasons.tag, decisionReasons.decision)
    .all();

  const byTag = DECISION_TAGS.map((tag) => {
    const sel = rows.find((r) => r.tag === tag && r.decision === "selected")?.n ?? 0;
    const eli = rows.find((r) => r.tag === tag && r.decision === "eliminated")?.n ?? 0;
    return { tag, selected: sel, eliminated: eli, total: sel + eli };
  }).filter((r) => r.total > 0);

  const totals = byTag.reduce((a, r) => ({ selected: a.selected + r.selected, eliminated: a.eliminated + r.eliminated }), {
    selected: 0,
    eliminated: 0,
  });

  return NextResponse.json({ byTag, totals });
}
