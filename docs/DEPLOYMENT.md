# dnyucun-board 云服务器部署指南

本文档面向「把这个项目部署到自己的云服务器」的完整准备与实施。项目本身已经按生产标准组织：环境变量配置、容器化、健康检查、优雅退出、数据卷、备份脚本、反向代理模板全部就绪。

---

## 0. 部署前检查清单

- [ ] 一台 Linux 云服务器（1 核 1G 足够起步），开放 80 / 443
- [ ] 一个域名，A 记录指向服务器公网 IP
- [ ] Node.js ≥ 22.5（方案 B/C，默认用内置 `node:sqlite`）或 Docker + Compose（方案 A，镜像已含 Node 22）
- [ ] 已生成强随机 `ADMIN_TOKEN`
- [ ] 已决定数据存放位置（**必须放在持久化目录 / 数据卷，不能放在容器可写层**）
- [ ] 已确认 `SEED_ON_EMPTY=false`（生产不要示例数据）

> 🏷️ **站点前缀**：本项目统一使用 `dnyucun-board` —— 镜像 / 容器名、systemd 服务名、Nginx 站点名、部署目录 `/opt/dnyucun-board`、示例域名 `dnyucun-board.example.com` 都以此命名。部署时把示例域名替换成你的真实域名即可（例如 `dnyucun-board.yourdomain.com`）。

生成暗号：

```bash
openssl rand -hex 32
```

> ⚠️ **不要把 3000 端口直接暴露到公网**。应用只监听回环地址，由 Nginx / 云负载均衡对外提供服务，并由它负责 HTTPS 与真实 IP 透传。

---

## 方案 0：腾讯轻量云（Lighthouse）一键部署

专为腾讯轻量云写了两条脚本（Ubuntu 镜像）：

```bash
# 本机一键推送（前置：本机 ssh 免密可登录服务器；控制台已绑定 SSH 密钥）
bash scripts/lighthouse-push.sh ubuntu@服务器公网IP ["你的域名"]

# 或在服务器上手动执行（先上传项目到 /opt/dnyucun-board）
sudo bash scripts/lighthouse-server-setup.sh ["你的域名"]
```

脚本做的事：装 Node 22 + Nginx → 建运行用户 → `/opt/dnyucun-board` 装依赖 → 生成 `.env`（含随机 `ADMIN_TOKEN`，部署后用 `sudo cat /opt/dnyucun-board/.env | grep ADMIN_TOKEN` 查看）→ 安装 systemd 服务 → 配 Nginx（含 SSE `proxy_buffering off`）→ 健康检查。脚本可重复执行（幂等）。

**数据迁移**：若项目根目录有 `data/messages-export.json`（用 `npm run data:export -- --base 旧站点地址` 导出），push 脚本会自动在服务器上执行 `npm run data:import` 合并留言。

**轻量云防火墙**：在轻量云控制台「防火墙」放行 TCP 80（及后续 443）。服务器内部仍由 Nginx 反代 3000。

**HTTPS**：域名解析好后执行 `sudo certbot --nginx -d 你的域名`（`apt install certbot python3-certbot-nginx`）。

---

## 方案 A：Docker Compose（推荐）

镜像基于 `node:22-bookworm-slim`，多阶段构建，最终以非 root 的 `node` 用户运行，内置 `HEALTHCHECK`，数据落在命名卷 `board-data`。

### A.1 安装 Docker

```bash
curl -fsSL https://get.docker.com | sh
docker --version
docker compose version
```

### A.2 上传代码

```bash
sudo mkdir -p /opt/dnyucun-board
# 本地：把整个 dnyucun-board 目录上传（不含 node_modules / data / .env）
scp -r ./dnyucun-board/* user@your-server:/opt/dnyucun-board/
```

或从 Git 仓库克隆后 `cd dnyucun-board`。

### A.3 配置环境变量

```bash
cd /opt/dnyucun-board
cp .env.example .env
nano .env
```

`docker-compose.yml` 通过 `env_file: .env` 读取，同时又显式覆盖了几个关键项。生产 `.env` 建议至少设置：

