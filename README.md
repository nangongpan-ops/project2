# dnyucun-board · DN余村数字游民社区公共留言板

一个**可自托管**的公开留言板平台。产品形态参考 [dna-board.netlify.app](https://dna-board.netlify.app/)（发布信号、配一首歌、楼中楼回复、🙌/🙈 表态、四套主题、中英双语），但为「部署到自己的云服务器」做了完整重构：**自带后端 + 本地数据库，前端零外部 CDN 依赖**。

---

## 与参考站的差异（为什么要重写）

| 参考站 | 本项目 |
| --- | --- |
| Netlify 静态托管 + 外部 Supabase 数据库 | 自带 Express API + 本地 SQLite，数据完全自主 |
| Tailwind CDN / Supabase SDK CDN | 前端 100% 本地资源，断网也能加载 |
| 每 3 秒轮询全量刷新 | **SSE 实时推送**，断线自动降级为 5 秒轮询 |
| 搜歌依赖 Netlify Function | 服务端代理 + 超时 + 缓存，可配置镜像或关闭 |
| 音乐信息塞在 `content` 的 `[music:...]` 标记里 | 独立字段存储，查询与校验都干净 |
| 管理员暗号靠前端 `prompt` + RPC | 服务端 `ADMIN_TOKEN` 常量时间比较，前端不留密钥 |
| 需要 Netlify / Supabase 账号 | 任意云服务器，`docker compose up -d` 即可 |

---

## 功能清单

- 匿名或自定义 ID 发布留言，随机 emoji 头像（按昵称 / ID 稳定哈希）
- 🎵 在线搜歌、30 秒试听，随留言附上音乐卡片（黑胶旋转 + 音浪动画）
- 卡片瀑布流（1 / 2 / 3 列响应式），长文折叠 + 浮层展开全文
- **树形楼中楼回复**，支持 @ 某人，@ 高亮
- 🙌 / 🙈 表态，服务端按访客去重，可取消、可切换
- 关键词搜索留言、分页「加载更多」
- 4 套主题（浅色 / 翠绿 / 琥珀 / 赛博）、中英双语，偏好本地记忆
- 管理员模式：连点卡片 5 次 → 输入暗号 → 删除（含级联回复）
- 输入校验、HTML 转义、URL 白名单、双层限流、参数化 SQL
- `/api/health` 健康检查 + `npm run smoke` 部署自检脚本

## 技术栈

`Node.js ≥ 22.5` · `Express 4` · `SQLite（WAL）` · 原生 HTML/CSS/JS · `SSE`

**数据库驱动自适应（重点）**：`server/db.js` 会优先尝试 `better-sqlite3`（若已安装），否则自动回退到 **Node 内置的 `node:sqlite`**。因此本项目**默认零原生依赖**——`npm install` 只装 Express，秒级完成，不会因原生模块下载 / 编译失败而卡住；同时又保留在生产环境手动 `npm i better-sqlite3` 换用成熟驱动的能力（Node 20 环境也适用）。`/api/health` 会返回当前实际使用的驱动。

> 目前是**单机单实例**设计（SQLite + 进程内 SSE 广播 + 内存限流）。横向扩展的演进路径见部署文档最后一节。

---

## 本地运行

> 需要 Node.js ≥ 22.5（用到内置的 `node:sqlite`）。用 `node -v` 确认。

```bash
cd dnyucun-board
npm install                  # 只装 Express，无原生编译；生成 package-lock.json 请一并提交
cp .env.example .env         # Windows: copy .env.example .env
npm run db:init              # 建表 + 写入示例数据
npm start
```

可选：若服务器是 Node 20，或想用成熟原生驱动，执行 `npm i better-sqlite3` 即可，代码会自动优先使用它。

打开 <http://localhost:3000>。

开发模式（文件改动自动重启）：`npm run dev`

部署自检（服务已启动时另开一个终端）：`npm run smoke`

---

## 目录结构

```
dnyucun-board/
├── server/                 # 后端
│   ├── index.js            # 入口：中间件、静态托管、优雅退出
│   ├── config.js           # 环境变量集中管理（自带 .env 读取）
│   ├── db.js               # 双驱动自适应 + 表结构 / 索引迁移 + 兼容事务
│   ├── repository.js       # 全部 SQL（参数化）
│   ├── routes.js           # REST API + SSE 广播
│   ├── sse.js              # 实时推送
│   ├── music.js            # iTunes 搜歌代理（超时 / 缓存）
│   ├── security.js         # 校验、转义、限流、管理员鉴权
│   └── seed.js             # 示例数据
├── public/                 # 前端（纯静态，无构建步骤）
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── favicon.svg
├── scripts/
│   ├── init-db.js          # 初始化数据库
│   ├── seed.js             # 强制灌示例数据
│   ├── backup.js           # SQLite 在线一致性备份
│   └── smoke-test.js       # 部署后 API 自检
├── deploy/                 # 裸机部署资产
│   ├── nginx-site.conf     # Nginx 反代（含 SSE 配置）
│   ├── dnyucun-board.service   # systemd unit
│   ├── ecosystem.config.js # PM2 配置
│   └── backup.sh           # 定时备份 + 保留策略
├── nginx/nginx.conf        # Compose 版 Nginx
├── Dockerfile              # 多阶段、非 root、数据卷、健康检查
├── docker-compose.yml
├── .env.example
└── docs/DEPLOYMENT.md      # ★ 完整部署指南
```

---

## 环境变量

完整模板见 `.env.example`，常用项：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | 监听地址 |
| `DB_PATH` | `./data/board.db` | SQLite 文件路径，Docker 中指向数据卷 |
| `SITE_NAME` / `SITE_TITLE` / `SITE_TAGLINE` | 见模板 | 站点文案，改环境变量即时生效，无需重新构建 |
| `ADMIN_TOKEN` | 空 | **留空则完全禁用删除接口**；务必用长随机串 |
| `SEED_ON_EMPTY` | `true` | 生产建议 `false` |
| `TRUST_PROXY` | `false` | 走 Nginx / 负载均衡时设 `true`，限流才拿得到真实 IP |
| `RATE_LIMIT_MAX` / `WRITE_RATE_LIMIT_MAX` | `120` / `15` | 每分钟每 IP 的读 / 写请求上限 |
| `MUSIC_ENABLED` / `MUSIC_API_BASE` | `true` / iTunes | 国内服务器不通时可关掉或换镜像 |
| `CORS_ORIGIN` | 空 | 前后端分离部署时填前端域名，同源留空 |

生成管理员暗号：`openssl rand -hex 32`

---

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查、版本、统计、功能开关 |
| `GET` | `/api/config` | 前端站点配置 |
| `GET` | `/api/messages?limit=&before=&q=` | 主留言分页（含各自全部回复） |
| `GET` | `/api/messages/:id` | 单条详情 |
| `GET` | `/api/reactions?voter=&ids=` | 当前访客表态回显 |
| `GET` | `/api/events` | SSE 实时事件流 |
| `POST` | `/api/messages` | 发布留言 |
| `POST` | `/api/messages/:id/replies` | 发表回复 |
| `POST` | `/api/messages/:id/reactions` | 表态 |
| `DELETE` | `/api/messages/:id` | 管理员删除（需 `X-Admin-Token` 头） |
| `GET` | `/api/music?q=&lang=` | 在线搜歌代理 |

---

## 部署到腾讯云 CloudBase（云托管 CloudRun）

已部署到 CloudBase **国内站 / ap-shanghai**，采用 **云托管容器模式**（因为本项目有 SSE 长连接 + 常驻 Express 进程，静态托管和云函数都不适用）。

| 项 | 值 |
| --- | --- |
| **访问域名** | **https://dnyucun-board-365635-12-1375347587.sh.run.tcloudbase.com** |
| 环境 ID | `dnyucun-d2gjkufj6375e4617` |
| 环境别名 / 套餐 | `dnyucun` / 体验版（baas，到期 2027-06-14） |
| 服务名 | `dnyucun-board` |
| 容器端口 | `3000`（`--port 3000`，公网 `PUBLIC` 访问） |
| 副本数 | `min=1 / max=1`（**必须单副本**，见下方数据说明） |
| 运行时 | 项目 `Dockerfile` 的 `node:22-bookworm-slim`，使用 Node 内置 `node:sqlite` |
| 管理员暗号 | 通过 `ADMIN_TOKEN` 环境变量注入（不写在代码里） |
| 站点配置 | `cloudbaserc.json`（记录 envId / serviceName）、`.cloudbaseignore`（上传排除项） |

**一键重新部署**（需先 `tcb login`，CLI ≥ 3.0）：

```bash
cd dnyucun-board
tcb cloudrun deploy \
  --service-name dnyucun-board \
  --source "$(pwd)" \
  --env-id dnyucun-d2gjkufj6375e4617 \
  --port 3000 \
  --open-access-types PUBLIC \
  --min-num 1 --max-num 1 \
  --force --wait --json
```

**管理员登录**：站点是公开匿名留言板，没有账号体系。管理员入口是**连点任意卡片 5 次** →
在弹出的输入框填入 `ADMIN_TOKEN` 的值 → 即可删除留言（含级联回复）。
本次部署注入的暗号保存在云端服务的环境变量里，查看方式：
`tcb cloudrun detail --service-name dnyucun-board --env-id dnyucun-d2gjkufj6375e4617 --json`
（返回 `ServerConfig.EnvParams`）。**不要把它写进前端代码或提交到仓库**。

**上线后实测结果**（2026-12-14）：`/api/health` 200（`production` / `node:sqlite` / 8 条示例留言）、
`/api/config` 品牌为「DN余村数字游民社区」、首页与 CSS/JS/favicon 全部 200；
发帖 / 楼中楼回复 / 🙌 表态与去重回显 / 管理员删除 / 在线搜歌 / **SSE 实时推送** 均端到端验证通过，
测试数据已清理。

> 搜歌走 iTunes Search API：云端节点可正常访问（英文关键词返回结果）。
> **注意** 直接对 `/api/music?q=中文` 传未编码的中文会被网关以 400 `Bad Request` 拒绝，
> 浏览器前端已用 `URLSearchParams` 编码，不受影响；若用 curl 自测请加 `-G --data-urlencode`。

常用运维：

```bash
tcb cloudrun list   --env-id dnyucun-d2gjkufj6375e4617          # 服务列表 / 状态
tcb cloudrun detail --service-name dnyucun-board --env-id dnyucun-d2gjkufj6375e4617 --json  # 域名、配置
tcb cloudrun record list --service-name dnyucun-board --env-id dnyucun-d2gjkufj6375e4617   # 发版记录
tcb cloudrun logs process --run-id <RunId> --env-id dnyucun-d2gjkufj6375e4617             # 运行日志
```

> **首次部署前置**：全新环境必须先开通云托管资源，否则 `CreateCloudRunServer` 报「云托管资源未开通」。
> 控制台：环境 → 云托管 → 开通；或 API：`tcb api tcbr InitializeCloudRunResource --api-version 2022-02-17 --body '{"EnvType":"baas","EnvId":"dnyucun-d2gjkufj6375e4617","Source":"cloud","Channel":"cloud"}' --json`。

> ⚠️ **数据持久化限制（重要）**：本项目用本地 SQLite 文件存留言，而云托管容器是**无状态**的——
> 容器重启 / 重新部署 / 扩缩容后，磁盘数据会丢失，重启时由 `SEED_ON_EMPTY=true` 重新灌入示例数据。
> 因此**必须保持单副本**（多副本各写各的库，数据会分裂），且不适合作为长期生产存储。
> 正式长期运行请二选一：① 把数据层迁到 CloudBase 云数据库（PostgreSQL / 文档数据库），
> ② 挂载持久化文件存储（CFS/NFS）并把 `DB_PATH` 指过去，同时设 `SEED_ON_EMPTY=false`。
> 迁移到 PostgreSQL / 多实例的完整演进路径见 `docs/DEPLOYMENT.md` 最后一节。

## 自建服务器部署

**详见 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)**，涵盖：

