// PM2 进程配置：pm2 start deploy/ecosystem.config.js
// 注意：当前使用 SQLite + 内存限流 + 进程内 SSE 广播，
// 必须用单实例 fork 模式，不要开 cluster（多实例之间数据/推送不同步）。

module.exports = {
  apps: [
    {
      name: 'dnyucun-board',
      script: 'server/index.js',
      cwd: '/opt/dnyucun-board',
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 3000,
        DB_PATH: '/opt/dnyucun-board/data/board.db',
        TRUST_PROXY: 'true',
      },
      out_file: '/var/log/dnyucun-board/pm2-out.log',
      error_file: '/var/log/dnyucun-board/pm2-error.log',
      merge_logs: true,
      time: true,
    },
  ],
};
