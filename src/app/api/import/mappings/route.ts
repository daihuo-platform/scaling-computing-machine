import { NextRequest, NextResponse } from "next/server";
import { db, importFieldMappings } from "@/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const mappings = db.select().from(importFieldMappings).all();
  return NextResponse.json({ mappings });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "请输入模板名称" }, { status: 400 });
  const ins = db
    .insert(importFieldMappings)
    .values({
      name,
      sourceType: body.sourceType ? String(body.sourceType) : null,
      mapping: JSON.stringify(body.mapping ?? {}),
    })
    .returning({ id: importFieldMappings.id })
    .all();
  return NextResponse.json({ id: ins[0].id });
}
