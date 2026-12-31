# 带货管理平台（个人抖音带货 · 单机版）

一个人使用的抖音带货运营管理平台：选品工作台、利润核算、内容生产、数据看板、到期提醒。
技术栈：Next.js 15（App Router）+ TypeScript + Tailwind + shadcn/ui + Drizzle ORM + SQLite 单文件。

## 从零启动（本机开发，Windows）

前置：Node.js 22+ 和 pnpm。本机已安装便携版，位于 `D:\dev-tools`（若换电脑，从 https://npmmirror.com/mirrors/node/ 下载 Node 22 zip 解压，再 `npm install -g pnpm`）。

```bash
# 1. 让命令行找到 node 和 pnpm（每次新开终端先执行；或把这两个目录加进系统 PATH）
export PATH="/d/dev-tools:/d/dev-tools/node-v22.14.0-win-x64:$PATH"

# 2. 进入项目
cd /d/带货平台

# 3. 安装依赖
pnpm install

# 4. 准备配置（首次）
cp .env.example .env        # 然后编辑 .env，改掉默认密码 admin123

# 5. 建库 + 灌入示例数据（30 条商品，幂等可重复执行）
pnpm db:migrate
pnpm db:seed

# 6. 启动
pnpm dev                    # 开发模式，打开 http://localhost:3000
```

默认登录：用户名 `admin`，密码 `admin123`（来自 `.env` 的 `AUTH_USERNAME` / `AUTH_PASSWORD`，seed 时写入；改密码需删除 `data/daihuo.db` 重新 seed，或在后续版本提供改密页面）。

## 从零启动（Docker）

```bash
docker compose up           # 首次会自动建库 + seed
```

打开 http://localhost:3000 。数据保存在宿主机 `./data/` 目录，备份 = 复制该文件夹。

> 注：当前电脑尚未安装 Docker Desktop，此方式待安装 Docker 后即可使用。

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm dev` | 开发模式启动 |
| `pnpm build && pnpm start` | 生产模式启动 |
| `pnpm db:generate` | 修改 schema 后生成迁移文件 |
| `pnpm db:migrate` | 应用迁移 |
| `pnpm db:seed` | 灌入示例数据（幂等） |
| `pnpm db:studio` | 可视化查看数据库 |

## 目录说明

```
src/
├─ app/            页面与 API（login、products、api/login、api/logout）
├─ db/             schema.ts（全部表定义）、index.ts（连接）、seed.ts（示例数据）
├─ lib/            auth.ts（session）、password.ts（密码哈希）
├─ adapters/       douyin.ts —— 抖音开放接口占位，拿到授权后再实现
└─ components/     shadcn/ui 组件
data/              SQLite 数据库文件（不进 git）
drizzle/           迁移 SQL
```

## 安全边界（写死的红线）

- 不实现抖音账号自动登录、批量养号、批量私信/评论、刷量、爬取页面、绕过风控。
- 外部数据一律手动录入 / CSV 导入 / 粘贴解析；官方接口通过 `src/adapters/douyin.ts` 适配器接入，未授权前为空实现。

## 里程碑进度

- [x] M0 地基：项目骨架、数据库、登录、30 条 seed 商品、双启动方式
- [x] M1 选品工作台：导入、去重、打分、对比、批量决策 —— 日常用法见[《每日选品 SOP》](每日选品SOP.md)
- [ ] M2 利润核算：财务流水、单品 P&L（简单口径：佣金−样品−投流−快递−退货损失）
- [ ] M3 内容生产：口播稿、分镜、排期、违禁词（无 Key 时模板兜底）
- [ ] M4 数据回流+看板：每日录入、趋势、爆品榜
- [ ] M5 提醒+收尾：到期待办、结算对账、导出
