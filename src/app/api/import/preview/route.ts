import { NextRequest, NextResponse } from "next/server";
import { isNull } from "drizzle-orm";
import { db, products } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { guessMapping, mapRows, parseBase64XlsxToMatrix, parseTextToMatrix, TARGET_FIELDS, validateRow } from "@/lib/importer";
import { findMatch, normalizeTitle, type DedupSubject } from "@/lib/dedup";
import { putMatrix } from "@/lib/import-store";

// 第一步预览：解析 + 自动猜映射 + 统计（识别行数/疑似重复/缺失字段）
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const mode: "file" | "paste" = body.mode === "file" ? "file" : "paste";
  const fileName: string = String(body.fileName ?? (mode === "paste" ? "粘贴文本" : "文件"));

  let matrix;
  try {
    if (mode === "file" && /\.xlsx?$/i.test(fileName) && body.contentBase64) {
      matrix = parseBase64XlsxToMatrix(String(body.contentBase64));
    } else {
      matrix = parseTextToMatrix(String(body.text ?? ""));
    }
  } catch (e) {
    return NextResponse.json({ error: `解析失败：${(e as Error).message}` }, { status: 400 });
  }
  if (!matrix.header.length || !matrix.rows.length) {
    return NextResponse.json({ error: "未识别到表头或数据行，请检查格式" }, { status: 400 });
  }

  const detected = guessMapping(matrix.header);
  const mapped = mapRows(matrix.header, matrix.rows, detected);
  const failedPreview = mapped.filter((r) => !validateRow(r.values).ok).length;

  // 疑似重复预览：与库内未合并商品做 L1/L2 匹配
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
  let dupPreview = 0;
  for (const r of mapped) {
    if (!validateRow(r.values).ok) continue;
    const subject: DedupSubject = {
      platform: "douyin",
      externalId: (r.values.externalId as string) ?? null,
      title: String(r.values.title),
      titleNorm: normalizeTitle(String(r.values.title)),
    };
    if (findMatch(subject, existing)) dupPreview++;
  }

  const missingRequired = TARGET_FIELDS.filter((f) => f.required && !detected[f.key]).map((f) => f.label);
  const token = putMatrix(matrix, mode, fileName);

  return NextResponse.json({
    token,
    header: matrix.header,
    rowCount: matrix.rows.length,
    detectedMapping: detected,
    dupPreview,
    failedPreview,
    missingRequired,
    sample: mapped.slice(0, 8).map((r) => r.values),
  });
}
