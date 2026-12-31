"use client";

import * as React from "react";
import { toast } from "sonner";
import { toPng } from "html-to-image";

type Dir = "high" | "low" | "neutral" | "bool";
interface Metric {
  key: string;
  label: string;
  dir: Dir;
  fmt: (v: unknown) => string;
}
interface Block {
  title: string;
  metrics: Metric[];
}

const pct = (v: unknown) => (v == null ? "-" : `${(Number(v) * 100).toFixed(0)}%`);
const money = (v: unknown) => (v == null ? "-" : `¥${Number(v).toFixed(2)}`);
const num = (v: unknown) => (v == null ? "-" : String(Number(v)));
const int = (v: unknown) => (v == null ? "-" : Number(v).toLocaleString());
const txt = (v: unknown) => (v == null || v === "" ? "-" : String(v));
const bool = (v: unknown) => (v == null ? "-" : v ? "是" : "否");

const BLOCKS: Block[] = [
  {
    title: "基础信息",
    metrics: [
      { key: "category", label: "类目", dir: "neutral", fmt: txt },
      { key: "shopName", label: "店铺", dir: "neutral", fmt: txt },
      { key: "externalId", label: "平台ID", dir: "neutral", fmt: txt },
      { key: "price", label: "售价", dir: "neutral", fmt: (v) => (v == null ? "-" : `¥${Number(v)}`) },
    ],
  },
  {
    title: "价格与佣金",
    metrics: [
      { key: "commissionRate", label: "佣金率", dir: "high", fmt: pct },
      { key: "estimatedCommission", label: "单件预估佣金", dir: "high", fmt: money },
      { key: "sales30d", label: "30日销量", dir: "high", fmt: int },
      { key: "influencerCount", label: "带货达人数", dir: "low", fmt: int },
      { key: "competitorCount", label: "同款商品数", dir: "low", fmt: int },
    ],
  },
  {
    title: "风险与内容",
    metrics: [
      { key: "returnRate", label: "退货率", dir: "low", fmt: pct },
      { key: "shippingHours", label: "发货时效(h)", dir: "low", fmt: num },
      { key: "shopScore", label: "店铺体验分", dir: "high", fmt: num },
      { key: "filmabilityManual", label: "可拍性(1-5)", dir: "high", fmt: num },
      { key: "freeShipping", label: "是否包邮", dir: "bool", fmt: bool },
    ],
  },
];

interface CellStyle {
  best: boolean;
  worst: boolean;
  bold: boolean;
}

// 计算某指标行内各商品的高亮：最优/最差，极差>20% 加粗
function computeHighlight(items: Array<Record<string, unknown>>, m: Metric): CellStyle[] {
  const styles: CellStyle[] = items.map(() => ({ best: false, worst: false, bold: false }));
  if (m.dir === "neutral") return styles;

  if (m.dir === "bool") {
    const vals = items.map((it) => it[m.key]);
    const hasTrue = vals.some((v) => v === true || v === 1);
    const hasFalse = vals.some((v) => v === false || v === 0);
    if (hasTrue && hasFalse) {
      items.forEach((_, i) => {
        const v = vals[i];
        if (v === true || v === 1) styles[i].best = true;
        else if (v === false || v === 0) styles[i].worst = true;
      });
    }
    return styles;
  }

  const nums = items.map((it) => (it[m.key] == null ? null : Number(it[m.key])));
  const present = nums.filter((n): n is number => n != null && Number.isFinite(n));
  if (present.length < 2) return styles;
  const max = Math.max(...present);
  const min = Math.min(...present);
  const bestVal = m.dir === "high" ? max : min;
  const worstVal = m.dir === "high" ? min : max;
  const denom = Math.abs(min) > 1e-9 ? Math.abs(min) : Math.abs(max) > 1e-9 ? Math.abs(max) : 1;
  const spread = (max - min) / denom;
  const bold = spread > 0.2;
  nums.forEach((n, i) => {
    if (n == null) return;
    if (n === bestVal) styles[i].best = true;
    if (n === worstVal) styles[i].worst = true;
    if (bold) styles[i].bold = true;
  });
  return styles;
}

export function CompareView({ open, ids, onClose }: { open: boolean; ids: number[]; onClose: () => void }) {
  const [items, setItems] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(false);
  const gridRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open || ids.length < 2) return;
    (async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/products/compare?ids=${ids.join(",")}`);
        const d = await r.json();
        if (!r.ok) return toast.error(d.error ?? "加载失败");
        setItems(d.items ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, [open, ids]);

  async function exportImage() {
    if (!gridRef.current) return;
    try {
      const dataUrl = await toPng(gridRef.current, { pixelRatio: 2, backgroundColor: "#ffffff" });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `商品对比_${Date.now()}.png`;
      a.click();
      toast.success("已导出对比图");
    } catch {
      toast.error("导出失败");
    }
  }

  async function saveSnapshot() {
    const name = window.prompt("对比快照名称");
    if (!name?.trim()) return;
    const r = await fetch("/api/compare/snapshots", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), productIds: items.map((it) => Number(it.id)) }),
    });
    const d = await r.json();
    if (!r.ok) return toast.error(d.error ?? "保存失败");
    toast.success("对比快照已保存");
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">商品对比（{items.length}）</h2>
            <p className="text-xs text-muted-foreground">绿=该指标最优 · 红=最差 · 极差&gt;20% 加粗；佣金高为优、退货高为差</p>
          </div>
          <div className="flex items-center gap-2">
            <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted" onClick={saveSnapshot} disabled={items.length < 2}>保存快照</button>
            <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted" onClick={exportImage} disabled={items.length < 2}>导出图片</button>
            <button className="rounded px-2 py-1 text-sm hover:bg-muted" onClick={onClose}>✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {loading && <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>}
          {!loading && items.length >= 2 && (
            <div ref={gridRef} className="inline-block min-w-full rounded-lg border bg-background">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-20 min-w-[120px] border-b border-r bg-muted px-3 py-2 text-left text-xs font-semibold">指标</th>
                    {items.map((it) => (
                      <th key={String(it.id)} className="sticky top-0 z-10 min-w-[180px] border-b bg-muted px-3 py-2 text-left align-top">
                        <div className="text-xs text-muted-foreground">#{String(it.id)}</div>
                        <div className="max-w-[220px] text-sm font-medium leading-snug">{String(it.title)}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {BLOCKS.map((block) => (
                    <React.Fragment key={block.title}>
                      <tr>
                        <td colSpan={items.length + 1} className="sticky left-0 bg-secondary/40 px-3 py-1 text-xs font-semibold">
                          {block.title}
                        </td>
                      </tr>
                      {block.metrics.map((m) => {
                        const hl = computeHighlight(items, m);
                        return (
                          <tr key={m.key}>
                            <td className="sticky left-0 z-[5] border-b border-r bg-background px-3 py-1.5 text-xs text-muted-foreground">{m.label}</td>
                            {items.map((it, i) => {
                              const s = hl[i];
                              const color = s.best ? "text-green-600" : s.worst ? "text-destructive" : "";
                              return (
                                <td key={String(it.id)} className={`border-b px-3 py-1.5 tabular-nums ${color} ${s.bold ? "font-bold" : ""}`}>
                                  {m.fmt(it[m.key])}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