```ini
NODE_ENV=production
ADMIN_TOKEN=这里换成 openssl rand -hex 32 的结果
SITE_NAME=你的社区名
SITE_TITLE=公开留言板
SITE_TAGLINE=你的社区宣言
SEED_ON_EMPTY=false
TRUST_PROXY=true
MUSIC_ENABLED=true
```

> 首次部署想先看示例数据：临时把 compose 里的 `SEED_ON_EMPTY` 改成 `"true"`，起一次后再改回 `"false"`。数据库非空后 seed 不会再写入。

### A.4 初始化数据库（可选）

容器首次启动会自动建表。如需显式初始化：

```bash
docker compose run --rm board node scripts/init-db.js
```

### A.5 启动

```bash
# 只跑应用（由宿主机 Nginx 反代）
docker compose up -d --build

# 或者连容器化 Nginx 一起跑（暴露 80 端口）
docker compose --profile proxy up -d --build
```

### A.6 验证

```bash
docker compose ps                         # STATUS 应为 healthy
curl http://127.0.0.1:3000/api/health    # {"status":"ok",...}
BASE_URL=http://127.0.0.1:3000 npm run smoke
```

浏览器访问 `http://你的域名`（或先 `http://服务器IP`），应能看到留言板。

### A.7 宿主机 Nginx + HTTPS

把 `deploy/nginx-site.conf` 复制到 `/etc/nginx/sites-available/dnyucun-board`，改 `server_name`，软链启用后：

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d dnyucun-board.example.com
```

certbot 会自动补上 443、证书与 80→443 跳转。

### A.8 更新 / 回滚

```bash
cd /opt/dnyucun-board
git pull                                  # 或重新上传代码
docker compose up -d --build              # 重建镜像，数据卷不动
docker compose logs -f board              # 看日志

# 回滚：把代码切回上一个 tag，再执行同样的 up -d --build
```

---

## 方案 B：裸机 Node.js + systemd + Nginx

适合不想用 Docker 的场景。

### B.1 创建专用用户与目录

```bash
sudo useradd -r -m -s /usr/sbin/nologin dnyucunboard
sudo mkdir -p /opt/dnyucun-board /var/log/dnyucun-board /opt/dnyucun-board/data
sudo chown -R dnyucunboard:dnyucunboard /opt/dnyucun-board /var/log/dnyucun-board
```

### B.2 安装依赖并初始化

```bash
cd /opt/dnyucun-board
sudo -u dnyucunboard npm ci --omit=dev --no-audit --no-fund   # 用项目里的 package-lock.json
sudo -u dnyucunboard npm run db:init
```

> **默认零原生依赖**：`npm ci` 只安装 Express，数据库直接使用 Node 内置的 `node:sqlite`，不会触发 node-gyp 编译，在 ARM / 国内网络环境下也不会卡住。若服务器是 Node 20，或你偏好成熟原生驱动，额外执行 `npm i better-sqlite3` 即可，`server/db.js` 会自动检测并优先使用（可用 `curl -s localhost:3000/api/health | jq .driver` 确认当前驱动）。

### B.3 环境变量

```bash
sudo -u dnyucunboard cp .env.example .env
sudo -u dnyucunboard nano .env
```

关键项：

```ini
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
DB_PATH=/opt/dnyucun-board/data/board.db
ADMIN_TOKEN=<强随机串>
SEED_ON_EMPTY=false
TRUST_PROXY=true
```

### B.4 注册 systemd 服务

```bash
sudo cp deploy/dnyucun-board.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnyucun-board
sudo systemctl status dnyucun-board
journalctl -u dnyucun-board -f
```

服务已配置 `Restart=always`、优雅退出（SIGTERM → 停 SSE → 关 HTTP → 关 DB）、`ProtectSystem=strict` + `ReadWritePaths` 只放行数据目录。

### B.5 Nginx 与 HTTPS

```bash
sudo cp deploy/nginx-site.conf /etc/nginx/sites-available/dnyucun-board
sudo sed -i 's/dnyucun-board.example.com/你的域名/g' /etc/nginx/sites-available/dnyucun-board
sudo ln -s /etc/nginx/sites-available/dnyucun-board /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d 你的域名
```

---

## 方案 C：PM2

```bash
npm i -g pm2
sudo cp deploy/ecosystem.config.js /opt/dnyucun-board/deploy/
pm2 start /opt/dnyucun-board/deploy/ecosystem.config.js
pm2 save && pm2 startup        # 开机自启
pm2 logs dnyucun-board
```

⚠️ **必须用 `exec_mode: fork` + `instances: 1`**（配置里已写死）。当前 SQLite + 进程内 SSE 广播 + 内存限流不支持多进程，开 cluster 会导致数据视图不一致、实时推送丢失。

---

## 5. Nginx / SSE 关键配置（最容易踩的坑）

留言板通过 `GET /api/events` 建立 SSE 长连接。Nginx 默认会缓冲响应，导致「别人发了言我这边不刷新」。后端已发送 `X-Accel-Buffering: no`，Nginx 侧还必须：

```nginx
proxy_buffering      off;
proxy_cache          off;
proxy_read_timeout   3600s;
proxy_send_timeout   3600s;
proxy_http_version   1.1;
proxy_set_header     Connection "";
```

`deploy/nginx-site.conf` 与 `nginx/nginx.conf` 都已包含。若前端显示「轮询同步中」而不是「实时同步中」，十有八九是这一项没生效——可先用 `curl -N http://127.0.0.1:3000/api/events` 直连后端确认能持续收到帧，再排查代理层。

