#!/usr/bin/env bash
# ============================================================
# 本地一键推送部署到腾讯轻量云（打包上传 + 远程安装 + 数据导入）
# 用法:
#   bash scripts/lighthouse-push.sh ubuntu@1.2.3.4 ["域名"]
# 前置: 本机能 ssh 免密登录该服务器（轻量云控制台已绑定密钥）。
# 如果项目根目录存在 data/messages-export.json，会自动导入留言数据。
# ============================================================
set -euo pipefail

TARGET="${1:?用法: bash scripts/lighthouse-push.sh user@host [域名]}"
DOMAIN="${2:-}"

cd "$(dirname "$0")/.."

echo "==> [1/4] 打包项目（排除 node_modules / data / 文档）"
# Windows 原生 scp 不识别 /tmp，暂存目录放在项目内
STAGE="$(pwd)/.deploy-tmp"
mkdir -p "$STAGE"
tar czf "$STAGE/app.tgz" \
  --exclude=node_modules --exclude=data --exclude=.git --exclude=.cloudbase* \
  --exclude='*.md' --exclude=docs --exclude='*.miora' \
  package.json package-lock.json server scripts public deploy Dockerfile .env.example .dockerignore 2>/dev/null || true
[ -f data/messages-export.json ] && cp data/messages-export.json "$STAGE/messages-export.json"

echo "==> [2/4] 上传到服务器"
scp -q "$STAGE/app.tgz" "$TARGET:/tmp/dnyucun-board.tgz"
# 有导出的留言数据则一并上传
if [ -f data/messages-export.json ]; then
  scp -q "$STAGE/messages-export.json" "$TARGET:/tmp/messages-export.json" 2>/dev/null || \
    scp -q data/messages-export.json "$TARGET:/tmp/messages-export.json"
  echo "    携带留言导出文件 $(wc -c < data/messages-export.json) 字节"
fi

echo "==> [3/4] 服务器端安装 / 更新"
ssh "$TARGET" "set -e
  sudo mkdir -p /opt/dnyucun-board/data
  sudo tar xzf /tmp/dnyucun-board.tgz -C /opt/dnyucun-board
  if [ -f /tmp/messages-export.json ]; then
    sudo cp /tmp/messages-export.json /opt/dnyucun-board/data/messages-export.json
  fi
  cd /opt/dnyucun-board
  sudo bash scripts/lighthouse-server-setup.sh '${DOMAIN}'
  if [ -f /opt/dnyucun-board/data/messages-export.json ]; then
    echo '==> [4/4] 导入留言数据'
    sudo -u dnyucunboard node scripts/import-data.js /opt/dnyucun-board/data/messages-export.json
    sudo systemctl restart dnyucun-board
  fi
  rm -f /tmp/dnyucun-board.tgz /tmp/messages-export.json
"

rm -rf "$STAGE"
echo ""
echo "🎉 部署完成！访问 http://$(echo "$TARGET" | cut -d@ -f2)/ （配置域名后 http://域名/）"
echo "   管理员暗号: ssh $TARGET 'sudo cat /opt/dnyucun-board/.env | grep ADMIN_TOKEN'"
