// 导入解析：CSV/TSV/粘贴文本 + Excel(.xlsx)。字段映射自动猜 + 取值规整 + 校验。纯函数为主。
import * as XLSX from "xlsx";

export interface Matrix {
  header: string[];
  rows: string[][];
}

import { TARGET_FIELDS, type FieldType } from "./import-fields";
export { TARGET_FIELDS };

// 表头关键词 → 目标字段（自动猜映射）
const ALIASES: Record<string, string[]> = {
  title: ["标题", "商品名称", "品名", "名称", "title", "product"],
  category: ["类目", "分类", "category", "cate"],
  price: ["售价", "价格", "单价", "price", "客单"],
  commissionRate: ["佣金率", "佣金比例", "比例", "commission rate", "rate"],
  estimatedCommission: ["预估佣金", "预计佣金", "佣金金额", "佣金", "commission"],
  sales30d: ["30日销量", "月销", "销量", "sales", "30天"],
  sales7d: ["7日销量", "周销", "7天"],
  sales7dPrev: ["上7日", "前7日"],
  returnRate: ["退货率", "退款率", "return"],
  influencerCount: ["达人数", "带货达人", "达人"],
  competitorCount: ["同款", "竞品", "竞争"],
  shopName: ["店铺", "店名", "shop", "store"],
  shopScore: ["体验分", "店铺分", "dsr"],
  rating: ["评分", "星级", "rating"],
  categoryHeat: ["热度", "类目热度"],
  shippingHours: ["发货", "时效", "小时"],
  freeShipping: ["包邮", "运费"],
  topMonopoly: ["垄断", "头部"],
  hasTargetedHigh: ["定向", "高佣"],
  visualDiffPoints: ["差异点", "卖点"],
  needsProGear: ["器材", "设备"],
  hasBeforeAfter: ["前后", "对比"],
  filmabilityManual: ["可拍", "好拍"],
  url: ["链接", "url", "link"],
  externalId: ["商品id", "itemid", "编号", "id"],
};

function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 5);
  const counts: Record<string, number> = { "\t": 0, ",": 0, ";": 0 };
  for (const line of lines) {
    counts["\t"] += (line.match(/\t/g) ?? []).length;
    counts[","] += (line.match(/,/g) ?? []).length;
    counts[";"] += (line.match(/;/g) ?? []).length;
  }
  let best = ",";
  let bestN = -1;
  for (const [d, n] of Object.entries(counts)) {
    if (n > bestN) {
      bestN = n;
      best = d;
    }
  }
  return bestN > 0 ? best : ",";
}

// 带引号处理的 CSV/TSV 解析
function parseDelimited(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      cur.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      cur.push(field);
      field = "";
      if (cur.some((c) => c.trim() !== "")) rows.push(cur);
      cur = [];
    } else {
      field += ch;
    }
  }
  cur.push(field);
  if (cur.some((c) => c.trim() !== "")) rows.push(cur);
  return rows;
}

export function parseTextToMatrix(text: string): Matrix {
  const delim = detectDelimiter(text);
  const all = parseDelimited(text, delim);
  if (all.length === 0) return { header: [], rows: [] };
  const header = all[0].map((h, i) => (h.trim() ? h.trim() : `列${i + 1}`));
  const rows = all.slice(1);
  return { header, rows };
}

export function parseBase64XlsxToMatrix(base64: string): Matrix {
  const buf = Buffer.from(base64, "base64");
  const wb = XLSX.read(buf, { type: "buffer" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" });
  const nonEmpty = aoa.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  if (nonEmpty.length === 0) return { header: [], rows: [] };
  const header = nonEmpty[0].map((h, i) => (String(h ?? "").trim() ? String(h).trim() : `列${i + 1}`));
  const rows = nonEmpty.slice(1).map((r) => header.map((_, i) => String(r[i] ?? "")));
  return { header, rows };
}

// 自动猜映射：返回 { 目标字段: 表头名 }
export function guessMapping(header: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const taken = new Set<string>();
  // 按 ALIASES 键顺序，为每个目标字段找最匹配的未占用表头
  for (const field of Object.keys(ALIASES)) {
    const kws = ALIASES[field];
    let bestHeader: string | null = null;
    let bestScore = -1;
    for (const h of header) {
      if (taken.has(h)) continue;
      const hl = h.toLowerCase();
      for (const kw of kws) {
        if (hl.includes(kw.toLowerCase()) && kw.length > bestScore) {
          bestScore = kw.length;
          bestHeader = h;
        }
      }
    }
    if (bestHeader) {
      mapping[field] = bestHeader;
      taken.add(bestHeader);
    }
  }
  return mapping;
}

function toNumber(raw: string): number | null {
  const s = String(raw ?? "").replace(/[¥￥,\s]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function toRate(raw: string): number | null {
  const s = String(raw ?? "").trim();
  if (s === "") return null;
  if (s.endsWith("%")) {
    const n = Number(s.slice(0, -1));
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n / 100)) : null;
  }
  const n = toNumber(s);
  if (n == null) return null;
  // >1 视为百分数（如 20 表示 20%）
  return Math.min(1, Math.max(0, n > 1 ? n / 100 : n));
}

const TRUE_WORDS = ["是", "true", "1", "y", "yes", "包邮", "有", "√", "对"];
const FALSE_WORDS = ["否", "false", "0", "n", "no", "不包邮", "无", "×", "错"];

function toBool(raw: string): boolean | null {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "") return null;
  if (TRUE_WORDS.includes(s)) return true;
  if (FALSE_WORDS.includes(s)) return false;
  const n = toNumber(s);
  if (n != null) return n !== 0;
  return null;
}

export function coerceField(type: FieldType, raw: string): number | string | boolean | null {
  const s = String(raw ?? "").trim();
  switch (type) {
    case "int": {
      const n = toNumber(s);
      return n == null ? null : Math.round(n);
    }
    case "number":
      return toNumber(s);
    case "rate":
      return toRate(s);
    case "bool":
      return toBool(s);
    default:
      return s === "" ? null : s;
  }
}

export interface MappedRow {
  index: number; // 数据行序号（0 起，不含表头）
  raw: string[];
  values: Record<string, unknown>;
}

// 按映射把原始行转成目标字段对象
export function mapRows(header: string[], rows: string[][], mapping: Record<string, string>): MappedRow[] {
  const headerIndex: Record<string, number> = {};
  header.forEach((h, i) => (headerIndex[h] = i));
  return rows.map((raw, index) => {
    const values: Record<string, unknown> = {};
    for (const tf of TARGET_FIELDS) {
      const hName = mapping[tf.key];
      if (!hName || headerIndex[hName] == null) {
        values[tf.key] = null;
        continue;
      }
      values[tf.key] = coerceField(tf.type, raw[headerIndex[hName]] ?? "");
    }
    return { index, raw, values };
  });
}

export function validateRow(values: Record<string, unknown>): { ok: boolean; reason?: string } {
  const title = values.title;
  if (title == null || String(title).trim() === "") return { ok: false, reason: "缺少标题" };
  return { ok: true };
}
