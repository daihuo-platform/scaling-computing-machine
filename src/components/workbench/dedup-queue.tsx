"use client";

import * as React from "react";
import { toast } from "sonner";

const H = { "content-type": "application/json" };

interface Prod {
  id: number;
  title: string;
  category: string | null;
  price: number | null;
  commissionRate: number | null;
  sales30d: number | null;
  shopName: string | null;
  collectedCount: number | null;
  platform: string | null;
  externalId: string | null;
  createdAt: string | null;
}
interface Item {
  id: number;
  level: 1 | 2 | 3;
  similarity: number;
  reason: Record<string, unknown>;
  left: Prod;
  right: Prod;
}

const LEVEL_LABEL: Record<number, string> = { 1: "L1 平台+ID", 2: "L2 标题相似", 3: "L3 主图相似" };

function reasonText(it: Item): string {
  const r = it.reason;
  if (it.level === 1) return String(r.note ?? "平台+商品ID完全相同");
  if (it.level === 2) {
    const common = Array.isArray(r.common) ? (r.common as string[]).join(" ") : "";
    return `标题相似度 ${((r.titleSim as number) ?? it.similarity).toFixed(3)}${common ? ` · 共享词：${common}` : ""}`;
  }
  return `主图 pHash 汉明距离 ${(r.phashDistance as number) ?? it.similarity}`;
}

function ProdCard({ p, tag }: { p: Prod; tag: string }) {
  return (
    <div className="flex-1 rounded-lg border p-3">
      <div className="mb-1 flex items-center gap-2">
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{tag}</span>
        <span className="text-xs text-muted-foreground">#{p.id} · 收录 {p.collectedCount ?? 1} 次</span>
      </div>
      <div className="mb-2 text-sm font-medium leading-snug">{p.title}</div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>类目：{p.category ?? "-"}</span>
        <span>店铺：{p.shopName ?? "-"}</span>
        <span>售价：{p.price != null ? `¥${p.price}` : "-"}</span>
        <span>佣金率：{p.commissionRate != null ? `${(p.commissionRate * 100).toFixed(0)}%` : "-"}</span>
        <span>30日销量：{p.sales30d != null ? p.sales30d.toLocaleString() : "-"}</span>
        <span>平台ID：{p.externalId ?? "-"}</span>
      </div>
    </div>
  );
}

export function DedupQueue({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const [items, setItems] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const { items: it } = await (await fetch("/api/dedupe/queue")).json();
      setItems(it ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) load();
  }, [open, load]);

  async function resolve(id: number, decision: "dup" | "notdup") {
    setBusyId(id);
    try {
      const r = await fetch(`/api/dedupe/${id}/resolve`, { method: "POST", headers: H, body: JSON.stringify({ decision }) });
      const d = await r.json();
      if (!r.ok) return toast.error(d.error ?? "操作失败");
      setItems((list) => list.filter((x) => x.id !== id));
      toast.success(decision === "dup" ? "已合并（保留最早记录）" : "已标记为不同商品");
      onChanged();
    } finally {
      setBusyId(null);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">去重待确认队列（{items.length}）</h2>
            <p className="text-xs text-muted-foreground">疑似重复不自动合并，逐对确认；「是同一个」保留最早记录并累加收录次数</p>
          </div>
          <button className="rounded px-2 py-1 text-sm hover:bg-muted" onClick={onClose}>✕</button>
        </div>
        <div className="flex-1 space-y-4 overflow-auto p-4">
          {loading && <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>}
          {!loading && items.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">没有待确认的重复项</p>}
          {items.map((it) => (
            <div key={it.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-700">{LEVEL_LABEL[it.level]}</span>
                <span className="text-muted-foreground">{reasonText(it)}</span>
              </div>
              <div className="flex flex-col gap-2 md:flex-row">
                <ProdCard p={it.left} tag="较早" />
                <div className="flex items-center justify-center text-muted-foreground md:w-6">⇄</div>
                <ProdCard p={it.right} tag="较新" />
              </div>
              <div className="flex justify-end gap-2">
                <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50" disabled={busyId === it.id} onClick={() => resolve(it.id, "notdup")}>不是同一个</button>
                <button className="rounded-lg px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground disabled:opacity-50" disabled={busyId === it.id} onClick={() => resolve(it.id, "dup")}>是同一个（合并）</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
