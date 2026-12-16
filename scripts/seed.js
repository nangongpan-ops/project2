'use strict';

const { getDb, closeDb } = require('../server/db');
const { seedIfEmpty } = require('../server/seed');
const repo = require('../server/repository');

getDb();
const inserted = seedIfEmpty(true);
console.log(`[seed] 强制写入 ${inserted} 条示例数据`);
console.log('[seed] 当前统计:', repo.countMessages());
closeDb();
