#!/usr/bin/env node
/**
 * 从 segmentit 内置的 jieba 词典（含词频）抽取常用词，并补齐拼音。
 * 产物：tools/data/words.json —— [[词语, 拼音串, 词频], ...]
 *
 * 说明：segmentit 的词典体积 3.8MB，不适合放进手环包，所以这里只保留
 * 2~4 字的高频词（含聊天常用词），压缩成几十 KB。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEG = 'D:/LiYH/_tools/pinyingen/node_modules/segmentit/dist/cjs/segmentit.js';
const requireFrom = createRequire('D:/LiYH/_tools/pinyingen/package.json');
const { pinyin } = requireFrom('pinyin-pro');

// 聊天里高频、但通用词频不一定靠前的词，强制收录
const SEEDS = [
  '你好', '您好', '谢谢', '再见', '晚安', '早安', '对不起', '没关系', '不客气',
  '帮我', '请问', '什么', '怎么', '为什么', '哪里', '可以', '能不能', '要不要',
  '今天', '明天', '昨天', '现在', '时间', '几点', '天气', '吃饭', '睡觉', '起床',
  '开心', '难过', '喜欢', '讨厌', '想要', '需要', '觉得', '知道', '因为', '所以',
  '但是', '如果', '然后', '已经', '还是', '或者', '一直', '一起', '一下', '一点',
  '生活', '工作', '学习', '学校', '老师', '同学', '朋友', '家人', '手机', '电脑',
  '网络', '电影', '音乐', '游戏', '运动', '健康', '医院', '商店', '回家', '出门',
  '上班', '下班', '开会', '加班', '周末', '假期', '旅行', '加油', '保重', '好久不见',
  '我爱你', '我想你', '请帮我', '写一篇', '翻译', '总结', '解释', '推荐', '告诉',
  '名字', '年龄', '生日', '爱好', '笑话', '故事', '新闻', '股票', '汇率', '计算',
  '提醒', '计划', '安排', '建议', '注意', '安全', '密码', '链接', '地址', '邮件',
];

function parseJieba(text) {
  const out = new Map();
  // 词典条目形如：泥沙|0x100000|9333\n  （\n 在源码里是转义字符）
  const re = /([\u3400-\u9fff]{1,4})\|0x[0-9a-fA-F]+\|(\d+)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const word = m[1];
    const freq = Number(m[2]);
    if (!out.has(word) || out.get(word) < freq) out.set(word, freq);
  }
  return out;
}

function letters(word) {
  const arr = pinyin(word, { toneType: 'none', type: 'array', nonZh: 'removed' });
  if (!arr || !arr.length) return '';
  const key = arr.join('').toLowerCase().replace(/ü/g, 'v');
  return /^[a-z]{2,12}$/.test(key) ? key : '';
}

function main() {
  const raw = fs.readFileSync(SEG, 'utf8');
  const dict = parseJieba(raw);
  console.log('解析词条:', dict.size);

  const candidates = [];
  for (const [word, freq] of dict) {
    if (word.length < 2 || word.length > 4) continue;
    if (freq <= 0) continue;
    candidates.push([word, freq]);
  }
  candidates.sort((a, b) => b[1] - a[1]);
  console.log('候选词:', candidates.length);

  const picked = new Set(SEEDS);
  const result = [];
  // 高频词取前 2600
  for (const [word, freq] of candidates.slice(0, 2600)) picked.add(word);

  for (const word of picked) {
    const key = letters(word);
    if (!key) continue;
    const freq = dict.get(word) || 100;
    result.push([word, key, freq]);
  }

  // 同拼音按词频排序，保证优先候选更好
  result.sort((a, b) => b[2] - a[2]);
  const byKey = new Map();
  for (const item of result) {
    const list = byKey.get(item[1]) || [];
    if (list.length >= 4) continue;
    list.push(item);
    byKey.set(item[1], list);
  }
  const final = [...byKey.values()].flat().map(([w, k]) => [w, k]);

  fs.writeFileSync(
    path.join(ROOT, 'tools', 'data', 'words.json'),
    JSON.stringify(final),
    'utf8',
  );
  console.log('输出词条:', final.length, '大小:', (fs.statSync(path.join(ROOT, 'tools', 'data', 'words.json')).size / 1024).toFixed(1), 'KB');
  for (const w of ['你好', '谢谢', '再见', '帮我', '今天']) {
    console.log(w, '=>', final.find(([x]) => x === w));
  }
}

main();
