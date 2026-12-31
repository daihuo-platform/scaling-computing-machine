// 评分引擎：纯函数，不依赖 DB。得分从商品字段算出，可解释到每个子指标。
// 设计要点见 README 讨论：归一化区间可改、五维加权、红线一票否决、缺失值 skip 重新归一。

export type Direction = "positive" | "reverse" | "boolean" | "manual";
export type MissingPolicy = "skip" | "neutral" | "zero";
export type GateOp = "<" | "<=" | ">" | ">=" | "=";

export interface ItemConfig {
  key: string; // 对应商品记录里的字段名（camelCase），或派生字段如 sales7dGrowth
  name: string;
  direction: Direction;
  normLo: number | null;
  normHi: number | null;
  boolGood: number;
  boolBad: number;
  weight: number; // 子指标在本维度内权重
  missingPolicy: MissingPolicy;
  enabled: boolean;
}

export interface DimensionConfig {
  key: string;
  name: string;
  weight: number; // 维度权重，五维合计 100
  scoreMode: "computed" | "manual";
  manualKey?: string; // manual 模式下读取的商品字段（1~5），如 filmabilityManual
  items: ItemConfig[];
}

export interface GateConfig {
  field: string;
  op: GateOp;
  threshold: number;
  label: string;
  enabled: boolean;
}

export interface CardConfig {
  dimensions: DimensionConfig[];
  gates: GateConfig[];
}

export type ScorableRecord = Record<string, number | boolean | string | null | undefined>;

export interface ItemScore {
  raw: number | boolean | null;
  norm: number | null; // null = 缺失且策略为 skip，未参与
}

export interface ProductScore {
  total: number; // 0~100
  dimScores: Record<string, number | null>;
  itemScores: Record<string, ItemScore>;
  gated: boolean;
  gatedReasons: string[];
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

// 近 7 日销量增速等派生字段：评分前先补进记录
export function toScorableRecord(product: Record<string, unknown>): ScorableRecord {
  const rec = { ...(product as ScorableRecord) };
  const s7 = num(rec.sales7d);
  const s7p = num(rec.sales7dPrev);
  if (s7 != null && s7p != null) {
    rec.sales7dGrowth = s7p > 0 ? (s7 - s7p) / s7p : s7 > 0 ? 1 : 0;
  } else {
    rec.sales7dGrowth = null;
  }
  return rec;
}

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function rawOf(rec: ScorableRecord, key: string): number | boolean | null {
  const v = rec[key];
  if (v == null || v === "") return null;
  if (typeof v === "boolean") return v;
  const n = num(v);
  return n;
}

// 单个子指标归一化到 0~100；返回 null 表示缺失且策略为 skip（不参与）
export function normalize(item: ItemConfig, raw: number | boolean | null): number | null {
  if (raw == null) {
    if (item.missingPolicy === "neutral") return 50;
    if (item.missingPolicy === "zero") return 0;
    return null; // skip
  }
  switch (item.direction) {
    case "boolean":
      return raw ? item.boolGood : item.boolBad;
    case "manual": {
      const n = num(raw);
      if (n == null) return null;
      return 100 * clamp01((n - 1) / 4); // 1~5 -> 0~100
    }
    case "positive":
    case "reverse": {
      const n = num(raw);
      const lo = item.normLo;
      const hi = item.normHi;
      if (n == null || lo == null || hi == null) return null;
      if (hi === lo) return n >= hi ? 100 : 0;
      const ratio = item.direction === "positive" ? (n - lo) / (hi - lo) : (hi - n) / (hi - lo);
      return 100 * clamp01(ratio);
    }
    default:
      return null;
  }
}

function compare(v: number, op: GateOp, threshold: number): boolean {
  switch (op) {
    case "<":
      return v < threshold;
    case "<=":
      return v <= threshold;
    case ">":
      return v > threshold;
    case ">=":
      return v >= threshold;
    case "=":
      return v === threshold;
    default:
      return false;
  }
}

export function checkGates(card: CardConfig, rec: ScorableRecord): string[] {
  const hits: string[] = [];
  for (const g of card.gates) {
    if (!g.enabled) continue;
    const raw = rawOf(rec, g.field);
    const n = num(raw);
    if (n == null) continue; // 缺数据不触发红线
    if (compare(n, g.op, g.threshold)) hits.push(g.label);
  }
  return hits;
}

// 维度分：子指标加权；缺失(skip)的剔除后在维度内重新归一。全部缺失 -> null（该维度不参与总分）
function dimensionScore(dim: DimensionConfig, rec: ScorableRecord, out: Record<string, ItemScore>): number | null {
  if (dim.scoreMode === "manual") {
    const key = dim.manualKey ?? "filmabilityManual";
    const raw = rawOf(rec, key);
    const manualItem: ItemConfig = {
      key,
      name: dim.name,
      direction: "manual",
      normLo: null,
      normHi: null,
      boolGood: 100,
      boolBad: 0,
      weight: 100,
      missingPolicy: "skip",
      enabled: true,
    };
    const norm = normalize(manualItem, raw);
    out[key] = { raw, norm };
    return norm; // null -> 未填，维度不参与
  }
  let sum = 0;
  let den = 0;
  for (const item of dim.items) {
    if (!item.enabled) continue;
    const raw = rawOf(rec, item.key);
    const norm = normalize(item, raw);
    out[item.key] = { raw, norm };
    if (norm == null) continue; // skip：分子分母都不计 -> 等价于重新归一化
    sum += item.weight * norm;
    den += item.weight;
  }
  return den === 0 ? null : sum / den;
}

export function scoreProduct(card: CardConfig, product: Record<string, unknown>): ProductScore {
  const rec = toScorableRecord(product);
  const itemScores: Record<string, ItemScore> = {};
  const dimScores: Record<string, number | null> = {};

  let sum = 0;
  let den = 0;
  for (const dim of card.dimensions) {
    const ds = dimensionScore(dim, rec, itemScores);
    dimScores[dim.key] = ds;
    if (ds == null) continue; // 整维缺失 -> 不参与总分（分母也不计）
    sum += dim.weight * ds;
    den += dim.weight;
  }
  const total = den === 0 ? 0 : sum / den;
  const gatedReasons = checkGates(card, rec);

  return {
    total: Math.round(total * 10) / 10,
    dimScores: Object.fromEntries(
      Object.entries(dimScores).map(([k, v]) => [k, v == null ? null : Math.round(v * 10) / 10])
    ),
    itemScores,
    gated: gatedReasons.length > 0,
    gatedReasons,
  };
}

export interface RankedProduct<P> {
  product: P;
  score: ProductScore;
}

// 排序：命中红线的整组沉底，组内仍按总分排；非红线按总分降序
export function rankProducts<P extends Record<string, unknown>>(card: CardConfig, products: P[]): RankedProduct<P>[] {
  return products
    .map((product) => ({ product, score: scoreProduct(card, product) }))
    .sort((a, b) => {
      const g = Number(a.score.gated) - Number(b.score.gated);
      if (g !== 0) return g;
      return b.score.total - a.score.total;
    });
}