同时把 `TRUST_PROXY=true`，这样限流拿到的是真实客户端 IP 而不是 Nginx 的 127.0.0.1。

---

## 6. 数据持久化、备份与恢复

### 数据在哪

- Docker：`board-data` 命名卷 → 容器内 `/app/data/board.db`（另有 `-wal` / `-shm`）
- 裸机：`/opt/dnyucun-board/data/board.db`

**备份 / 迁移 / 升级时必须整体保留 `data/` 目录**，不要只拷 `.db` 文件而丢掉 WAL。

### 在线备份

脚本使用 SQLite 官方 backup API 复制一致性快照，WAL 模式下也安全：

```bash
npm run db:backup                              # 输出到 data/backups/
/opt/dnyucun-board/deploy/backup.sh                # 带时间戳 + 只保留最近 14 份
```

定时（每天 03:00）：

```bash
sudo crontab -e
0 3 * * * /opt/dnyucun-board/deploy/backup.sh >> /var/log/dnyucun-board/backup.log 2>&1
```

Docker 环境：

```bash
docker compose exec board node scripts/backup.js /app/data/backups/manual.db
docker cp dnyucun-board:/app/data/backups/manual.db ./manual.db
```

### 恢复

```bash
sudo systemctl stop dnyucun-board          # 或 docker compose stop board
cp backups/board-XXXX.db data/board.db
rm -f data/board.db-wal data/board.db-shm
sudo chown dnyucunboard:dnyucunboard data/board.db
sudo systemctl start dnyucun-board
curl localhost:3000/api/health
```

---

## 7. 安全加固清单

- [x] `ADMIN_TOKEN` 使用 `openssl rand -hex 32`，且不提交到仓库（`.env` 已在 `.gitignore`）
- [x] 未配置 `ADMIN_TOKEN` 时删除接口直接返回 403，前端也不弹管理员框
- [x] 全站双层限流（读 120 / 写 15 每分钟每 IP），可在 `.env` 调整
- [x] 所有用户内容转义输出；封面 / 试听 URL 只接受 `http(s)`
- [x] 全部 SQL 参数化；`express.json` 限制 32KB
- [x] 容器以非 root 运行、`NoNewPrivileges`、`ProtectSystem=strict`
- [ ] 开启 HTTPS（certbot），并加上 HSTS
- [ ] 云服务器安全组只放行 80 / 443 / SSH；3000 仅本机可访问
- [ ] 前后端分离部署时才设置 `CORS_ORIGIN`，同源留空
- [ ] 定期把 `data/` 备份到对象存储 / 另一台机器（本地备份不能防整机故障）
- [ ] 如开放注册或高流量场景，考虑在 Nginx 层再加一层限流与 WAF

---

## 8. 监控与日志

