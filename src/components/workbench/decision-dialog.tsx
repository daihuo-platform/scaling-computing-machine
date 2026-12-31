"use client";

import * as React from "react";

const TAGS = ["佣金低", "竞争大", "退货高", "不好拍", "供应链不稳", "其他"];

export function DecisionDialog({
  open,
  decision,
  count,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  decision: "selected" | "eliminated";
  count: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (tag: string, note: string) => void;
}) {
  const [tag, setTag] = React.useState("");
  const [note, setNote] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setTag("");
      setNote("");
    }
  }, [open]);

  if (!open) return null;
  const title = decision === "selected" ? "定品" : "淘汰";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-base font-semibold">
            {title}留痕 · {count} 个商品
          </h2>
          <button className="rounded px-2 py-1 text-sm hover:bg-muted" onClick={onCancel}>✕</button>
        </div>
        <div className="space-y-3 p-4">
          <div>
            <div className="mb-1 text-sm font-medium">理由标签（必选）</div>
            <div className="flex flex-wrap gap-2">
              {TAGS.map((t) => (
                <label key={t} className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-sm ${tag === t ? "border-primary bg-primary/10 font-medium" : ""}`}>
                  <input type="radio" name="dtag" checked={tag === t} onChange={() => setTag(t)} />
                  {t}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-sm font-medium">一句话说明</div>
            <textarea
              className="h-20 w-full rounded-lg border border-input bg-transparent p-2 text-sm"
              placeholder={decision === "selected" ? "如：佣金30%+退货低，适合口播" : "如：佣金仅8%，达人已饱和"}
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted" onClick={onCancel} disabled={busy}>取消</button>
            <button
              className="rounded-lg px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground disabled:opacity-50"
              disabled={busy || !tag}
              onClick={() => onConfirm(tag, note.trim())}
            >
              {busy ? "提交中…" : `确认${title}`}
            </button>
          </div>
          {!tag && <p className="text-xs text-muted-foreground">请先选择一个理由标签。</p>}
        </div>
      </div>
    </div>
  );
}
