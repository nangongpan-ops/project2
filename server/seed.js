'use strict';

const { getDb, transaction } = require('./db');

/**
 * 示例数据：只在数据库为空时写入，方便本地 / 首次部署立刻看到效果。
 * 生产环境设置 SEED_ON_EMPTY=false 即可关闭。
 */
const SAMPLES = [
  {
    nickname: '阿蕨',
    content: '刚到余村第三天，已经把工位换到窗边了。\n这里的日落比任何效率软件都管用 🌇',
    up: 12,
    replies: [
      {
        nickname: '小鱼',
        content: '窗边那棵银杏下周会更绝，别急着走 🌿',
        up: 3,
      },
      {
        nickname: '',
        content: '求问 WiFi 密码是不是还是黑板上那串？',
        up: 1,
        children: [{ nickname: '阿蕨', content: '是，前台小黑板右下角 📶', up: 2 }],
      },
    ],
  },
  {
    nickname: '慢慢',
    content: '📢 手工肉夹馍本月最后一次预定！15 号出发杭州，归期未定。\n经典（有青椒）8 块，纯肉 10 块，限 30 个，B1 厨房下午五点见～\n接龙已经开始啦，别错过 🤭',
    up: 27,
    down: 1,
    replies: [
      { nickname: '小园子', content: '经典 1 纯肉 1！', up: 4 },
      { nickname: '大雪', content: '2 个经典，谢谢慢慢 🥪', up: 2 },
      { nickname: 'Lucas', content: '候补经典 2 …… 蹲一个捡漏 😭', up: 8 },
    ],
  },
  {
    nickname: '小园子',
    content: '深夜改稿，配一首适合发呆的歌。\n送给所有还没睡的游民 🌙',
    music: { title: 'Here Comes The Sun', artist: 'The Beatles', cover: '', previewUrl: '' },
    up: 19,
    replies: [{ nickname: '发呆', content: '被精准投喂了，谢谢 🎧', up: 2 }],
  },
  {
    nickname: '',
    content: '匿名说一句：其实我上周就想来了，只是怕自己不够「有趣」。\n今天发现，大家也都在认真发呆而已 🍃',
    up: 34,
    down: 0,
    replies: [{ nickname: '红豆奶茶', content: '欢迎！发呆是这里的正式工种 ☕️', up: 6 }],
  },
  {
    nickname: '大燚（yi）',
    content:
      '写点长的，测试一下展开全文。\n\n在余村住到第二个月，慢慢摸出一点规律：早上十点前共享厨房最安静，适合煮咖啡；下午三点后阳光会斜着打进长桌那一片，适合改方案或者干脆什么都不做；晚上八点以后，露台上总有人抱着电脑或者抱着吉他，聊的内容从独立开发一路漂到后天的天气。\n\n如果你刚来，别急着找「组织」，先找个舒服的位置坐下就好。信号会自己连上的 📡',
    up: 15,
    replies: [],
  },
  {
    nickname: 'Amanda',
    content: 'Three weeks here and I still get lost on the way to the studio. Worth it though. ☕️',
    music: { title: 'Weightless', artist: 'Marconi Union', cover: '', previewUrl: '' },
    up: 9,
    replies: [],
  },
  {
    nickname: '阿汉呀',
    content: '有人周末一起骑行去水库吗？轻松骑，不带速度的那种 🚴',
    up: 7,
    replies: [
      { nickname: '虫丁', content: '算我一个！几点集合？', up: 1,
        children: [{ nickname: '阿汉呀', content: '周六早上八点半，门口那棵大树下 🌳', up: 3 }] },
      { nickname: 'Riki', content: '我可以带备用内胎 🛞', up: 2 },
    ],
  },
  {
    nickname: 'aq',
    content: '今天的信号：很好。完毕。',
    up: 5,
    replies: [],
  },
];

const INSERT_SQL = `
  INSERT INTO messages
  (nickname, content, parent_id, reply_to_id, music_title, music_artist,
   music_cover, music_preview, up_count, down_count, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

function seedIfEmpty(force = false) {
  const db = getDb();
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM messages').get();
  if (c > 0 && !force) return 0;

  const insert = db.prepare(INSERT_SQL);
  const base = Date.now();
  let inserted = 0;

  const run = transaction(() => {
    SAMPLES.forEach((sample, index) => {
      const createdAt = new Date(base - (SAMPLES.length - index) * 47 * 60 * 1000).toISOString();
      const music = sample.music || {};

      const info = insert.run(
        sample.nickname || '',
        sample.content || '',
        null,
        null,
        music.title || null,
        music.artist || null,
        music.cover || null,
        music.previewUrl || null,
        sample.up || 0,
        sample.down || 0,
        createdAt
      );
      const parentId = Number(info.lastInsertRowid);
      inserted += 1;

      (sample.replies || []).forEach((reply, rIndex) => {
        const replyAt = new Date(
          base - (SAMPLES.length - index) * 47 * 60 * 1000 + (rIndex + 1) * 9 * 60 * 1000
        ).toISOString();
        const replyInfo = insert.run(
          reply.nickname || '',
          reply.content || '',
          parentId,
          null,
          null,
          null,
          null,
          null,
          reply.up || 0,
          0,
          replyAt
        );
        const replyId = Number(replyInfo.lastInsertRowid);
        inserted += 1;

        (reply.children || []).forEach((child, cIndex) => {
          insert.run(
            child.nickname || '',
            child.content || '',
            parentId,
            replyId,
            null,
            null,
            null,
            null,
            child.up || 0,
            0,
            new Date(
              base - (SAMPLES.length - index) * 47 * 60 * 1000 +
                (rIndex + 1) * 9 * 60 * 1000 +
                (cIndex + 1) * 3 * 60 * 1000
            ).toISOString()
          );
          inserted += 1;
        });
      });
    });
  });

  run();
  return inserted;
}

module.exports = { seedIfEmpty, SAMPLES };
