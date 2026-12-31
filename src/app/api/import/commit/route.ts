import { NextRequest, NextResponse } from "next/server";
import { eq, isNull } from "drizzle-orm";
import { db, importBatches, importFieldMappings, products, productSources, dedupeCandidates } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { mapRows, TARGET_FIELDS, validateRow } from "@/lib/importer";
import { findMatch, normalizeTitle, type DedupSubject } from "@/lib/dedup";
import { getMatrix } from "@/lib/import-store";

const ALLOWED = TARGET_FIELDS.map((t) => t.key);

type Policy = "skip" | "overwrite" | "new";

// 第二步提交：按映射+冲突策略落库，疑似重复进待确认队列，出导入报告
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const entry = getMatrix(String(body.token ?? ""));
  if (!entry) return NextResponse.json({ error: "预览已过期，请重新解析文件/文本" }, { status: 400 });

  const mapping: Record<string, string> = body.mapping ?? {};
  const policy: Policy = (["skip", "overwrite", "new"] as Policy[]).includes(body.conflictPolicy)
    ? body.conflictPolicy
    : "skip";
  const usePhash = !!body.usePhash;
  const sourceName = String(body.sourceName ?? entry.sourceName);

  const mapped = mapRows(entry.matrix.header, entry.matrix.rows, mapping);

  const existing: DedupSubject[] = db
    .select({
      id: products.id,
      platform: products.platform,
      externalId: products.externalId,
      title: products.title,
      titleNorm: products.titleNorm,
      imagePhash: products.imagePhash,
    })
    .from(products)
    .where(isNull(products.mergedInto))
    .all();
  const existingById = new Map(existing.map((e) => [e.id!, e]));

  let success = 0;
  let skipped = 0;
  let failed = 0;
  let dupQueued = 0;
  const failedRows: Array<{ index: number; raw: string[]; reason: string }> = [];
  const skippedRows: Array<{ index: number; reason: string }> = [];

  for (const r of mapped) {
    const v = r.values;
    const valid = validateRow(v);
    if (!valid.ok) {
      failed++;
      failedRows.push({ index: r.index, raw: r.raw, reason: valid.reason ?? "校验失败" });
      continue;
    }

    const title = String(v.title);
    const titleNorm = normalizeTitle(title);
    const externalId = (v.externalId as string | null) ?? null;
    const subject: DedupSubject = { platform: "douyin", externalId, title, titleNorm, imagePhash: null };
    const match = findMatch(subject, existing, { usePhash });

    // L1 完全相同：按冲突策略处理
    if (match && match.level === 1) {
      if (policy === "skip") {
        skipped++;
        skippedRows.push({ index: r.index, reason: "平台+商品ID已存在，跳过" });
        continue;
      }
      if (policy === "overwrite") {
        const patch: Record<string, unknown> = { titleNorm, updatedAt: new Date() };
        for (const k of ALLOWED) if (v[k] != null) patch[k] = v[k];
        db.update(products).set(patch).where(eq(products.id, match.productId)).run();
        db.insert(productSources)
          .values({ productId: match.productId, sourceType: entry.mode, batchName: sourceName, detail: (v.url as string) ?? null })
          .run();
        // 同步本轮匹配池，保证批内后续判重看到新值
        const subj = existingById.get(match.productId);
        if (subj) {
          subj.title = title;
          subj.titleNorm = titleNorm;
          if (externalId) subj.externalId = externalId;
        }
        success++;
        continue;
      }
      // policy === 'new'：作为新商品插入（用户明确要分开），不入待确认队列
    }

    // 插入新商品
    const insert: Record<string, unknown> = {
      platform: "douyin",
      titleNorm,
      collectedCount: 1,
      status: "candidate",
    };
    for (const k of ALLOWED) if (v[k] != null) insert[k] = v[k];
    insert.title = title;

    const inserted = db.insert(products).values(insert as typeof products.$inferInsert).returning({ id: products.id }).all();
    const newId = inserted[0].id;
    db.insert(productSources)
      .values({ productId: newId, sourceType: entry.mode, batchName: sourceName, detail: (v.url as string) ?? null })
      .run();
    success++;

    // 新商品加入本轮匹配池（批内重复也能发现）
    existing.push({ id: newId, platform: "douyin", externalId, title, titleNorm, imagePhash: null });

    // L2/L3 疑似重复：进待确认队列（不自动合并）
    if (match && match.level >= 2) {
      const [left, right] = match.productId < newId ? [match.productId, newId] : [newId, match.productId];
      db.insert(dedupeCandidates)
        .values({
          leftProductId: left,
          rightProductId: right,
          level: match.level,
          similarity: match.similarity,
          reason: JSON.stringify(match.reason),
          status: "pending",
        })
        .onConflictDoNothing()
        .run();
      dupQueued++;
    }
  }

  // 映射模板
  let fieldMappingId: number | null = null;
  if (body.saveTemplate && body.templateName) {
    const ins = db
      .insert(importFieldMappings)
      .values({
        name: String(body.templateName),
        sourceType: body.sourceType ? String(body.sourceType) : null,
        mapping: JSON.stringify(mapping),
      })
      .returning({ id: importFieldMappings.id })
      .all();
    fieldMappingId = ins[0].id;
  }

  const batch = db
    .insert(importBatches)
    .values({
      sourceName,
      mode: entry.mode,
      rowsDetected: entry.matrix.rows.length,
      rowsSuccess: success,
      rowsSkipped: skipped,
      rowsFailed: failed,
      conflictPolicy: policy,
      fieldMappingId,
      report: JSON.stringify({ failedRows, skippedRows, dupQueued }),
      status: "done",
    })
    .returning({ id: importBatches.id })
    .all();

  return NextResponse.json({ batchId: batch[0].id, success, skipped, failed, dupQueued, failedRows });
}
