'use strict';

/**
 * Netlify Server 入口。
 * Netlify 会把实例的监听端口注入 process.env.PORT，
 * 路由顺序：平台静态文件（publish 目录）优先，其余（/api/* 等）落到这里。
 */

const { app } = require('../../server/index.js');

const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(`[netlify] dnyucun-board server listening on ${PORT}`);
});
