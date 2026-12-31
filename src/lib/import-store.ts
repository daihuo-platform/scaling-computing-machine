// 导入预览→提交之间的矩阵暂存（单机本地，内存 TTL 10 分钟），避免大 payload 往返。
import { randomUUID } from "crypto";
import type { Matrix } from "./importer";

interface Entry {
  matrix: Matrix;
  mode: string;
  sourceName: string;
  createdAt: number;
}

const store = new Map<string, Entry>();
const TTL = 10 * 60 * 1000;

function clean() {
  const now = Date.now();
  for (const [k, v] of store) if (now - v.createdAt > TTL) store.delete(k);
}

export function putMatrix(matrix: Matrix, mode: string, sourceName: string): string {
  clean();
  const token = randomUUID();
  store.set(token, { matrix, mode, sourceName, createdAt: Date.now() });
  return token;
}

export function getMatrix(token: string): Entry | null {
  clean();
  const e = store.get(token);
  if (!e) return null;
  if (Date.now() - e.createdAt > TTL) {
    store.delete(token);
    return null;
  }
  return e;
}
