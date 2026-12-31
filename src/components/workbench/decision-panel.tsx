"use client";

import * as React from "react";

interface TagStat {
  tag: string;
  selected: number;
  eliminated: number;
  total: number;
}
interface ReviewItem {
  productId: number;
  title: string;
  category: string | null;
  status: string;
  tag: string;
  note: string | null;
  daysAgo: number;
  salesThen: number;
  salesNow: number;
  salesDelta: number;
  commThen: number;
  commNow: number;
  commUp: boolean;
  salesUp: boolean;
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

export function DecisionPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [byTag, setByTag] = React.useState<TagStat[]>([]);
  const [totals, setTotals] = React.useState({ selected: 0, eliminated: 0 });
  const [review, setReview] = React.useState<ReviewItem[]>([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      try {
        const [s, r] = await Promise.all([
          (await fetch("/api/decisions/stats")).json(),
          (await fetch("/api/decisions/review")).json(),
        ]);
        setByTag(s.byTag ?? []);
        setTotals(s.totals ?? { selected: 0, eliminated: 0 });
        setReview(r.items ?? []);
      } finally {
        setLoading(false);
      }
    })();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">决策留痕</h2>
            <p className="text-xs text-muted-foreground">按理由标签统计 · 淘汰回头看（淘汰满30天且销量/佣金回升）</p>
          </div>
          <button className="rounded px-2 py-1 text-sm hover:bg-muted" onClick={onClose}>✕</button>
        </div>
        <div className="flex-1 space-y-5 overflow-auto p-4">
          {loading && <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>}

          {!loading && (
            <section>
              <h3 className="mb-2 text-sm font-medium">理由标签统计（定品 {totals.selected} · 淘汰 {totals.eliminated}）</h3>
              {byTag.length === 0 ? (
                <p className="text-xs text-muted-foreground">还没有决策记录。在列表选中商品后点「定品/淘汰」并填写理由。</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="border-b px-2 py-1">标签</th>
                      <th className="border-b px-2 py-1 text-right">定品</th>
                      <th className="border-b px-2 py-1 text-right">淘汰</th>
                      <th className="border-b px-2 py-1 text-right">合计</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byTag.map((r) => (
                      <tr key={r.tag}>
                        <td className="border-b px-2 py-1">{r.tag}</td>
                        <td className="border-b px-2 py-1 text-right tabular-nums text-green-600">{r.selected}</td>
                        <td className="border-b px-2 py-1 text-right tabular-nums text-destructive">{r.eliminated}</td>
                        <td className="border-b px-2 py-1 text-right tabular-nums font-medium">{r.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {!loading && (
            <section>
              <h3 className="mb-2 text-sm font-medium">淘汰回头看（{review.length}）</h3>
              {review.length === 0 ? (
                <p className="text-xs text-muted-foreground">暂无符合"淘汰满30天且回升"的商品。</p>
              ) : (
                <div className="space-y-2">
                  {review.map((it) => (
                    <div key={it.productId} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{it.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">#{it.productId} · {it.daysAgo}天前淘汰 · 标签：{it.tag}</span>
                      </div>
                      {it.note && <p className="mt-0.5 text-xs text-muted-foreground">"{it.note}"</p>}
                      <div className="mt-1 flex flex-wrap gap-3 text-xs">
                        {it.salesUp && (
                          <span className="text-green-600">
                            30日销量 {it.salesThen.toLocaleString()} → {it.salesNow.toLocaleString()}（+{it.salesDelta.toLocaleString()}）
                          </span>
                        )}
                        {it.commUp && (
                          <span className="text-green-600">佣金率 {pct(it.commThen)} → {pct(it.commNow)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
