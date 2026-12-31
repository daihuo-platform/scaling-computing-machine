"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { CardConfig } from "@/lib/scoring";
import { FIELD_MAP } from "@/lib/scoring-config";
import { LogoutButton } from "@/components/logout-button";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ImportPanel } from "@/components/workbench/import-panel";
import { DedupQueue } from "@/components/workbench/dedup-queue";
import { CompareView } from "@/components/workbench/compare-view";
import { DecisionDialog } from "@/components/workbench/decision-dialog";
import { DecisionPanel } from "@/components/workbench/decision-panel";

const H = { "content-type": "application/json" };

interface RowScore {
  total: number;
  dimScores: Record<string, number | null>;
  gated: boolean;
  gatedReasons: string[];
}
interface Row {
  id: number;
  title: string;
  category: string | null;
  price: number | null;
  commissionRate: number | null;
  estimatedCommission: number | null;
  sales30d: number | null;
  returnRate: number | null;
  influencerCount: number | null;
  shopName: string | null;
  status: string;
  filmabilityManual: number | null;
  score: RowScore | null;
  prevScore: number | null;
  [k: string]: unknown;
}
interface CardMeta {
  id: number;
  name: string;
  currentVersion: number;
  isDefault: boolean | null;
  boundCategories: string | null;
}
interface ColDef {
  key: string;
  label: string;
  numeric?: boolean;
}

const ALL_COLS: ColDef[] = [
  { key: "score", label: "得分", numeric: true },
  { key: "title", label: "标题" },
  { key: "category", label: "类目" },
  { key: "price", label: "售价", numeric: true },
  { key: "commissionRate", label: "佣金率", numeric: true },
  { key: "estimatedCommission", label: "预估佣金", numeric: true },
  { key: "sales30d", label: "30日销量", numeric: true },
  { key: "returnRate", label: "退货率", numeric: true },
  { key: "influencerCount", label: "达人数", numeric: true },
  { key: "filmabilityManual", label: "可拍性", numeric: true },
  { key: "status", label: "状态" },
];

const STATUS_LABEL: Record<string, string> = {
  candidate: "候选",
  selected: "已定",
  running: "在跑",
  eliminated: "已淘汰",
};
const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  candidate: "outline",
  selected: "secondary",
  running: "default",
  eliminated: "destructive",
};

const pct = (x: number | null | undefined) => (x == null ? "-" : `${(x * 100).toFixed(0)}%`);
const money = (x: number | null | undefined) => (x == null ? "-" : `¥${x}`);
const int = (x: number | null | undefined) => (x == null ? "-" : x.toLocaleString());

