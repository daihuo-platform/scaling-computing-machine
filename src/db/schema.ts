import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

// ---------- 认证 ----------
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(), // 随机 token
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

// ---------- 选品 ----------
export type ProductStatus = "candidate" | "selected" | "running" | "eliminated";

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    platform: text("platform").notNull().default("douyin"), // 预留 taobao/pdd/weixin
    externalId: text("external_id"), // 平台商品 ID，用于去重
    url: text("url"),
    title: text("title").notNull(),
    mainImage: text("main_image"),
    category: text("category"),
    price: real("price"),
    commissionRate: real("commission_rate"), // 0~1
    estimatedCommission: real("estimated_commission"), // 单件预估佣金（元）
    sales30d: integer("sales_30d").default(0),
    rating: real("rating"), // 平台评分
    shopName: text("shop_name"),
    influencerCount: integer("influencer_count").default(0), // 带货达人数
    competitorCount: integer("competitor_count").default(0), // 竞品数
    freeShipping: integer("free_shipping", { mode: "boolean" }).default(true),
    returnRate: real("return_rate").default(0), // 0~1
    // ---- M1 可评分子指标字段（得分从这些字段算出，不拍脑袋）----
    sales7d: integer("sales_7d"), // 近 7 日销量
    sales7dPrev: integer("sales_7d_prev"), // 上一个 7 日销量，用于算增速
    categoryHeat: real("category_heat"), // 类目热度 0~100（导入/手填）
    topMonopoly: integer("top_monopoly", { mode: "boolean" }), // 头部账号是否已垄断（反向）
    hasTargetedHigh: integer("has_targeted_high", { mode: "boolean" }), // 是否有定向高佣
    shippingHours: real("shipping_hours"), // 发货时效（小时，反向）
    shopScore: real("shop_score"), // 店铺体验分 1~5（反向）；rating 仍为商品评分
    visualDiffPoints: integer("visual_diff_points"), // 可视化差异点数量
    needsProGear: integer("needs_pro_gear", { mode: "boolean" }), // 是否需要专业器材（反向）
    hasBeforeAfter: integer("has_before_after", { mode: "boolean" }), // 是否有使用前后对比
    filmabilityManual: integer("filmability_manual"), // 内容可拍性手填 1~5（可空）
    // ---- M1 去重支持字段 ----
    collectedCount: integer("collected_count").notNull().default(1), // 被收录次数
    mergedInto: integer("merged_into"), // 判重合并后指向的主商品 id（无外键，内部指针）
    imagePhash: text("image_phash"), // 主图感知哈希 64bit hex（L3 去重用，可空）
    titleNorm: text("title_norm"), // 归一化标题（L2 去重 + 搜索用）
    status: text("status").notNull().default("candidate"), // candidate/selected/running/eliminated
    eliminateReason: text("eliminate_reason"),
    notes: text("notes"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [
    index("products_status_idx").on(t.status),
    index("products_category_idx").on(t.category),
    index("products_title_norm_idx").on(t.titleNorm),
    index("products_merged_into_idx").on(t.mergedInto),
    uniqueIndex("products_platform_external_idx").on(t.platform, t.externalId),
  ]
);

