// 评分卡默认配置 + 字段目录（纯常量，无 DB 依赖，前后端共用）。
// 每个可评分子指标都在这里定义归一化区间与方向；界面可改，seed 用它建默认卡。
import type { CardConfig, DimensionConfig, Direction, GateConfig, ItemConfig } from "./scoring";

export interface FieldMeta {
  key: string; // 对应商品记录字段名（含派生字段 sales7dGrowth）
  label: string;
  direction: Direction;
  normLo: number | null;
  normHi: number | null;
  boolGood: number;
  boolBad: number;
  unit?: string;
  hint?: string;
}

// 归一化区间说明：
//  positive -> raw 从 lo 到 hi 映射 0~100，超出截断（越大越好）
//  reverse  -> raw 从 lo(好) 到 hi(差) 反向映射（越小越好）
//  boolean  -> 真=boolGood，假=boolBad
//  manual   -> 1~5 映射 0~100
export const FIELD_CATALOG: FieldMeta[] = [
  { key: "sales30d", label: "30日销量", direction: "positive", normLo: 0, normHi: 100000, boolGood: 100, boolBad: 0, unit: "件" },
  { key: "sales7dGrowth", label: "近7日销量增速", direction: "positive", normLo: 0, normHi: 0.5, boolGood: 100, boolBad: 0, unit: "比例", hint: "由 sales7d/sales7dPrev 算出，0.2=+20%" },
  { key: "categoryHeat", label: "类目热度", direction: "positive", normLo: 0, normHi: 100, boolGood: 100, boolBad: 0 },
  { key: "influencerCount", label: "带货达人数", direction: "reverse", normLo: 0, normHi: 8000, boolGood: 100, boolBad: 0, unit: "人", hint: "越少竞争越小，反向计分" },
  { key: "competitorCount", label: "同款商品数", direction: "reverse", normLo: 0, normHi: 200, boolGood: 100, boolBad: 0, unit: "个" },
  { key: "topMonopoly", label: "头部账号已垄断", direction: "boolean", normLo: null, normHi: null, boolGood: 0, boolBad: 100, hint: "垄断=差(0)，未垄断=好(100)" },
  { key: "commissionRate", label: "佣金率", direction: "positive", normLo: 0.05, normHi: 0.3, boolGood: 100, boolBad: 0, unit: "比例", hint: "存储为 0~1，0.2=20%" },
  { key: "estimatedCommission", label: "单件预估佣金", direction: "positive", normLo: 0, normHi: 50, boolGood: 100, boolBad: 0, unit: "元" },
  { key: "hasTargetedHigh", label: "有定向高佣", direction: "boolean", normLo: null, normHi: null, boolGood: 100, boolBad: 0 },
  { key: "returnRate", label: "退货率", direction: "reverse", normLo: 0, normHi: 0.25, boolGood: 100, boolBad: 0, unit: "比例", hint: "越低越好，反向计分" },
  { key: "shippingHours", label: "发货时效", direction: "reverse", normLo: 12, normHi: 120, boolGood: 100, boolBad: 0, unit: "小时", hint: "越快越好，反向计分" },
  { key: "freeShipping", label: "包邮", direction: "boolean", normLo: null, normHi: null, boolGood: 100, boolBad: 0 },
  { key: "shopScore", label: "店铺体验分", direction: "positive", normLo: 3, normHi: 5, boolGood: 100, boolBad: 0, hint: "越高越好（默认正向；如需反向可在界面切方向）" },
  { key: "visualDiffPoints", label: "可视化差异点数", direction: "positive", normLo: 0, normHi: 5, boolGood: 100, boolBad: 0 },
  { key: "needsProGear", label: "需专业器材", direction: "boolean", normLo: null, normHi: null, boolGood: 0, boolBad: 100, hint: "需器材=难拍(0)，不需=好拍(100)" },
  { key: "hasBeforeAfter", label: "有使用前后对比", direction: "boolean", normLo: null, normHi: null, boolGood: 100, boolBad: 0 },
  { key: "filmabilityManual", label: "内容可拍性(手填1-5)", direction: "manual", normLo: null, normHi: null, boolGood: 100, boolBad: 0 },
];

export const FIELD_MAP: Record<string, FieldMeta> = Object.fromEntries(FIELD_CATALOG.map((f) => [f.key, f]));

interface DimSeed {
  key: string;
  name: string;
  weight: number;
  scoreMode: "computed" | "manual";
  manualKey?: string;
  items: Array<{ key: string; weight: number }>;
}

export const DEFAULT_DIMENSIONS: DimSeed[] = [
  {
    key: "demand", name: "需求强度", weight: 30, scoreMode: "computed",
    items: [
      { key: "sales30d", weight: 50 },
      { key: "sales7dGrowth", weight: 30 },
      { key: "categoryHeat", weight: 20 },
    ],
  },
  {
    key: "competition", name: "竞争程度", weight: 20, scoreMode: "computed",
    items: [
      { key: "influencerCount", weight: 40 },
      { key: "competitorCount", weight: 30 },
      { key: "topMonopoly", weight: 30 },
    ],
  },
  {
    key: "commission", name: "佣金空间", weight: 25, scoreMode: "computed",
    items: [
      { key: "commissionRate", weight: 45 },
      { key: "estimatedCommission", weight: 35 },
      { key: "hasTargetedHigh", weight: 20 },
    ],
  },
  {
    key: "fulfillment", name: "履约风险", weight: 15, scoreMode: "computed",
    items: [
      { key: "returnRate", weight: 40 },
      { key: "shippingHours", weight: 25 },
      { key: "freeShipping", weight: 15 },
      { key: "shopScore", weight: 20 },
    ],
  },
  {
    key: "filmability", name: "内容可拍性", weight: 10, scoreMode: "manual", manualKey: "filmabilityManual",
    items: [],
  },
];

export const DEFAULT_GATES: GateConfig[] = [
  { field: "commissionRate", op: "<", threshold: 0.05, label: "佣金率低于5%", enabled: true },
];

export function buildItem(key: string, weight: number, enabled = true): ItemConfig {
  const meta = FIELD_MAP[key];
  if (!meta) throw new Error(`未知评分字段：${key}`);
  return {
    key,
    name: meta.label,
    direction: meta.direction,
    normLo: meta.normLo,
    normHi: meta.normHi,
    boolGood: meta.boolGood,
    boolBad: meta.boolBad,
    weight,
    missingPolicy: "skip",
    enabled,
  };
}

export function buildDimension(d: DimSeed): DimensionConfig {
  return {
    key: d.key,
    name: d.name,
    weight: d.weight,
    scoreMode: d.scoreMode,
    manualKey: d.manualKey,
    items: d.items.map((it) => buildItem(it.key, it.weight)),
  };
}

// 默认评分卡配置（未落库时用于预览兜底）
export function buildDefaultCardConfig(): CardConfig {
  return {
    dimensions: DEFAULT_DIMENSIONS.map(buildDimension),
    gates: DEFAULT_GATES.map((g) => ({ ...g })),
  };
}
