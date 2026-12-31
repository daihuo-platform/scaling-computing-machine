import { NextRequest, NextResponse } from "next/server";
import { db, compareSnapshots } from "@/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const rows = db.select().from(compareSnapshots).orderBy(compareSnapshots.id).all();
  return NextResponse.json({
    snapshots: rows.map((r) => ({ id: r.id, name: r.name, productIds: safeParse(r.productIds), createdAt: r.createdAt })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  const productIds: number[] = Array.isArray(body.productIds)
    ? body.productIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n))
    : [];
  if (!name) return NextResponse.json({ error: "请输入快照名称" }, { status: 400 });
  if (productIds.length < 2) return NextResponse.json({ error: "至少 2 个商品" }, { status: 400 });
  const ins = db
    .insert(compareSnapshots)
    .values({ name, productIds: JSON.stringify(productIds) })
    .returning({ id: compareSnapshots.id })
    .all();
  return NextResponse.json({ id: ins[0].id });
}

function safeParse(s: string): number[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
