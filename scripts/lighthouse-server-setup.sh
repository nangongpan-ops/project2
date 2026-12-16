#!/usr/bin/env bash
# ============================================================
# dnyucun-board 腾讯轻量云服务器端安装脚本（幂等，可重复执行）
# 用法（在服务器上以 sudo 执行）:
#   sudo bash scripts/lighthouse-server-setup.sh [域名或留空]
# 留空域名时 Nginx 使用 server_name _，直接用 IP 访问。
# ============================================================
set -euo pipefail

APP_DIR="/opt/dnyucun-board"
SERVICE_NAME="dnyucun-board"
RUN_USER="dnyucunboard"
DOMAIN="${1:-}"

echo "==> [1/7] 基础依赖检查"
node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  local major minor
  major=$(node -v | sed 's/^v//' | cut -d. -f1)
  minor=$(node -v | sed 's/^v//' | cut -d. -f2)
  [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 5 ]; }
}
if ! node_ok; then
  # 优先用系统源（新版 Ubuntu 自带的 Node 通常 >= 22.5，无需外部源）
  apt-get update -qq >/dev/null || true
  apt-get install -y nodejs npm >/dev/null 2>&1 || true
fi
if ! node_ok; then
  echo "    系统源 Node 版本不足，改用 NodeSource 22.x..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y nodejs >/dev/null
fi
node_ok || { echo "❌ Node 安装失败（需 >= 22.5）"; exit 1; }
echo "    Node $(node -v)"
if ! command -v nginx >/dev/null 2>&1; then
  echo "    安装 nginx..."
  apt-get update -qq >/dev/null && apt-get install -y nginx >/dev/null
fi

echo "==> [2/7] 运行用户与目录"
id -u "$RUN_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$RUN_USER"
mkdir -p "$APP_DIR/data" /var/log/dnyucun-board
# 数据目录与日志必须归运行用户所有，SQLite 才能建库/写 WAL
chown -R "$RUN_USER:$RUN_USER" "$APP_DIR/data" /var/log/dnyucun-board

echo "==> [3/7] 依赖安装"
cd "$APP_DIR"
npm install --omit=dev --no-audit --no-fund >/dev/null

echo "==> [4/7] 环境变量 (.env)"
if [ ! -f "$APP_DIR/.env" ]; then
  ADMIN_TOKEN=$(openssl rand -hex 12)
  cat > "$APP_DIR/.env" <<EOF
NODE_ENV=production
PORT=3000
DB_PATH=/opt/dnyucun-board/data/board.db
SEED_ON_EMPTY=true
TRUST_PROXY=true
SITE_NAME=DN余村数字游民社区
ADMIN_TOKEN=$ADMIN_TOKEN
EOF
  chown "$RUN_USER:$RUN_USER" "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
  echo "    已生成 .env，管理员暗号: $ADMIN_TOKEN"
  echo "    （查看: sudo cat $APP_DIR/.env | grep ADMIN_TOKEN）"
else
  echo "    .env 已存在，跳过"
fi

echo "==> [5/7] systemd 服务"
# 单元文件里的 node 路径按实际安装位置修正
NODE_BIN=$(command -v node)
sed "s|ExecStart=/usr/bin/node|ExecStart=$NODE_BIN|" deploy/dnyucun-board.service > /etc/systemd/system/${SERVICE_NAME}.service
systemctl daemon-reload
systemctl enable "$SERVICE_NAME" >/dev/null
systemctl restart "$SERVICE_NAME"

echo "==> [6/7] Nginx 站点"
if [ -n "$DOMAIN" ] && [ "$DOMAIN" != "_" ]; then
  SERVER_NAME="$DOMAIN"
else
  SERVER_NAME="_"
fi
sed "s|server_name dnyucun-board.example.com;|server_name $SERVER_NAME;|" deploy/nginx-site.conf > /etc/nginx/sites-available/${SERVICE_NAME}
ln -sf /etc/nginx/sites-available/${SERVICE_NAME} /etc/nginx/sites-enabled/${SERVICE_NAME}
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "==> [7/7] 健康检查"
for i in $(seq 1 15); do
  if curl -sf http://127.0.0.1:3000/api/health >/dev/null; then
    echo ""
    echo "✅ 服务已就绪"
    curl -s http://127.0.0.1:3000/api/health | head -c 300; echo ""
    exit 0
  fi
  printf '.' && sleep 1
done
echo "❌ 健康检查未通过，查看日志: journalctl -u $SERVICE_NAME -n 50 --no-pager"
exit 1
