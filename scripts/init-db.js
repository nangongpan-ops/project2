'use strict';

const { getDb, closeDb } = require('../server/db');
const { seedIfEmpty } = require('../server/seed');
const repo = require('../server/repository');
const config = require('../server/config');

getDb();
const inserted = seedIfEmpty();

console.log('[init-db] 数据库就绪:', config.DB_PATH);
console.log('[init-db] 本次写入示例数据:', inserted, '条');
console.log('[init-db] 当前统计:', repo.countMessages());
closeDb();
