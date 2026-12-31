"use client";

import * as React from "react";
import { toast } from "sonner";
import { TARGET_FIELDS } from "@/lib/import-fields";

const H = { "content-type": "application/json" };

type Policy = "skip" | "overwrite" | "new";

interface Preview {
  token: string;
  header: string[];
  rowCount: number;
  detectedMapping: Record<string, string>;
  dupPreview: number;
  failedPreview: number;
  missingRequired: string[];
  sample: Array<Record<string, unknown>>;
}
interface Report {
  batchId: number;
  success: number;
  skipped: number;
  failed: number;
  dupQueued: number;
  failedRows: Array<{ index: number; raw: string[]; reason: string }>;
}
interface Template {
  id: number;
  name: string;
  mapping: string;
}

export function ImportPanel({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [text, setText] = React.useState("");
  const [fileName, setFileName] = React.useState("");
  const [fileB64, setFileB64] = React.useState<string | null>(null);
  const [fileIsXlsx, setFileIsXlsx] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});
  const [policy, setPolicy] = React.useState<Policy>("skip");
  const [usePhash, setUsePhash] = React.useState(false);
  const [saveTemplate, setSaveTemplate] = React.useState(false);
  const [templateName, setTemplateName] = React.useState("");
  const [templates, setTemplates] = React.useState<Template[]>([]);

  const [report, setReport] = React.useState<Report | null>(null);

  function reset() {
    setStep(1);
    setText("");
    setFileName("");
    setFileB64(null);
    setFileIsXlsx(false);
    setPreview(null);
    setMapping({});
    setPolicy("skip");
    setUsePhash(false);
    setSaveTemplate(false);
    setTemplateName("");
    setReport(null);
  }
  function close() {
    reset();
    onClose();
  }

  React.useEffect(() => {
    if (!open) return;
    (async () => {
      const { mappings } = await (await fetch("/api/import/mappings")).json();
      setTemplates(mappings ?? []);
    })();
  }, [open]);

  async function onPickFile(f: File) {
    setFileName(f.name);
    const isXlsx = /\.xlsx?$/i.test(f.name);
    setFileIsXlsx(isXlsx);
    const reader = new FileReader();
    if (isXlsx) {
      reader.onload = () => {
        const res = String(reader.result ?? "");
        setFileB64(res.includes(",") ? res.split(",")[1] : res);
      };
      reader.readAsDataURL(f);
    } else {
      reader.onload = () => setText(String(reader.result ?? ""));
      reader.readAsText(f, "utf-8");
    }
  }

  async function doPreview() {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { mode: fileIsXlsx ? "file" : fileName ? "file" : "paste", fileName };
      if (fileIsXlsx && fileB64) {
        body.contentBase64 = fileB64;
      } else {
        body.text = text;
      }
      const r = await fetch("/api/import/preview", { method: "POST", headers: H, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) return toast.error(d.error ?? "解析失败");
      setPreview(d as Preview);
      setMapping({ ...(d.detectedMapping as Record<string, string>) });
      setStep(2);
    } finally {
      setBusy(false);
    }
  }

  async function doCommit() {
    if (!preview) return;
    setBusy(true);
    try {
      const r = await fetch("/api/import/commit", {
        method: "POST",
        headers: H,
        body: JSON.stringify({
          token: preview.token,
          mapping,
          conflictPolicy: policy,
          usePhash,
          saveTemplate: saveTemplate && !!templateName.trim(),
          templateName: templateName.trim(),
          sourceName: fileName || "粘贴文本",
        }),
      });
      const d = await r.json();
      if (!r.ok) return toast.error(d.error ?? "导入失败");
      setReport(d as Report);
      setStep(3);
      toast.success(`导入完成：成功 ${d.success} · 跳过 ${d.skipped} · 失败 ${d.failed} · 待确认重复 ${d.dupQueued}`);
    } finally {
      setBusy(false);
    }
  }

  function applyTemplate(id: number) {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    try {
      setMapping(JSON.parse(t.mapping));
      toast.success(`已套用模板"${t.name}"`);
    } catch {
      toast.error("模板损坏");
    }
  }

  function downloadFailed() {
    if (!report || !report.failedRows.length) return;
    const header = preview?.header ?? [];
    const lines = [
      ["行号", "失败原因", ...header].join(","),
      ...report.failedRows.map((f) =>
        [f.index, f.reason, ...f.raw].map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ];
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `导入失败行_批次${report.batchId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-background shadow-lg">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">导入商品 · 第 {step}/3 步</h2>
            <p className="text-xs text-muted-foreground">
              拖 Excel/CSV 或从抖店·精选联盟后台粘贴文本；自动识别列、预览、去重进待确认队列
            </p>
          </div>
          <button className="rounded px-2 py-1 text-sm hover:bg-muted" onClick={close}>
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {step === 1 && (
            <div className="space-y-3">
              <label
                className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center hover:bg-muted/40"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) onPickFile(f);
                }}
              >
                <span className="text-sm font-medium">拖文件到这里，或点击选择</span>
                <span className="text-xs text-muted-foreground">支持 .xlsx / .csv / .tsv / .txt</span>
                <input
                  type="file"
                  className="hidden"
                  accept=".xlsx,.csv,.tsv,.txt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onPickFile(f);
                  }}
                />
              </label>
              {fileName && <p className="text-xs text-muted-foreground">已选文件：{fileName}</p>}
              <div className="text-xs text-muted-foreground">或直接粘贴文本（表头 + 数据，Tab/逗号分隔）：</div>
              <textarea
                className="h-40 w-full rounded-lg border border-input bg-transparent p-2 font-mono text-xs"
                placeholder={"标题\t售价\t佣金率\t30日销量\n示例商品A\t99\t20%\t1200"}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setFileIsXlsx(false);
                }}
              />
              <div className="flex justify-end gap-2">
                <button className="rounded-lg px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground disabled:opacity-50" disabled={busy || (!text.trim() && !fileB64)} onClick={doPreview}>
                  {busy ? "解析中…" : "下一步：解析预览"}
                </button>
              </div>
            </div>
          )}

          {step === 2 && preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">识别行数</div><div className="font-semibold">{preview.rowCount}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">疑似重复</div><div className="font-semibold text-amber-600">{preview.dupPreview}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">校验失败</div><div className="font-semibold text-destructive">{preview.failedPreview}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">缺失必填</div><div className="font-semibold">{preview.missingRequired.length ? preview.missingRequired.join("、") : "无"}</div></div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">字段映射</span>
                {templates.length > 0 && (
                  <select className="h-7 rounded border border-input bg-transparent px-2 text-xs" value="" onChange={(e) => e.target.value && applyTemplate(Number(e.target.value))}>
                    <option value="">套用模板…</option>
                    {templates.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
                  </select>
                )}
                <label className="ml-auto flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={saveTemplate} onChange={(e) => setSaveTemplate(e.target.checked)} />
                  存为模板
                </label>
                {saveTemplate && (
                  <input className="h-7 w-32 rounded border border-input bg-transparent px-2 text-xs" placeholder="模板名" value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
                )}
              </div>
              <div className="grid grid-cols-1 gap-1 md:grid-cols-2">
                {TARGET_FIELDS.map((f) => (
                  <div key={f.key} className="flex items-center gap-2 text-xs">
                    <span className="w-28 shrink-0 truncate">{f.label}{f.required && <span className="text-destructive">*</span>}</span>
                    <select className="h-7 flex-1 rounded border border-input bg-transparent px-1" value={mapping[f.key] ?? ""} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}>
                      <option value="">— 不映射 —</option>
                      {preview.header.map((h) => (<option key={h} value={h}>{h}</option>))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-sm">
                <span className="font-medium">冲突策略</span>
                {([["skip", "跳过（默认）"], ["overwrite", "覆盖"], ["new", "作为新商品"]] as [Policy, string][]).map(([v, label]) => (
                  <label key={v} className="flex items-center gap-1 text-xs">
                    <input type="radio" name="policy" checked={policy === v} onChange={() => setPolicy(v)} />
                    {label}
                  </label>
                ))}
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={usePhash} onChange={(e) => setUsePhash(e.target.checked)} />
                  启用主图 pHash 判重（需已有 phash）
                </label>
              </div>

              <div className="flex justify-between gap-2">
                <button className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted" onClick={() => setStep(1)}>上一步</button>
                <button className="rounded-lg px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground disabled:opacity-50" disabled={busy || !!preview.missingRequired.length} onClick={doCommit}>
                  {busy ? "导入中…" : `确认导入 ${preview.rowCount} 行`}
                </button>
              </div>
              {preview.missingRequired.length > 0 && <p className="text-xs text-destructive">缺失必填字段（{preview.missingRequired.join("、")}），请先完成映射。</p>}
            </div>
          )}

          {step === 3 && report && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">成功</div><div className="font-semibold text-green-600">{report.success}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">跳过</div><div className="font-semibold">{report.skipped}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">失败</div><div className="font-semibold text-destructive">{report.failed}</div></div>
                <div className="rounded border p-2"><div className="text-xs text-muted-foreground">待确认重复</div><div className="font-semibold text-amber-600">{report.dupQueued}</div></div>
              </div>
              {report.failedRows.length > 0 && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">失败行明细</span>
                    <button className="rounded border px-2 py-1 text-xs hover:bg-muted" onClick={downloadFailed}>下载失败行 CSV</button>
                  </div>
                  <div className="max-h-52 overflow-auto rounded border">
                    <table className="w-full text-xs">
                      <tbody>
                        {report.failedRows.map((f, i) => (
                          <tr key={i} className="border-b last:border-0">
                            <td className="px-2 py-1 text-muted-foreground">#{f.index}</td>
                            <td className="px-2 py-1 text-destructive">{f.reason}</td>
                            <td className="max-w-[320px] truncate px-2 py-1">{f.raw.join(" | ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2">
                <button className="rounded-lg px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground" onClick={() => { onDone(); close(); }}>完成</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
