import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, productListViews } from "@/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const views = db.select().from(productListViews).all();
  return NextResponse.json({ views });
}

// 按名称 upsert 一个列表视图（列显隐/顺序/冻结/筛选/排序）
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "请输入视图名称" }, { status: 400 });

  const data = {
    name,
    visibleCols: JSON.stringify(body.visibleCols ?? []),
    colOrder: JSON.stringify(body.colOrder ?? []),
    frozenCols: Number(body.frozenCols ?? 2),
    filters: body.filters ? JSON.stringify(body.filters) : null,
    sort: body.sort ? JSON.stringify(body.sort) : null,
    isDefault: !!body.isDefault,
  };
  const existing = db.select().from(productListViews).where(eq(productListViews.name, name)).get();
  if (existing) {
    db.update(productListViews).set(data).where(eq(productListViews.id, existing.id)).run();
  } else {
    db.insert(productListViews).values(data).run();
  }
  return NextResponse.json({ ok: true });
}
