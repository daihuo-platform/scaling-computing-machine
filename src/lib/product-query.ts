// 商品查询辅助（服务端专用）：过滤、取数、上一版得分、行 DTO。
import { and, eq, inArray, isNull, like, or, type SQL } from "drizzle-orm";
import { db, products, productScores, scorecards } from "@/db";
import type { ProductScore } from "./scoring";

export interface QueryFilters {
  search?: string;
  category?: string;
  status?: string;
}

export function loadCard(scorecardId?: number | null) {
  if (scorecardId) {
    return db.select().from(scorecards).where(eq(scorecards.id, scorecardId)).get() ?? null;
  }
  return (
    db.select().from(scorecards).where(eq(scorecards.isDefault, true)).get() ??
    db.select().from(scorecards).get() ??
    null
  );
}

export function buildFilterWhere(filters: QueryFilters): SQL | undefined {
  const conds: SQL[] = [isNull(products.mergedInto)];
  if (filters.search) {
    const s = `%${filters.search}%`;
    const orCond = or(like(products.title, s), like(products.shopName, s));
    if (orCond) conds.push(orCond);
  }
  if (filters.category) conds.push(eq(products.category, filters.category));
  if (filters.status) conds.push(eq(products.status, filters.status));
  return and(...conds);
}

export function fetchFiltered(filters: QueryFilters) {
  return db.select().from(products).where(buildFilterWhere(filters)).all();
}

export type ProductRecord = typeof products.$inferSelect;

// 取某版本、指定商品的已落库总分（用于"上一版"对比）
export function fetchVersionScores(cardId: number, version: number, productIds: number[]): Map<number, number> {
  const m = new Map<number, number>();
  if (version < 1 || productIds.length === 0) return m;
  const rows = db
    .select({ pid: productScores.productId, total: productScores.totalScore })
    .from(productScores)
    .where(
      and(
        eq(productScores.scorecardId, cardId),
        eq(productScores.version, version),
        inArray(productScores.productId, productIds)
      )
    )
    .all();
  for (const r of rows) m.set(r.pid, r.total);
  return m;
}

export interface RowScore {
  total: number;
  dimScores: Record<string, number | null>;
  gated: boolean;
  gatedReasons: string[];
}

export interface ProductRow extends ProductRecord {
  score: RowScore | null;
  prevScore: number | null;
}

export function toRow(p: ProductRecord, score: ProductScore | null, prevScore: number | null): ProductRow {
  return {
    ...p,
    score: score
      ? { total: score.total, dimScores: score.dimScores, gated: score.gated, gatedReasons: score.gatedReasons }
      : null,
    prevScore,
  };
}
