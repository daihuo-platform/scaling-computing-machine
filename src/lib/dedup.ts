// 去重判定：三级（平台+ID / 标题归一化相似度 / 主图 pHash 汉明距离）。
// 纯函数，不依赖 DB。

// 营销词：归一化时剔除，避免"包邮/爆款"干扰判重
const MARKETING_WORDS = [
  "包邮", "正品", "旗舰", "旗舰店", "官方", "新款", "爆款", "限时", "特价", "抢购", "热卖", "直销",
  "厂家", "批发", "网红", "同款", " ins", "ins风", "送礼", "礼盒", "装", "套装",
];

// 全角→半角
function fullToHalf(s: string): string {
  return s
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, " ");
}

// 标题归一化：去空格/全半角/emoji/营销词/标点，只留 中文+字母+数字
export function normalizeTitle(title: string): string {
  let s = fullToHalf(String(title ?? "").toLowerCase());
  // 只保留中日韩文字、字母、数字（去掉空格、标点、emoji、符号）
  s = s.replace(/[^\u4e00-\u9fa5a-z0-9]/g, "");
  for (const w of MARKETING_WORDS) {
    if (w.trim()) s = s.split(w.trim()).join("");
  }
  return s;
}

function bigrams(s: string): string[] {
  if (s.length < 2) return s ? [s] : [];
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}

// Dice 系数（字符二元组），中文友好、无需分词库
export function diceSimilarity(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  if (A.length === 0 || B.length === 0) return 0;
  const countB = new Map<string, number>();
  for (const g of B) countB.set(g, (countB.get(g) ?? 0) + 1);
  let inter = 0;
  for (const g of A) {
    const c = countB.get(g) ?? 0;
    if (c > 0) {
      inter++;
      countB.set(g, c - 1);
    }
  }
  return (2 * inter) / (A.length + B.length);
}

// 两个标题的共享二元组（用于"相似原因"展示）
export function commonBigrams(a: string, b: string, limit = 6): string[] {
  const setB = new Set(bigrams(b));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const g of bigrams(a)) {
    if (setB.has(g) && !seen.has(g)) {
      seen.add(g);
      out.push(g);
      if (out.length >= limit) break;
    }
  }
  return out;
}

// pHash（64bit hex）汉明距离
export function hammingDistance(hexA: string, hexB: string): number {
  if (!hexA || !hexB || hexA.length !== hexB.length) return Number.MAX_SAFE_INTEGER;
  let dist = 0;
  for (let i = 0; i < hexA.length; i++) {
    let x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

export interface DedupMatch {
  level: 1 | 2 | 3;
  similarity: number; // L2: 0~1 相似度; L3: 汉明距离; L1: 1
  reason: Record<string, unknown>;
  productId: number;
}

export interface DedupSubject {
  id?: number;
  platform?: string | null;
  externalId?: string | null;
  title: string;
  titleNorm?: string | null;
  imagePhash?: string | null;
}

export interface DedupOptions {
  simThreshold?: number; // L2 阈值，默认 0.9
  phashThreshold?: number; // L3 汉明距离上限，默认 10
  usePhash?: boolean; // L3 开关，默认 false（需先有 imagePhash）
}

// 在已有商品里找最佳匹配；existing 应已排除 merged 与 not_dup 对（由调用方过滤）
export function findMatch(subject: DedupSubject, existing: DedupSubject[], opts: DedupOptions = {}): DedupMatch | null {
  const simThreshold = opts.simThreshold ?? 0.9;
  const phashThreshold = opts.phashThreshold ?? 10;
  const usePhash = opts.usePhash ?? false;
  const sNorm = subject.titleNorm ?? normalizeTitle(subject.title);

  let best: DedupMatch | null = null;
  for (const e of existing) {
    if (subject.id != null && e.id === subject.id) continue;
    // L1: 平台 + 商品 ID 完全相同
    if (subject.platform && subject.externalId && e.platform === subject.platform && e.externalId === subject.externalId) {
      return { level: 1, similarity: 1, reason: { note: "平台+商品ID完全相同" }, productId: e.id! };
    }
    // L2: 标题归一化相似度
    const eNorm = e.titleNorm ?? normalizeTitle(e.title);
    const sim = diceSimilarity(sNorm, eNorm);
    if (sim > simThreshold) {
      if (!best || best.level > 2 || (best.level === 2 && sim > best.similarity)) {
        best = {
          level: 2,
          similarity: Math.round(sim * 1000) / 1000,
          reason: { titleSim: Math.round(sim * 1000) / 1000, common: commonBigrams(sNorm, eNorm) },
          productId: e.id!,
        };
      }
      continue;
    }
    // L3: 主图 pHash
    if (usePhash && subject.imagePhash && e.imagePhash) {
      const dist = hammingDistance(subject.imagePhash, e.imagePhash);
      if (dist <= phashThreshold) {
        if (!best || best.level > 3 || (best.level === 3 && dist < best.similarity)) {
          best = { level: 3, similarity: dist, reason: { phashDistance: dist }, productId: e.id! };
        }
      }
    }
  }
  return best;
}