export const productSources = sqliteTable("product_sources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  sourceType: text("source_type").notNull().default("manual"), // manual/csv/excel/paste
  batchName: text("batch_name"),
  detail: text("detail"),
  occurredAt: integer("occurred_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

// ---------- 评分卡（M1：规范化 + 版本快照）----------
export const scorecards = sqliteTable("scorecards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  boundCategories: text("bound_categories"), // JSON: ["美妆护肤",...] 记住这套卡对应类目
  currentVersion: integer("current_version").notNull().default(1), // 指向 scorecard_versions 生效版本
  isDefault: integer("is_default", { mode: "boolean" }).default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export type DimensionKey = "demand" | "competition" | "commission" | "fulfillment" | "filmability";
export type ScoreMode = "computed" | "manual";

// 5 个维度，权重合计 100
export const scorecardDimensions = sqliteTable(
  "scorecard_dimensions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    scorecardId: integer("scorecard_id").notNull().references(() => scorecards.id, { onDelete: "cascade" }),
    key: text("key").notNull(), // demand/competition/commission/fulfillment/filmability
    name: text("name").notNull(),
    weight: integer("weight").notNull().default(20), // 0~100，滑块调的就是它
    scoreMode: text("score_mode").notNull().default("computed"), // computed/manual
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("scorecard_dimensions_card_idx").on(t.scorecardId)]
);

export type ItemDirection = "positive" | "reverse" | "boolean" | "manual";
export type MissingPolicy = "skip" | "neutral" | "zero";

// 每个维度下的子指标 + 归一化参数（界面可改）
export const scorecardItems = sqliteTable(
  "scorecard_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dimensionId: integer("dimension_id").notNull().references(() => scorecardDimensions.id, { onDelete: "cascade" }),
    key: text("key").notNull(), // 对应 products 的列名，如 sales30d/commissionRate/returnRate
    name: text("name").notNull(),
    direction: text("direction").notNull().default("positive"), // positive/reverse/boolean/manual
    normLo: real("norm_lo"), // 归一化区间下界
    normHi: real("norm_hi"), // 归一化区间上界
    boolGood: real("bool_good").default(100), // 布尔为真时的分
    boolBad: real("bool_bad").default(0), // 布尔为假时的分
    weight: integer("weight").notNull().default(0), // 子指标在本维度内权重，合计 100
    missingPolicy: text("missing_policy").notNull().default("skip"), // skip/neutral/zero
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("scorecard_items_dim_idx").on(t.dimensionId)]
);

// 红线门槛（一票否决），每套卡 2~3 条
export const scorecardGates = sqliteTable(
  "scorecard_gates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    scorecardId: integer("scorecard_id").notNull().references(() => scorecards.id, { onDelete: "cascade" }),
    field: text("field").notNull(), // 如 commissionRate/returnRate
    op: text("op").notNull(), // < <= > >= =
    threshold: real("threshold").notNull(),
    label: text("label").notNull(), // "佣金率低于5%"
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [index("scorecard_gates_card_idx").on(t.scorecardId)]
);

// 版本快照：每次改权重/门槛冻结一整套配置
export const scorecardVersions = sqliteTable(
  "scorecard_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    scorecardId: integer("scorecard_id").notNull().references(() => scorecards.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    snapshot: text("snapshot").notNull(), // JSON: dimensions+items+gates 全量冻结
    changeNote: text("change_note"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("scorecard_versions_card_ver_idx").on(t.scorecardId, t.version)]
);

// 商品得分（对应某套卡的某一版）
export const productScores = sqliteTable(
  "product_scores",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    scorecardId: integer("scorecard_id").notNull().references(() => scorecards.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    totalScore: real("total_score").notNull(), // 0~100
    dimScores: text("dim_scores").notNull(), // JSON: {demand:82,...}
    itemScores: text("item_scores").notNull(), // JSON: {sales30d:{raw,norm},...} 可解释到子指标
    gated: integer("gated", { mode: "boolean" }).notNull().default(false), // 是否命中红线
    gatedReasons: text("gated_reasons"), // JSON: ["佣金率低于5%"]
    computedAt: integer("computed_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("product_scores_unique_idx").on(t.productId, t.scorecardId, t.version),
    index("product_scores_card_idx").on(t.scorecardId),
  ]
);

// 列表视图（列显隐/顺序/冻结/筛选/排序，可存）
export const productListViews = sqliteTable("product_list_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  visibleCols: text("visible_cols"), // JSON: ["title","category",...]
  colOrder: text("col_order"), // JSON
  frozenCols: integer("frozen_cols").notNull().default(2),
  filters: text("filters"), // JSON
  sort: text("sort"), // JSON: {field, dir}
  isDefault: integer("is_default", { mode: "boolean" }).default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  contact: text("contact"),
  phone: text("phone"),
  platform: text("platform"),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const samples = sqliteTable("samples", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  status: text("status").notNull().default("pending"), // pending/received/returned
  trackingNo: text("tracking_no"),
  cost: real("cost").default(0),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
  receivedAt: integer("received_at", { mode: "timestamp_ms" }),
  notes: text("notes"),
});

// ---------- 内容 ----------
export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  platform: text("platform").notNull().default("douyin"),
  name: text("name").notNull(),
  persona: text("persona"), // 账号人设：你是谁、卖给谁、说话风格（全局复用）
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const contents = sqliteTable(
  "contents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    accountId: integer("account_id").references(() => accounts.id),
    type: text("type").notNull().default("script"), // script/storyboard/schedule
    title: text("title"),
    body: text("body"), // 口播稿 / 分镜 JSON / 排期说明
    version: integer("version").notNull().default(1),
    status: text("status").notNull().default("draft"), // draft/scheduled/published
    scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [index("contents_product_idx").on(t.productId)]
);

// ---------- 数据回流 ----------
export const dailyMetrics = sqliteTable(
  "daily_metrics",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(), // YYYY-MM-DD
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    plays: integer("plays").default(0),
    clicks: integer("clicks").default(0),
    orders: integer("orders").default(0),
    gmv: real("gmv").default(0),
    commission: real("commission").default(0),
    refunds: real("refunds").default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("daily_metrics_date_product_idx").on(t.date, t.productId)]
);

export const orders = sqliteTable(
  "orders",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: text("order_id"),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    date: text("date").notNull(),
    quantity: integer("quantity").default(1),
    gmv: real("gmv").default(0),
    commission: real("commission").default(0),
    refunds: real("refunds").default(0),
    status: text("status").default("paid"), // paid/refunded/settled
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [index("orders_product_idx").on(t.productId)]
);

// ---------- 财务 ----------
export const financeEntries = sqliteTable(
  "finance_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
    type: text("type").notNull(), // commission/sample/ad/express/other
    amount: real("amount").notNull(), // 收入为正，支出为负
    occurredOn: text("occurred_on").notNull(), // YYYY-MM-DD
    note: text("note"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [index("finance_product_idx").on(t.productId)]
);

// ---------- 提醒 / 标签 / 竞品 / 审计 ----------
export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").notNull(), // send_sample/shoot/publish/settle
  title: text("title").notNull(),
  productId: integer("product_id").references(() => products.id, { onDelete: "set null" }),
  dueDate: text("due_date"), // YYYY-MM-DD
  status: text("status").notNull().default("pending"), // pending/done
  note: text("note"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

export const tags = sqliteTable("tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
});

export const productTags = sqliteTable(
  "product_tags",
  {
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    tagId: integer("tag_id").notNull().references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("product_tags_pk").on(t.productId, t.tagId)]
);

export const competitors = sqliteTable("competitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  platform: text("platform").default("douyin"),
  url: text("url"),
  notes: text("notes"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entity: text("entity").notNull(), // product/score/...
  entityId: integer("entity_id"),
  action: text("action").notNull(), // create/update/select/eliminate/rescore...
  detail: text("detail"), // JSON 或一句话
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

// ---------- M1 去重与导入 ----------
// 疑似重复待确认队列；status=not_dup 为永久"不是同一个"，后续判重需排除
export const dedupeCandidates = sqliteTable(
  "dedupe_candidates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    leftProductId: integer("left_product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    rightProductId: integer("right_product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    level: integer("level").notNull(), // 1=平台+ID 相同, 2=标题相似, 3=主图 pHash
    similarity: real("similarity"), // L2 相似度 / L3 汉明距离
    reason: text("reason"), // JSON：给人看的解释，如 {"titleSim":0.93,"common":["精华","30ml"]}
    status: text("status").notNull().default("pending"), // pending/confirmed_dup/not_dup
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("dedupe_status_idx").on(t.status),
    uniqueIndex("dedupe_pair_idx").on(t.leftProductId, t.rightProductId),
  ]
);

export const importBatches = sqliteTable("import_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceName: text("source_name").notNull(), // 文件名或"粘贴"
  mode: text("mode").notNull().default("paste"), // file/paste
  rowsDetected: integer("rows_detected").notNull().default(0),
  rowsSuccess: integer("rows_success").notNull().default(0),
  rowsSkipped: integer("rows_skipped").notNull().default(0),
  rowsFailed: integer("rows_failed").notNull().default(0),
  conflictPolicy: text("conflict_policy").notNull().default("skip"), // skip/overwrite/new
  fieldMappingId: integer("field_mapping_id"),
  report: text("report"), // JSON：失败行+原因等
  status: text("status").notNull().default("done"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

export const importFieldMappings = sqliteTable("import_field_mappings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  sourceType: text("source_type"), // 抖店/精选联盟/csv…
  mapping: text("mapping").notNull(), // JSON: {"源列名":"目标字段"}
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});

// ---------- 决策留痕（批次③）----------
export const decisionReasons = sqliteTable(
  "decision_reasons",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    decision: text("decision").notNull(), // selected/eliminated
    tag: text("tag").notNull(), // 佣金低/竞争大/退货高/不好拍/供应链不稳/其他
    note: text("note"), // 一句话说明
    sales30dAtDecision: integer("sales30d_at_decision"), // 决策当时快照，用于"淘汰回头看"
    commissionRateAtDecision: real("commission_rate_at_decision"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
  },
  (t) => [index("decision_product_idx").on(t.productId), index("decision_tag_idx").on(t.tag), index("decision_kind_idx").on(t.decision)]
);

export const compareSnapshots = sqliteTable("compare_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  productIds: text("product_ids").notNull(), // JSON: [1,2,3]
  createdAt: integer("created_at", { mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});
