// 可导入目标字段目录（纯常量，前后端共用；不含 xlsx 依赖，可安全进客户端）。
export type FieldType = "text" | "int" | "number" | "rate" | "bool";

export interface TargetField {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
}

// key 与 products 列一致
export const TARGET_FIELDS: TargetField[] = [
  { key: "title", label: "标题", type: "text", required: true },
  { key: "category", label: "类目", type: "text" },
  { key: "price", label: "售价", type: "number" },
  { key: "commissionRate", label: "佣金率", type: "rate" },
  { key: "estimatedCommission", label: "单件预估佣金", type: "number" },
  { key: "sales30d", label: "30日销量", type: "int" },
  { key: "sales7d", label: "近7日销量", type: "int" },
  { key: "sales7dPrev", label: "上7日销量", type: "int" },
  { key: "returnRate", label: "退货率", type: "rate" },
  { key: "influencerCount", label: "带货达人数", type: "int" },
  { key: "competitorCount", label: "同款商品数", type: "int" },
  { key: "shopName", label: "店铺名", type: "text" },
  { key: "shopScore", label: "店铺体验分", type: "number" },
  { key: "rating", label: "商品评分", type: "number" },
  { key: "categoryHeat", label: "类目热度", type: "number" },
  { key: "shippingHours", label: "发货时效(小时)", type: "number" },
  { key: "freeShipping", label: "是否包邮", type: "bool" },
  { key: "topMonopoly", label: "头部已垄断", type: "bool" },
  { key: "hasTargetedHigh", label: "有定向高佣", type: "bool" },
  { key: "visualDiffPoints", label: "可视化差异点", type: "int" },
  { key: "needsProGear", label: "需专业器材", type: "bool" },
  { key: "hasBeforeAfter", label: "有前后对比", type: "bool" },
  { key: "filmabilityManual", label: "可拍性(1-5)", type: "int" },
  { key: "url", label: "商品链接", type: "text" },
  { key: "externalId", label: "平台商品ID", type: "text" },
];