- 方案 A：Docker Compose（推荐，含可选 Nginx profile）
- 方案 B：裸机 Node + systemd + Nginx + HTTPS
- 方案 C：PM2
- 反向代理中 **SSE 必须关闭 buffering** 的关键配置
- 数据卷、在线备份、恢复与定时清理
- 安全加固清单、监控、故障排查
- 后续迁移到 PostgreSQL / 多实例的演进路径

---

## 安全说明

- 所有用户内容在渲染前经 `escapeHtml` 转义；封面 / 试听 URL 只接受 `http(s)`，杜绝 `javascript:` 注入
- 所有 SQL 均使用参数化查询或预编译语句
- 管理员令牌只在服务端比对（SHA-256 + `timingSafeEqual`），前端不持久化
- 双层限流：全站 API + 写操作独立阈值
- 生产环境务必：设置 `ADMIN_TOKEN`、开启 HTTPS、`SEED_ON_EMPTY=false`、只把 3000 端口暴露给本机 Nginx

---

## 常用命令

```bash
npm start            # 启动
npm run dev          # 开发热重载
npm run db:init      # 初始化 / 迁移数据库
npm run db:seed      # 强制写入示例数据
npm run db:backup    # 在线备份
npm run smoke        # 部署自检
npm run check        # JS 语法检查
```
