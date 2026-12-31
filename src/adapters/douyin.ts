/**
 * 抖店 / 精选联盟开放接口适配器 —— 占位实现
 *
 * 为什么是空的：
 * 抖店开放平台检索精选联盟商品的接口需要达人授权或抖客授权，且有资质门槛
 * （实名 + 市场主体登记/税务登记），短期拿不到授权，所以 P0 阶段一律走
 * 手动录入 + CSV/Excel 导入 + 粘贴解析。
 *
 * 将来拿到授权后：
 * 1. 在 .env 填入 DOUYIN_APP_KEY / DOUYIN_APP_SECRET / DOUYIN_ACCESS_TOKEN
 * 2. 按官方文档 https://op.jinritemai.com/ 在此实现具体调用
 * 3. 保持返回结构与下方类型一致，上层代码无需改动
 *
 * 红线：不实现自动登录、批量养号、批量私信/评论、刷量、爬取页面、绕过风控。
 */

export interface RemoteProduct {
  externalId: string;
  title: string;
  price: number;
  commissionRate: number;
  sales30d: number;
  shopName: string;
  mainImage?: string;
  url?: string;
}

export async function fetchProducts(_keyword: string): Promise<RemoteProduct[]> {
  throw new Error("抖音开放接口未接入：请先取得达人/抖客授权，并在 adapters/douyin.ts 中实现");
}

export async function fetchOrders(_date: string): Promise<unknown[]> {
  throw new Error("抖音开放接口未接入：请先取得达人/抖客授权，并在 adapters/douyin.ts 中实现");
}
