import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { createCard, listCards, loadCardConfig } from "@/lib/scorecards";
import { buildDefaultCardConfig } from "@/lib/scoring-config";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  return NextResponse.json({ cards: listCards() });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (!name) return NextResponse.json({ error: "请输入评分卡名称" }, { status: 400 });

  const config = body.baseScorecardId
    ? loadCardConfig(Number(body.baseScorecardId)) ?? buildDefaultCardConfig()
    : buildDefaultCardConfig();

  const id = createCard({
    name,
    description: body.description ? String(body.description) : undefined,
    boundCategories: Array.isArray(body.boundCategories) ? body.boundCategories : [],
    config,
  });
  return NextResponse.json({ id });
}