export function SelectionWorkbench({ username }: { username: string }) {
  const [cards, setCards] = React.useState<CardMeta[]>([]);
  const [cardId, setCardId] = React.useState<number | null>(null);
  const [cardMeta, setCardMeta] = React.useState<CardMeta | null>(null);
  const [config, setConfig] = React.useState<CardConfig | null>(null);

  const [rows, setRows] = React.useState<Row[]>([]);
  const [total, setTotal] = React.useState(0);
  const [categories, setCategories] = React.useState<string[]>([]);
  const [filters, setFilters] = React.useState({ search: "", category: "", status: "" });
  const [sort, setSort] = React.useState<{ field: string; dir: "asc" | "desc" }>({ field: "score", dir: "desc" });
  const [page, setPage] = React.useState(0);
  const [pageSize, setPageSize] = React.useState(50);

  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [cursor, setCursor] = React.useState(0);

  const [colOrder, setColOrder] = React.useState<string[]>(ALL_COLS.map((c) => c.key));
  const [visibleCols, setVisibleCols] = React.useState<string[]>(ALL_COLS.map((c) => c.key));
  const [frozen, setFrozen] = React.useState(true);
  const [showColPanel, setShowColPanel] = React.useState(false);
  const [showNorm, setShowNorm] = React.useState(false);

  const [views, setViews] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(false);
  const tableRef = React.useRef<HTMLDivElement>(null);
  const dragKey = React.useRef<string | null>(null);

  const [showImport, setShowImport] = React.useState(false);
  const [showQueue, setShowQueue] = React.useState(false);
  const [queueCount, setQueueCount] = React.useState(0);

  const [showCompare, setShowCompare] = React.useState(false);
  const [showDecision, setShowDecision] = React.useState(false);
  const [pendingDecision, setPendingDecision] = React.useState<"selected" | "eliminated">("selected");
  const [decisionBusy, setDecisionBusy] = React.useState(false);
  const [showDecisionPanel, setShowDecisionPanel] = React.useState(false);

  const refreshQueueCount = React.useCallback(async () => {
    const { count } = await (await fetch("/api/dedupe/queue")).json();
    setQueueCount(count ?? 0);
  }, []);

  React.useEffect(() => {
    refreshQueueCount();
  }, [refreshQueueCount]);

  // 载入评分卡列表 + 视图
  React.useEffect(() => {
    (async () => {
      const { cards: c } = await (await fetch("/api/scorecards")).json();
      setCards(c ?? []);
      const active = (c ?? []).find((x: CardMeta) => x.isDefault) ?? (c ?? [])[0];
      if (active) setCardId(active.id);
      const { views: v } = await (await fetch("/api/views")).json();
      setViews(v ?? []);
    })();
  }, []);

  // 切换评分卡 -> 载入配置
  React.useEffect(() => {
    if (!cardId) return;
    (async () => {
      const { card, config: cfg } = await (await fetch(`/api/scorecards/${cardId}`)).json();
      setCardMeta(card);
      setConfig(cfg);
      setPage(0);
    })();
  }, [cardId]);

  const runQuery = React.useCallback(async () => {
    if (!cardId || !config) return;
    setLoading(true);
    try {
      const res = await fetch("/api/products/query", {
        method: "POST",
        headers: H,
        body: JSON.stringify({ scorecardId: cardId, config, filters, sort, page, pageSize }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "查询失败");
        return;
      }
      setRows(data.rows);
      setTotal(data.total);
      setCategories(data.categories ?? []);
      setCardMeta((m) => (m ? { ...m, currentVersion: data.currentVersion } : m));
      setCursor(0);
    } finally {
      setLoading(false);
    }
  }, [cardId, config, filters, sort, page, pageSize]);

  // 防抖查询：权重/筛选/排序/翻页变化后 250ms 触发（实时预览，不落库）
  React.useEffect(() => {
    const t = setTimeout(runQuery, 250);
    return () => clearTimeout(t);
  }, [runQuery]);

  // ---- 配置编辑 ----
  const updateDim = (key: string, patch: Partial<CardConfig["dimensions"][number]>) =>
    setConfig((c) => (c ? { ...c, dimensions: c.dimensions.map((d) => (d.key === key ? { ...d, ...patch } : d)) } : c));
  const updateItem = (dimKey: string, itemKey: string, patch: Record<string, unknown>) =>
    setConfig((c) =>
      c
        ? {
            ...c,
            dimensions: c.dimensions.map((d) =>
              d.key === dimKey ? { ...d, items: d.items.map((it) => (it.key === itemKey ? { ...it, ...patch } : it)) } : d
            ),
          }
        : c
    );
  const updateGate = (idx: number, patch: Record<string, unknown>) =>
    setConfig((c) => (c ? { ...c, gates: c.gates.map((g, i) => (i === idx ? { ...g, ...patch } : g)) } : c));

  const weightSum = config ? config.dimensions.reduce((s, d) => s + d.weight, 0) : 0;

  async function commit() {
    if (!cardId || !config) return;
    const note = `调整权重/区间 → v${(cardMeta?.currentVersion ?? 0) + 1}`;
    const r = await fetch(`/api/scorecards/${cardId}/commit`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ config, changeNote: note }),
    });
    const d = await r.json();
    if (!r.ok) return toast.error(d.error ?? "落库失败");
    toast.success(`已落库 v${d.version}，重算 ${d.scored} 个商品`);
    const { card } = await (await fetch(`/api/scorecards/${cardId}`)).json();
    setCardMeta(card);
    runQuery();
  }

  async function newCard() {
    const name = window.prompt('新评分卡名称（如"美妆套""家居套"）');
    if (!name?.trim()) return;
    const r = await fetch("/api/scorecards", {
      method: "POST",
      headers: H,
      body: JSON.stringify({ name: name.trim(), baseScorecardId: cardId }),
    });
    const d = await r.json();
    if (!r.ok) return toast.error(d.error ?? "创建失败");
    const { cards: c } = await (await fetch("/api/scorecards")).json();
    setCards(c);
    setCardId(d.id);
    toast.success(`已创建"${name}"（复制自当前卡的维度与区间）`);
  }

  async function saveView() {
    const name = window.prompt("视图名称");
    if (!name?.trim()) return;
    await fetch("/api/views", {
      method: "POST",
      headers: H,
      body: JSON.stringify({ name: name.trim(), visibleCols, colOrder, frozenCols: frozen ? 2 : 0, filters, sort }),
    });
    const { views: v } = await (await fetch("/api/views")).json();
    setViews(v);
    toast.success("视图已保存");
  }

  function applyView(v: Record<string, unknown>) {
    try {
      if (v.visibleCols) setVisibleCols(JSON.parse(v.visibleCols as string));
      if (v.colOrder) setColOrder(JSON.parse(v.colOrder as string));
      setFrozen(Number(v.frozenCols ?? 0) >= 2);
      if (v.filters) setFilters(JSON.parse(v.filters as string));
      if (v.sort) setSort(JSON.parse(v.sort as string));
      setPage(0);
    } catch {
      toast.error("视图数据损坏");
    }
  }

  function currentIds(): number[] {
    return selected.size ? Array.from(selected) : rows[cursor] ? [rows[cursor].id] : [];
  }

  function requestDecide(status: "selected" | "eliminated") {
    if (!currentIds().length) return toast.error("请先选中或定位到一行");
    setPendingDecision(status);
    setShowDecision(true);
  }

  async function confirmDecide(tag: string, note: string) {
    const ids = currentIds();
    if (!ids.length) return;
    setDecisionBusy(true);
    try {
      const r = await fetch("/api/decisions", {
        method: "POST",
        headers: H,
        body: JSON.stringify({ ids, decision: pendingDecision, tag, note }),
      });
      const d = await r.json();
      if (!r.ok) return toast.error(d.error ?? "提交失败");
      setRows((rs) => rs.map((x) => (ids.includes(x.id) ? { ...x, status: pendingDecision } : x)));
      setSelected(new Set());
      setShowDecision(false);
      toast.success(`${pendingDecision === "selected" ? "定品" : "淘汰"} ${ids.length} 个（${tag}）`);
    } finally {
      setDecisionBusy(false);
    }
  }

  async function setFilmability(id: number, val: number | null) {
    await fetch(`/api/products/${id}`, {
      method: "PATCH",
      headers: H,
      body: JSON.stringify({ filmabilityManual: val }),
    });
    runQuery();
  }

  function toggleSort(field: string) {
    setSort((s) => (s.field === field ? { field, dir: s.dir === "desc" ? "asc" : "desc" } : { field, dir: "desc" }));
    setPage(0);
  }

  function reorderCols(from: string, to: string) {
    setColOrder((order) => {
      const next = order.filter((k) => k !== from);
      const idx = next.indexOf(to);
      next.splice(idx < 0 ? next.length : idx, 0, from);
      return next;
    });
  }

  // 键盘：↑↓ 切行、空格选中、D 定品、X 淘汰
  function onKeyDown(e: React.KeyboardEvent) {
    if (!rows.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(rows.length - 1, c + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === " ") {
      e.preventDefault();
      const id = rows[cursor]?.id;
      if (id != null)
        setSelected((s) => {
          const n = new Set(s);
          n.has(id) ? n.delete(id) : n.add(id);
          return n;
        });
    } else if (e.key === "d" || e.key === "D") {
      e.preventDefault();
      requestDecide("selected");
    } else if (e.key === "x" || e.key === "X") {
      e.preventDefault();
      requestDecide("eliminated");
    }
  }

  React.useEffect(() => {
    const el = document.getElementById(`prow-${rows[cursor]?.id}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor, rows]);

  const shownCols = colOrder.filter((k) => visibleCols.includes(k));
  const colByKey = Object.fromEntries(ALL_COLS.map((c) => [c.key, c]));
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  function renderCell(r: Row, key: string) {
    switch (key) {
      case "score": {
        const s = r.score;
        if (!s) return <span className="text-muted-foreground">-</span>;
        const delta = r.prevScore != null ? Math.round((s.total - r.prevScore) * 10) / 10 : null;
        return (
          <div className="flex items-center gap-1.5">
            <span className={`font-bold tabular-nums ${s.gated ? "text-destructive" : ""}`}>{s.total.toFixed(1)}</span>
            {delta != null && delta !== 0 && (
              <span className={`text-xs tabular-nums ${delta > 0 ? "text-green-600" : "text-muted-foreground"}`}>
                {delta > 0 ? "▲" : "▼"}{Math.abs(delta)}
              </span>
            )}
            {s.gated && (
              <Badge variant="destructive" title={s.gatedReasons.join("、")}>
                红线
              </Badge>
            )}
          </div>
        );
      }
      case "title":
        return (
          <span className="block max-w-[320px] truncate font-medium" title={r.title}>
            {r.title}
          </span>
        );
      case "category":
        return r.category ?? "-";
      case "price":
        return <span className="tabular-nums">{money(r.price)}</span>;
      case "commissionRate":
        return <span className="tabular-nums">{pct(r.commissionRate)}</span>;
      case "estimatedCommission":
        return <span className="tabular-nums">{r.estimatedCommission != null ? `¥${r.estimatedCommission.toFixed(2)}` : "-"}</span>;
      case "sales30d":
        return <span className="tabular-nums">{int(r.sales30d)}</span>;
      case "returnRate":
        return <span className={`tabular-nums ${(r.returnRate ?? 0) > 0.15 ? "text-destructive font-semibold" : ""}`}>{pct(r.returnRate)}</span>;
      case "influencerCount":
        return <span className="tabular-nums">{int(r.influencerCount)}</span>;
      case "filmabilityManual":
        return (
          <select
            className="h-6 rounded border border-input bg-transparent px-1 text-xs"
            value={r.filmabilityManual ?? ""}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setFilmability(r.id, e.target.value === "" ? null : Number(e.target.value))}
          >
            <option value="">未填</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        );
      case "status":
        return <Badge variant={STATUS_VARIANT[r.status] ?? "outline"}>{STATUS_LABEL[r.status] ?? r.status}</Badge>;
      default:
        return String(r[key] ?? "-");
    }
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4">
      <Toaster richColors position="top-center" />
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">选品工作台</h1>
          <p className="text-sm text-muted-foreground">
            登录用户：{username} · M1 选品引擎 · 得分从商品字段算出，可解释到子指标
          </p>
        </div>
        <nav className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
            导入
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowQueue(true)}>
            去重队列{queueCount > 0 ? `（${queueCount}）` : ""}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowDecisionPanel(true)}>
            决策留痕
          </Button>
          <Link href="/products" className="text-sm font-medium">
            商品
          </Link>
          <LogoutButton />
        </nav>
      </header>

      {/* 评分卡面板 */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">评分卡</CardTitle>
            <div className="flex items-center gap-2">
              <select
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
                value={cardId ?? ""}
                onChange={(e) => setCardId(Number(e.target.value))}
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}（v{c.currentVersion}）
                  </option>
                ))}
              </select>
              <Button variant="outline" size="sm" onClick={newCard}>
                新建卡
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowNorm((v) => !v)}>
                {showNorm ? "收起归一化" : "改归一化区间"}
              </Button>
              <Button size="sm" onClick={commit} disabled={!config}>
                确认落库（生成新版本）
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {config && (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                {config.dimensions.map((d) => (
                  <div key={d.key} className="rounded-lg border p-2">
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-medium">{d.name}</span>
                      <span className="tabular-nums text-muted-foreground">{d.weight}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={d.weight}
                      onChange={(e) => updateDim(d.key, { weight: Number(e.target.value) })}
                      className="w-full accent-primary"
                    />
                    <div className="mt-1 text-xs text-muted-foreground">
                      {d.scoreMode === "manual" ? "手填 1~5" : `${d.items.length} 个子指标`}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span className={weightSum === 100 ? "text-muted-foreground" : "font-semibold text-destructive"}>
                  权重合计：{weightSum}
                  {weightSum !== 100 && "（建议=100，不等时按占比归一）"}
                </span>
                <span className="text-muted-foreground">·</span>
                <span className="text-muted-foreground">红线（一票否决，命中沉底）：</span>
                {config.gates.map((g, i) => (
                  <label key={i} className="flex items-center gap-1 rounded border px-2 py-0.5">
                    <input type="checkbox" checked={g.enabled} onChange={(e) => updateGate(i, { enabled: e.target.checked })} />
                    <span className="text-xs">
                      {g.label}（{g.field} {g.op} {g.threshold}）
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      className="h-5 w-14 rounded border border-input bg-transparent px-1 text-xs"
                      value={g.threshold}
                      onChange={(e) => updateGate(i, { threshold: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>

              {showNorm && (
                <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">
                    改子指标的归一化区间/方向/权重：positive 从 lo→hi 映射 0~100；reverse 反向；boolean 真/假分别给分。比例类字段以小数存（0.2=20%）。
                  </p>
                  {config.dimensions.map((d) =>
                    d.scoreMode === "manual" ? (
                      <div key={d.key} className="text-sm">
                        <span className="font-medium">{d.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">手填维度：列表中"可拍性"列直接选 1~5</span>
                      </div>
                    ) : (
                      <div key={d.key}>
                        <div className="mb-1 text-sm font-medium">{d.name}</div>
                        <div className="space-y-1">
                          {d.items.map((it) => {
                            const meta = FIELD_MAP[it.key];
                            return (
                              <div key={it.key} className="flex flex-wrap items-center gap-2 text-xs">
                                <label className="flex items-center gap-1">
                                  <input type="checkbox" checked={it.enabled} onChange={(e) => updateItem(d.key, it.key, { enabled: e.target.checked })} />
                                  {it.name}
                                </label>
                                <select
                                  className="h-6 rounded border border-input bg-transparent px-1"
                                  value={it.direction}
                                  onChange={(e) => updateItem(d.key, it.key, { direction: e.target.value })}
                                >
                                  <option value="positive">正向</option>
                                  <option value="reverse">反向</option>
                                  <option value="boolean">布尔</option>
                                </select>
                                {(it.direction === "positive" || it.direction === "reverse") && (
                                  <>
                                    <span>区间</span>
                                    <input type="number" step="0.01" className="h-6 w-16 rounded border border-input bg-transparent px-1" value={it.normLo ?? 0} onChange={(e) => updateItem(d.key, it.key, { normLo: Number(e.target.value) })} />
                                    <span>~</span>
                                    <input type="number" step="0.01" className="h-6 w-16 rounded border border-input bg-transparent px-1" value={it.normHi ?? 0} onChange={(e) => updateItem(d.key, it.key, { normHi: Number(e.target.value) })} />
                                  </>
                                )}
                                {it.direction === "boolean" && (
                                  <>
                                    <span>真</span>
                                    <input type="number" className="h-6 w-12 rounded border border-input bg-transparent px-1" value={it.boolGood} onChange={(e) => updateItem(d.key, it.key, { boolGood: Number(e.target.value) })} />
                                    <span>假</span>
                                    <input type="number" className="h-6 w-12 rounded border border-input bg-transparent px-1" value={it.boolBad} onChange={(e) => updateItem(d.key, it.key, { boolBad: Number(e.target.value) })} />
                                  </>
                                )}
                                <span>权重</span>
                                <input type="number" className="h-6 w-12 rounded border border-input bg-transparent px-1" value={it.weight} onChange={(e) => updateItem(d.key, it.key, { weight: Number(e.target.value) })} />
                                {meta?.unit && <span className="text-muted-foreground">({meta.unit})</span>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* 工具栏 */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 py-3">
          <Input
            placeholder="搜索标题/店铺…"
            className="h-8 w-52"
            value={filters.search}
            onChange={(e) => {
              setFilters((f) => ({ ...f, search: e.target.value }));
              setPage(0);
            }}
          />
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={filters.category}
            onChange={(e) => {
              setFilters((f) => ({ ...f, category: e.target.value }));
              setPage(0);
            }}
          >
            <option value="">全部类目</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={filters.status}
            onChange={(e) => {
              setFilters((f) => ({ ...f, status: e.target.value }));
              setPage(0);
            }}
          >
            <option value="">全部状态</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <div className="ml-auto flex items-center gap-2">
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={frozen} onChange={(e) => setFrozen(e.target.checked)} />
              冻结前两列
            </label>
            <Button variant="outline" size="sm" onClick={() => setShowColPanel((v) => !v)}>
              列（{shownCols.length}/{ALL_COLS.length}）
            </Button>
            {views.length > 0 && (
              <select className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm" value="" onChange={(e) => e.target.value && applyView(views.find((v) => String(v.id) === e.target.value)!)}>
                <option value="">载入视图…</option>
                {views.map((v) => (
                  <option key={String(v.id)} value={String(v.id)}>
                    {String(v.name)}
                  </option>
                ))}
              </select>
            )}
            <Button variant="outline" size="sm" onClick={saveView}>
              存视图
            </Button>
          </div>
        </CardContent>
        {showColPanel && (
          <CardContent className="border-t py-3">
            <div className="flex flex-wrap gap-2">
              {colOrder.map((k) => (
                <label key={k} className="flex items-center gap-1 rounded border px-2 py-1 text-xs">
                  <input
                    type="checkbox"
                    checked={visibleCols.includes(k)}
                    onChange={(e) =>
                      setVisibleCols((v) => (e.target.checked ? [...v, k] : v.filter((x) => x !== k)))
                    }
                  />
                  {colByKey[k]?.label ?? k}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">拖动表头可调整列顺序。</p>
          </CardContent>
        )}
      </Card>

      {/* 决策条 */}
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          共 {total} 条 · 第 {page + 1}/{pageCount} 页 · 已选 {selected.size}
          {loading && " · 计算中…"}
        </span>
        <div className="ml-auto flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={selected.size < 2 || selected.size > 5}
            onClick={() => setShowCompare(true)}
          >
            对比（{selected.size}/5）
          </Button>
          <Button variant="outline" size="sm" onClick={() => requestDecide("selected")}>
            定品 (D)
          </Button>
          <Button variant="outline" size="sm" onClick={() => requestDecide("eliminated")}>
            淘汰 (X)
          </Button>
        </div>
      </div>

      {/* 表格 */}
      <div ref={tableRef} tabIndex={0} onKeyDown={onKeyDown} className="rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead
                className="w-10 text-center"
                style={frozen ? { position: "sticky", left: 0, zIndex: 6, background: "var(--card)" } : undefined}
              >
                <input
                  type="checkbox"
                  className="align-middle"
                  checked={rows.length > 0 && rows.every((r) => selected.has(r.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                />
              </TableHead>
              {shownCols.map((k, i) => (
                <TableHead
                  key={k}
                  draggable
                  onDragStart={() => (dragKey.current = k)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => dragKey.current && dragKey.current !== k && reorderCols(dragKey.current, k)}
                  onClick={() => toggleSort(k)}
                  className={`cursor-pointer select-none ${colByKey[k]?.numeric ? "text-right" : ""}`}
                  style={{
                    ...(i === 0 && frozen ? { position: "sticky", left: 40, zIndex: 6, background: "var(--card)" } : {}),
                  }}
                >
                  {colByKey[k]?.label ?? k}
                  {sort.field === k && <span className="ml-1">{sort.dir === "desc" ? "▼" : "▲"}</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, idx) => {
              const gated = r.score?.gated;
              return (
                <TableRow
                  key={r.id}
                  id={`prow-${r.id}`}
                  data-state={selected.has(r.id) ? "selected" : undefined}
                  onClick={() => setCursor(idx)}
                  className={`${idx === cursor ? "bg-muted" : ""} ${gated ? "bg-destructive/5" : ""}`}
                >
                  <TableCell
                    className="w-10 text-center"
                    style={frozen ? { position: "sticky", left: 0, zIndex: 4, background: gated ? "var(--card)" : "var(--background)" } : undefined}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(r.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          e.target.checked ? n.add(r.id) : n.delete(r.id);
                          return n;
                        })
                      }
                    />
                  </TableCell>
                  {shownCols.map((k, i) => (
                    <TableCell
                      key={k}
                      className={colByKey[k]?.numeric && k !== "filmabilityManual" ? "text-right" : ""}
                      style={{
                        ...(i === 0 && frozen
                          ? { position: "sticky", left: 40, zIndex: 4, background: gated ? "var(--card)" : "var(--background)" }
                          : {}),
                      }}
                    >
                      {renderCell(r, k)}
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
            {rows.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={shownCols.length + 1} className="py-8 text-center text-muted-foreground">
                  没有符合条件的商品
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* 分页 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm">
          <span>每页</span>
          <select className="h-7 rounded border border-input bg-transparent px-1 text-sm" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
            {[20, 50, 100, 200].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            上一页
          </Button>
          <span className="text-sm tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <Button variant="outline" size="sm" disabled={page + 1 >= pageCount} onClick={() => setPage((p) => p + 1)}>
            下一页
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        提示：得分列显示"当前卡得分"，右侧 ▲/▼ 为与上一已落库版本的差值。命中红线的行标红并沉底。键盘：↑↓ 切行、空格选中、D 定品、X 淘汰。
      </p>

      <ImportPanel
        open={showImport}
        onClose={() => setShowImport(false)}
        onDone={() => {
          runQuery();
          refreshQueueCount();
        }}
      />
      <DedupQueue open={showQueue} onClose={() => setShowQueue(false)} onChanged={() => { refreshQueueCount(); runQuery(); }} />
      <CompareView open={showCompare} ids={Array.from(selected)} onClose={() => setShowCompare(false)} />
      <DecisionDialog
        open={showDecision}
        decision={pendingDecision}
        count={selected.size || 1}
        busy={decisionBusy}
        onCancel={() => setShowDecision(false)}
        onConfirm={confirmDecide}
      />
      <DecisionPanel open={showDecisionPanel} onClose={() => setShowDecisionPanel(false)} />
    </div>
  );
}
