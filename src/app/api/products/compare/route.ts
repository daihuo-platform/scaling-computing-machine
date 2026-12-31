import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { db, products } from "@/db";
import { getSessionUser } from "@/lib/auth";

// 对比视图取数：按 id 返回完整商品行（最多 5 个）
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const idsParam = req.nextUrl.searchParams.get("ids") ?? "";
  const ids = idsParam
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .slice(0, 5);
  if (ids.length < 2) return NextResponse.json({ error: "至少选择 2 个商品" }, { status: 400 });

  const rows = db.select().from(products).where(inArray(products.id, ids)).all();
  // 保持请求顺序
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items = ids.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => !!x);
  return NextResponse.json({ items });
}
