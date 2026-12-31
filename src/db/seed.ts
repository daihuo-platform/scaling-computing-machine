import { db, users, products, scorecards, decisionReasons } from "./index";
import { eq } from "drizzle-orm";
import { hashPassword } from "../lib/password";
import { createCard } from "../lib/scorecards";
import { buildDefaultCardConfig } from "../lib/scoring-config";

// 幂等：已有数据则跳过对应部分
function seedUser() {
  const existing = db.select().from(users).get();
  if (existing) {
    console.log(`用户已存在：${existing.username}，跳过`);
    return;
  }
  const username = process.env.AUTH_USERNAME || "admin";
  const password = process.env.AUTH_PASSWORD || "admin123";
  db.insert(users).values({ username, passwordHash: hashPassword(password) }).run();
  console.log(`已创建登录用户：${username} / ${password}（请尽快在 .env 修改）`);
}

function seedScorecard() {
  const existing = db.select().from(scorecards).get();
  if (existing) {
    console.log("评分卡已存在，跳过");
    return;
  }
  createCard({
    name: "通用套（可解释）",
    description:
      "默认评分卡：五维加权，每个子指标从商品字段归一化算出。佣金率<5% 一票否决沉底。权重/区间可在界面改，确认后生成新版本。",
    boundCategories: [],
    config: buildDefaultCardConfig(),
    isDefault: true,
  });
  console.log("已创建默认评分卡：通用套（可解释），并对全部商品打分（v1）");
}

// 类目热度（seed 占位；真实数据由导入/手填覆盖）
const CATEGORY_HEAT: Record<string, number> = {
  美妆护肤: 92, 食品生鲜: 88, 服饰配饰: 80, 个护清洁: 78, 家居日用: 76, 母婴: 73, 数码家电: 70,
};
const VISUAL_DIFF: Record<string, number> = {
  美妆护肤: 4, 家居日用: 4, 服饰配饰: 3, 数码家电: 3, 母婴: 3, 食品生鲜: 2, 个护清洁: 2,
};

// 由已有字段派生 M1 新增的可评分子指标（seed 演示用；导入真实数据后以真实值为准）
function deriveMetrics(p: (typeof SAMPLE_PRODUCTS)[number], i: number) {
  const sales30d = p.sales30d ?? 0;
  const category = p.category ?? "";
  const rating = p.rating;
  return {
    sales7d: Math.round(sales30d * 0.25),
    sales7dPrev: Math.round(sales30d * (0.2 + (i % 4) * 0.03)),
    categoryHeat: CATEGORY_HEAT[category] ?? 60,
    topMonopoly: (p.influencerCount ?? 0) >= 6000,
    hasTargetedHigh: (p.commissionRate ?? 0) >= 0.3,
    shippingHours: 24 + (i % 4) * 24,
    shopScore: rating ?? null,
    visualDiffPoints: (VISUAL_DIFF[category] ?? 2) + (i % 2),
    needsProGear: category === "数码家电",
    hasBeforeAfter: ["美妆护肤", "个护清洁", "家居日用"].includes(category),
    // 每第 7 条留空，用于演示"缺失值 skip 重新归一"
    filmabilityManual: i % 7 === 0 ? null : 3 + (i % 3),
  };
}

