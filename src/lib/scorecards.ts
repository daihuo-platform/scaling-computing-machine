// 评分卡仓库（服务端专用，依赖 DB）：载入配置、写入配置行、提交新版本、批量重算得分。
import { and, eq, isNull } from "drizzle-orm";
import {
  db,
  products,
  productScores,
  scorecards,
  scorecardDimensions,
  scorecardGates,
  scorecardItems,
  scorecardVersions,
} from "@/db";
import type { CardConfig, DimensionConfig, GateConfig, ItemConfig } from "./scoring";
import { scoreProduct } from "./scoring";

// manual 维度约定读取 filmabilityManual（当前只有"内容可拍性"是手填维度）
const MANUAL_KEY = "filmabilityManual";

export function loadCardConfig(scorecardId: number): CardConfig | null {
  const dims = db
    .select()
    .from(scorecardDimensions)
    .where(eq(scorecardDimensions.scorecardId, scorecardId))
    .orderBy(scorecardDimensions.sortOrder)
    .all();
  if (dims.length === 0) return null;

  const allItems = db.select().from(scorecardItems).orderBy(scorecardItems.sortOrder).all();
  const gates = db.select().from(scorecardGates).where(eq(scorecardGates.scorecardId, scorecardId)).all();

  const dimensions: DimensionConfig[] = dims.map((d) => {
    const items: ItemConfig[] = allItems
      .filter((i) => i.dimensionId === d.id)
      .map((i) => ({
        key: i.key,
        name: i.name,
        direction: i.direction as ItemConfig["direction"],
        normLo: i.normLo,
        normHi: i.normHi,
        boolGood: i.boolGood ?? 100,
        boolBad: i.boolBad ?? 0,
        weight: i.weight,
        missingPolicy: i.missingPolicy as ItemConfig["missingPolicy"],
        enabled: i.enabled,
      }));
    return {
      key: d.key,
      name: d.name,
      weight: d.weight,
      scoreMode: d.scoreMode as DimensionConfig["scoreMode"],
      manualKey: d.scoreMode === "manual" ? MANUAL_KEY : undefined,
      items,
    };
  });

  const gateConfigs: GateConfig[] = gates.map((g) => ({
    field: g.field,
    op: g.op as GateConfig["op"],
    threshold: g.threshold,
    label: g.label,
    enabled: g.enabled,
  }));

  return { dimensions, gates: gateConfigs };
}

// 用配置重写维度/子指标/红线行（先清后插，级联删子指标）
function writeConfigRows(scorecardId: number, config: CardConfig) {
  db.delete(scorecardGates).where(eq(scorecardGates.scorecardId, scorecardId)).run();
  db.delete(scorecardDimensions).where(eq(scorecardDimensions.scorecardId, scorecardId)).run();

  config.dimensions.forEach((dim, di) => {
    const inserted = db
      .insert(scorecardDimensions)
      .values({
        scorecardId,
        key: dim.key,
        name: dim.name,
        weight: dim.weight,
        scoreMode: dim.scoreMode,
        sortOrder: di,
      })
      .returning({ id: scorecardDimensions.id })
      .all();
    const dimId = inserted[0].id;
    dim.items.forEach((it, ii) => {
      db.insert(scorecardItems)
        .values({
          dimensionId: dimId,
          key: it.key,
          name: it.name,
          direction: it.direction,
          normLo: it.normLo,
          normHi: it.normHi,
          boolGood: it.boolGood,
          boolBad: it.boolBad,
          weight: it.weight,
          missingPolicy: it.missingPolicy,
          enabled: it.enabled,
          sortOrder: ii,
        })
        .run();
    });
  });

  config.gates.forEach((g) => {
    db.insert(scorecardGates)
      .values({ scorecardId, field: g.field, op: g.op, threshold: g.threshold, label: g.label, enabled: g.enabled })
      .run();
  });
}

// 对全部未合并商品按某版配置重算并写入 product_scores
export function recomputeScores(scorecardId: number, version: number, config: CardConfig): number {
  const prods = db.select().from(products).where(isNull(products.mergedInto)).all();
  db.delete(productScores)
    .where(and(eq(productScores.scorecardId, scorecardId), eq(productScores.version, version)))
    .run();

  const rows = prods.map((p) => {
    const s = scoreProduct(config, p as unknown as Record<string, unknown>);
    return {
      productId: p.id,
      scorecardId,
      version,
      totalScore: s.total,
      dimScores: JSON.stringify(s.dimScores),
      itemScores: JSON.stringify(s.itemScores),
      gated: s.gated,
      gatedReasons: JSON.stringify(s.gatedReasons),
    };
  });
  if (rows.length) db.insert(productScores).values(rows).run();
  return rows.length;
}

export function createCard(opts: {
  name: string;
  description?: string;
  boundCategories?: string[];
  config: CardConfig;
  isDefault?: boolean;
}): number {
  const inserted = db
    .insert(scorecards)
    .values({
      name: opts.name,
      description: opts.description ?? null,
      boundCategories: JSON.stringify(opts.boundCategories ?? []),
      currentVersion: 1,
      isDefault: opts.isDefault ?? false,
    })
    .returning({ id: scorecards.id })
    .all();
  const id = inserted[0].id;
  writeConfigRows(id, opts.config);
  db.insert(scorecardVersions)
    .values({ scorecardId: id, version: 1, snapshot: JSON.stringify(opts.config), changeNote: "初始版本" })
    .run();
  recomputeScores(id, 1, opts.config);
  return id;
}

// 确认落库：写回配置行 + 生成新版本快照 + 重算得分 + 提升 currentVersion
export function commitConfig(scorecardId: number, config: CardConfig, changeNote?: string) {
  const card = db.select().from(scorecards).where(eq(scorecards.id, scorecardId)).get();
  if (!card) throw new Error("评分卡不存在");
  const newVersion = card.currentVersion + 1;
  writeConfigRows(scorecardId, config);
  db.insert(scorecardVersions)
    .values({ scorecardId, version: newVersion, snapshot: JSON.stringify(config), changeNote: changeNote ?? null })
    .run();
  const scored = recomputeScores(scorecardId, newVersion, config);
  db.update(scorecards).set({ currentVersion: newVersion, updatedAt: new Date() }).where(eq(scorecards.id, scorecardId)).run();
  return { version: newVersion, scored };
}

export function listCards() {
  return db
    .select({
      id: scorecards.id,
      name: scorecards.name,
      description: scorecards.description,
      boundCategories: scorecards.boundCategories,
      currentVersion: scorecards.currentVersion,
      isDefault: scorecards.isDefault,
    })
    .from(scorecards)
    .all();
}