| 用途 | 命令 / 路径 |
| --- | --- |
| 健康检查 | `curl -s localhost:3000/api/health`（含留言数、SSE 连接数、功能开关） |
| 部署自检 | `BASE_URL=http://127.0.0.1:3000 ADMIN_TOKEN=xxx npm run smoke` |
| Docker 日志 | `docker compose logs -f board` |
| systemd 日志 | `journalctl -u dnyucun-board -f` |
| Nginx 日志 | `/var/log/nginx/dnyucun-board.access.log` / `.error.log` |
| 应用日志 | `/var/log/dnyucun-board/out.log` / `error.log` |

`npm run smoke` 会依次验证健康检查、配置、列表、发布、回复、表态、表态回显、搜歌、SSE、首页，并可用 `ADMIN_TOKEN` 自动清理测试数据，退出码可直接接入 CI / 部署流水线。

建议在云监控里对 `/api/health` 配一个 HTTP 探活（期望 200 且 `status=ok`）。

---

## 9. 故障排查

| 现象 | 排查方向 |
| --- | --- |
| 页面能开但一直「正在接收信号」 | `curl localhost:3000/api/messages` 看返回；检查 `DB_PATH` 目录权限 |
| 前端显示「轮询同步中」 | Nginx 未关 `proxy_buffering`；用 `curl -N` 直连 `/api/events` 对比 |
| 搜歌一直失败 | 国内网络访问 iTunes 不稳：设 `MUSIC_ENABLED=false` 或把 `MUSIC_API_BASE` 指向自建镜像 |
| 发帖 429 | 触发写限流，调 `WRITE_RATE_LIMIT_MAX`；若全站共用一个出口 IP，适当放宽 |
| 管理员删除 403 | `.env` 里没设 `ADMIN_TOKEN`，或容器环境变量没生效（`docker compose exec board env \| grep ADMIN`） |
| 表态计数不涨 | 检查 `/api/health` 的数据库统计；确认 `voterId` 合法（前端自动生成本地随机 ID） |
| 重启后数据没了 | Docker 没挂 `board-data` 卷，或把 `DB_PATH` 指到了容器可写层 |
| 启动报 SQLite / `node:sqlite` 相关错误 | 确认 `node -v ≥ 22.5`；或 `npm i better-sqlite3` 换用原生驱动；检查 `DB_PATH` 所在目录可写 |
| `npm install` 卡很久 | 正常情况下只装 Express，应是秒级；若卡住检查 registry 连通性（`npm config get registry`）或换国内镜像 |

---

## 10. 后续演进路径

当前是**单机单实例**最优解，代码已按可替换的分层组织（`repository.js` 封装全部 SQL、`security.js` 封装限流、`sse.js` 封装广播）。若要扩展到多实例 / 更大规模：

1. **数据库**：把 `repository.js` 的 SQLite 实现换成 PostgreSQL（表结构可直接平移，主键改 `BIGSERIAL`，`MAX(0, x)` 改 `GREATEST(0, x)`），连接串放进 `DATABASE_URL`。
2. **实时推送**：`sse.js` 的进程内 `Set` 换成 Redis Pub/Sub，各实例订阅同一频道后向自己的 SSE 客户端广播。
3. **限流**：`security.js` 的内存 `Map` 换成 Redis 计数器（如 `INCR + EXPIRE`），多实例才会共享配额。
4. **横向扩容**：以上三步完成后即可去掉 PM2 的 `instances: 1` 限制，前面挂负载均衡（需开启 sticky 或依赖第 2 步的 Pub/Sub，SSE 本身不要求粘性）。
5. **静态资源**：把 `public/` 交给 CDN / 对象存储，进一步减轻 Node 进程负担。

这些改动都局限在单个模块内，`routes.js` 与前端 `public/app.js` 基本无需改动。

---

## 11. 命令速查

```bash
# Docker
docker compose up -d --build
docker compose ps
docker compose logs -f board
docker compose restart board
curl -s localhost:3000/api/health | jq

# 裸机
sudo systemctl start|stop|restart|status dnyucun-board
journalctl -u dnyucun-board -f

# 数据
npm run db:init && npm run db:backup
/opt/dnyucun-board/deploy/backup.sh

# 自检
BASE_URL=http://127.0.0.1:3000 ADMIN_TOKEN=xxx npm run smoke
```
