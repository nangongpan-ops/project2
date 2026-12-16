#!/usr/bin/env bash
# ============================================================
# dnyucun-board 数据备份脚本
# 建议加入 crontab：0 3 * * * /opt/dnyucun-board/deploy/backup.sh >> /var/log/dnyucun-board/backup.log 2>&1
# 可用环境变量：APP_DIR / BACKUP_DIR / KEEP（保留份数，默认 14）
# ============================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/dnyucun-board}"
BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/data/backups}"
KEEP="${KEEP:-14}"

mkdir -p "$BACKUP_DIR"
cd "$APP_DIR"

STAMP="$(date +%Y%m%d-%H%M%S)"
node scripts/backup.js "${BACKUP_DIR}/board-${STAMP}.db"

# 只保留最近 KEEP 份，避免备份撑满磁盘
ls -1t "${BACKUP_DIR}"/board-*.db 2>/dev/null \
  | tail -n +"$((KEEP + 1))" \
  | xargs -r rm -f

echo "[backup] $(date '+%F %T') 完成，保留最近 ${KEEP} 份于 ${BACKUP_DIR}"
