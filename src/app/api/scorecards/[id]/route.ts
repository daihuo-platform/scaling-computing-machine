import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, scorecards } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { loadCardConfig } from "@/lib/scorecards";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await params;
  const cardId = Number(id);
  const card = db.select().from(scorecards).where(eq(scorecards.id, cardId)).get();
  if (!card) return NextResponse.json({ error: "评分卡不存在" }, { status: 404 });
  const config = loadCardConfig(cardId);
  return NextResponse.json({ card, config });
}