const SAMPLE_PRODUCTS: Array<Partial<typeof products.$inferInsert>> = [
  { title: "珀莱雅双抗精华2.0 30ml 提亮肤色抗氧化", category: "美妆护肤", price: 239, commissionRate: 0.2, sales30d: 52000, rating: 4.8, shopName: "珀莱雅官方旗舰店", influencerCount: 3200, competitorCount: 45, returnRate: 0.08, status: "running" },
  { title: "花西子空气蜜粉 定妆持久控油 8.5g", category: "美妆护肤", price: 109, commissionRate: 0.25, sales30d: 31000, rating: 4.7, shopName: "花西子旗舰店", influencerCount: 2100, competitorCount: 38, returnRate: 0.06, status: "selected" },
  { title: "薇诺娜特护霜 敏感肌修护 50g", category: "美妆护肤", price: 268, commissionRate: 0.15, sales30d: 18000, rating: 4.9, shopName: "薇诺娜官方旗舰店", influencerCount: 1500, competitorCount: 22, returnRate: 0.04, status: "candidate" },
  { title: "colorkey珂拉琪空气唇釉 哑光丝绒 M01", category: "美妆护肤", price: 59.9, commissionRate: 0.35, sales30d: 87000, rating: 4.6, shopName: "colorkey旗舰店", influencerCount: 5400, competitorCount: 90, returnRate: 0.12, status: "candidate" },
  { title: "谷雨光感水乳套装 补水保湿提亮", category: "美妆护肤", price: 189, commissionRate: 0.3, sales30d: 24000, rating: 4.7, shopName: "谷雨旗舰店", influencerCount: 1800, competitorCount: 30, returnRate: 0.07, status: "selected" },
  { title: "逐本卸妆油 温和深层清洁 150ml", category: "美妆护肤", price: 118, commissionRate: 0.22, sales30d: 41000, rating: 4.8, shopName: "逐本旗舰店", influencerCount: 2600, competitorCount: 28, returnRate: 0.05, status: "running" },
  { title: "完美日记动物眼影盘 十二色哑光珠光", category: "美妆护肤", price: 99, commissionRate: 0.28, sales30d: 15000, rating: 4.4, shopName: "完美日记旗舰店", influencerCount: 980, competitorCount: 52, returnRate: 0.15, status: "eliminated", eliminateReason: "佣金低且退货率高，竞品太多" },
  { title: "蕉下防晒口罩 冰丝透气全脸护颈", category: "服饰配饰", price: 49, commissionRate: 0.4, sales30d: 96000, rating: 4.5, shopName: "蕉下官方旗舰店", influencerCount: 6100, competitorCount: 120, returnRate: 0.1, status: "candidate" },
  { title: "优衣库联名UT短袖T恤 男女同款", category: "服饰配饰", price: 79, commissionRate: 0.08, sales30d: 22000, rating: 4.7, shopName: "优衣库官方旗舰店", influencerCount: 300, competitorCount: 15, returnRate: 0.18, status: "eliminated", eliminateReason: "佣金率仅8%，算不过来账" },
  { title: "ubras无尺码内衣 舒适无痕 2件装", category: "服饰配饰", price: 259, commissionRate: 0.18, sales30d: 33000, rating: 4.6, shopName: "ubras旗舰店", influencerCount: 2400, competitorCount: 40, returnRate: 0.2, status: "candidate" },
  { title: "小米米家电动牙刷T302 声波震动", category: "数码家电", price: 149, commissionRate: 0.1, sales30d: 28000, rating: 4.8, shopName: "小米官方旗舰店", influencerCount: 800, competitorCount: 35, returnRate: 0.06, status: "eliminated", eliminateReason: "佣金低，达人多没流量倾斜" },
  { title: "徕芬高速吹风机SE 负离子护发", category: "数码家电", price: 399, commissionRate: 0.12, sales30d: 19000, rating: 4.9, shopName: "徕芬官方旗舰店", influencerCount: 1200, competitorCount: 18, returnRate: 0.05, status: "selected" },
  { title: "倍思65W氮化镓充电器 三口快充", category: "数码家电", price: 89, commissionRate: 0.2, sales30d: 45000, rating: 4.7, shopName: "倍思旗舰店", influencerCount: 3100, competitorCount: 75, returnRate: 0.09, status: "candidate" },
  { title: "德尔玛无线吸尘器 家用大吸力手持", category: "数码家电", price: 499, commissionRate: 0.15, sales30d: 8600, rating: 4.5, shopName: "德尔玛旗舰店", influencerCount: 540, competitorCount: 26, returnRate: 0.11, status: "candidate" },
  { title: "三只松鼠每日坚果750g 混合坚果30包", category: "食品生鲜", price: 89, commissionRate: 0.25, sales30d: 120000, rating: 4.6, shopName: "三只松鼠旗舰店", influencerCount: 8200, competitorCount: 150, returnRate: 0.03, status: "running" },
  { title: "王小卤虎皮凤爪 卤味零食 468g", category: "食品生鲜", price: 59.9, commissionRate: 0.3, sales30d: 78000, rating: 4.7, shopName: "王小卤旗舰店", influencerCount: 5600, competitorCount: 95, returnRate: 0.02, status: "running" },
  { title: "隅田川挂耳咖啡 手冲黑咖 50片装", category: "食品生鲜", price: 99, commissionRate: 0.22, sales30d: 54000, rating: 4.8, shopName: "隅田川旗舰店", influencerCount: 3400, competitorCount: 60, returnRate: 0.02, status: "selected" },
  { title: "好想你红枣夹核桃 500g 独立小包", category: "食品生鲜", price: 45.9, commissionRate: 0.35, sales30d: 32000, rating: 4.5, shopName: "好想你旗舰店", influencerCount: 1900, competitorCount: 48, returnRate: 0.03, status: "candidate" },
  { title: "认养一头牛纯牛奶 250ml*24盒整箱", category: "食品生鲜", price: 69.9, commissionRate: 0.12, sales30d: 150000, rating: 4.7, shopName: "认养一头牛旗舰店", influencerCount: 9100, competitorCount: 110, returnRate: 0.04, status: "eliminated", eliminateReason: "客单低佣金薄，物流破损风险高" },
  { title: "李子柒螺蛳粉 330g*3袋 广西柳州特产", category: "食品生鲜", price: 39.9, commissionRate: 0.2, sales30d: 98000, rating: 4.6, shopName: "李子柒旗舰店", influencerCount: 7300, competitorCount: 130, returnRate: 0.05, status: "candidate" },
  { title: "康巴赫蜂窝不粘锅 少油烟炒锅 32cm", category: "家居日用", price: 259, commissionRate: 0.3, sales30d: 26000, rating: 4.6, shopName: "康巴赫官方旗舰店", influencerCount: 2200, competitorCount: 42, returnRate: 0.08, status: "selected" },
  { title: "太力真空压缩收纳袋 免抽气 12件套", category: "家居日用", price: 49.9, commissionRate: 0.45, sales30d: 67000, rating: 4.4, shopName: "太力旗舰店", influencerCount: 4300, competitorCount: 88, returnRate: 0.06, status: "running" },
  { title: "维达抽纸 3层130抽*24包 整箱实惠装", category: "家居日用", price: 42.9, commissionRate: 0.15, sales30d: 210000, rating: 4.8, shopName: "维达官方旗舰店", influencerCount: 5200, competitorCount: 200, returnRate: 0.01, status: "eliminated", eliminateReason: "客单太低，佣金不够覆盖快递成本" },
  { title: "霜山厨房置物架 免打孔多层收纳", category: "家居日用", price: 79, commissionRate: 0.4, sales30d: 18000, rating: 4.5, shopName: "霜山旗舰店", influencerCount: 960, competitorCount: 35, returnRate: 0.09, status: "candidate" },
  { title: "富光保温杯 316不锈钢 500ml 商务款", category: "家居日用", price: 89, commissionRate: 0.25, sales30d: 41000, rating: 4.7, shopName: "富光旗舰店", influencerCount: 2700, competitorCount: 65, returnRate: 0.05, status: "candidate" },
  { title: "蓝月亮洗衣液 深层洁净 12斤组合装", category: "家居日用", price: 59.9, commissionRate: 0.18, sales30d: 88000, rating: 4.8, shopName: "蓝月亮官方旗舰店", influencerCount: 4100, competitorCount: 95, returnRate: 0.02, status: "eliminated", eliminateReason: "太重，快递费吃掉大半佣金" },
  { title: "babycare婴儿湿巾 手口专用 80抽*12包", category: "母婴", price: 69, commissionRate: 0.2, sales30d: 62000, rating: 4.9, shopName: "babycare旗舰店", influencerCount: 3800, competitorCount: 70, returnRate: 0.02, status: "candidate" },
  { title: "可优比儿童餐具 316不锈钢分格餐盘", category: "母婴", price: 65, commissionRate: 0.32, sales30d: 21000, rating: 4.7, shopName: "可优比旗舰店", influencerCount: 1400, competitorCount: 40, returnRate: 0.06, status: "selected" },
  { title: "戴森V12无线吸尘器 轻量家用", category: "数码家电", price: 3990, commissionRate: 0.04, sales30d: 5200, rating: 4.9, shopName: "戴森官方旗舰店", influencerCount: 420, competitorCount: 12, returnRate: 0.07, status: "eliminated", eliminateReason: "高客单低佣金率，转化难度大" },
  { title: "云南白药牙膏留兰香型 180g*3支", category: "个护清洁", price: 55.9, commissionRate: 0.15, sales30d: 73000, rating: 4.8, shopName: "云南白药官方旗舰店", influencerCount: 2900, competitorCount: 85, returnRate: 0.02, status: "candidate" },
];

