import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadCardConfig } from "@/lib/scorecards";
import { scoreProduct, type CardConfig } from "@/lib/scoring";
import { fetchFiltered, fetchVersionScores, loadCard, toRow, type QueryFilters } from "@/lib/product-query";

// 列表 + 实时预览合一：总是用"当前工作配置"在服务端内存算分/排序/分页，只回当前页。
// 拖动权重（未落库）与正常浏览走同一路径；已落库分数只用于"上一版"对比。
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const card = loadCard(body.scorecardId ? Number(body.scorecardId) : null);
  if (!card) return NextResponse.json({ error: "还没有评分卡，请先创建" }, { status: 400 });

  const config: CardConfig = body.config ?? loadCardConfig(card.id) ?? { dimensions: [], gates: [] };
  const filters: QueryFilters = body.filters ?? {};
  const sort = body.sort ?? { field: "score", dir: "desc" };
  const page = Math.max(0, Number(body.page ?? 0));
  const pageSize = Math.min(200, Math.max(1, Number(body.pageSize ?? 50)));

  const all = fetchFiltered(filters);
  const scored = all.map((p) => ({
    product: p,
    score: scoreProduct(config, p as unknown as Record<string, unknown>),
  }));

  if (sort.field === "score") {
    scored.sort((a, b) => {
      const g = Number(a.score.gated) - Number(b.score.gated); // 命中红线的整组沉底
      if (g !== 0) return g;
      return sort.dir === "asc" ? a.score.total - b.score.total : b.score.total - a.score.total;
    });
  } else {
    const f = sort.field;
    scored.sort((a, b) =>
      cmp((a.product as Record<string, unknown>)[f], (b.product as Record<string, unknown>)[f], sort.dir)
    );
  }

  const total = scored.length;
  const pageItems = scored.slice(page * pageSize, page * pageSize + pageSize);
  const prevScores = fetchVersionScores(card.id, card.currentVersion - 1, pageItems.map((x) => x.product.id));
  const rows = pageItems.map((x) => toRow(x.product, x.score, prevScores.get(x.product.id) ?? null));
  const categories = Array.from(
    new Set(all.map((p) => p.category).filter((c): c is string => !!c))
  ).sort((a, b) => a.localeCompare(b, "zh"));

  return NextResponse.json({
    rows,
    total,
    page,
    pageSize,
    categories,
    scorecardId: card.id,
    scorecardName: card.name,
    currentVersion: card.currentVersion,
  });
}

function cmp(a: unknown, b: unknown, dir: "asc" | "desc") {
  if (a == null && b == null) return 0;
  if (a == null) return 1; // null 永远沉底
  if (b == null) return -1;
  const mul = dir === "asc" ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return (a - b) * mul;
  return String(a).localeCompare(String(b), "zh") * mul;
}
