import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { commitConfig } from "@/lib/scorecards";
import type { CardConfig } from "@/lib/scoring";

// 确认落库：写回配置 + 生成新版本快照 + 重算全部商品得分 + 提升 currentVersion
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const { id } = await params;
  const cardId = Number(id);

  const body = await req.json().catch(() => ({}));
  const config = body.config as CardConfig | undefined;
  if (!config || !Array.isArray(config.dimensions) || config.dimensions.length === 0) {
    return NextResponse.json({ error: "配置无效" }, { status: 400 });
  }
  try {
    const res = commitConfig(cardId, config, body.changeNote ? String(body.changeNote) : undefined);
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