function seedProducts() {
  const count = db.select({ id: products.id }).from(products).all().length;
  if (count > 0) {
    console.log(`商品表已有 ${count} 条数据，跳过`);
    return;
  }
  const rows = SAMPLE_PRODUCTS.map((p, i) => ({
    ...p,
    ...deriveMetrics(p, i),
    platform: "douyin",
    externalId: `DY${String(100001 + i)}`,
    freeShipping: true,
    collectedCount: 1,
    estimatedCommission: p.price && p.commissionRate ? Math.round(p.price * p.commissionRate * 100) / 100 : 0,
    notes: "seed 示例数据",
  }));
  db.insert(products).values(rows as typeof products.$inferInsert[]).run();
  console.log(`已灌入 ${rows.length} 条示例商品`);
}

// 回填淘汰决策留痕：40 天前淘汰，其中 2 条此后销量/佣金回升，用于演示"淘汰回头看"
function seedDecisions() {
  const existing = db.select().from(decisionReasons).get();
  if (existing) {
    console.log("决策留痕已存在，跳过");
    return;
  }
  const BACKFILL: Record<string, { tag: string; salesThen: number; commThen: number }> = {
    "完美日记动物眼影盘 十二色哑光珠光": { tag: "退货高", salesThen: 15000, commThen: 0.28 },
    "优衣库联名UT短袖T恤 男女同款": { tag: "佣金低", salesThen: 22000, commThen: 0.08 },
    "小米米家电动牙刷T302 声波震动": { tag: "竞争大", salesThen: 28000, commThen: 0.1 },
    "认养一头牛纯牛奶 250ml*24盒整箱": { tag: "佣金低", salesThen: 120000, commThen: 0.12 }, // 销量回升 12w→15w
    "维达抽纸 3层130抽*24包 整箱实惠装": { tag: "佣金低", salesThen: 210000, commThen: 0.15 },
    "蓝月亮洗衣液 深层洁净 12斤组合装": { tag: "供应链不稳", salesThen: 88000, commThen: 0.15 }, // 佣金回升 15%→18%
    "戴森V12无线吸尘器 轻量家用": { tag: "佣金低", salesThen: 5200, commThen: 0.04 },
  };
  const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
  const eliminated = db.select().from(products).where(eq(products.status, "eliminated")).all();
  let n = 0;
  for (const p of eliminated) {
    const bf = BACKFILL[p.title];
    if (!bf) continue;
    db.insert(decisionReasons)
      .values({
        productId: p.id,
        decision: "eliminated",
        tag: bf.tag,
        note: p.eliminateReason ?? null,
        sales30dAtDecision: bf.salesThen,
        commissionRateAtDecision: bf.commThen,
        createdAt: fortyDaysAgo,
      })
      .run();
    n++;
  }
  console.log(`已回填 ${n} 条淘汰决策留痕（含 2 条可触发"淘汰回头看"）`);
}

seedUser();
seedProducts();
seedScorecard();
seedDecisions();
console.log("seed 完成");
