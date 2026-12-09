#!/usr/bin/env node
/**
 * 生成手环端紧凑拼音词库（无需额外依赖）。
 *
 * 输入：
 *  - tools/data/dict1.mjs     音节 -> 汉字表（pinyin-pro, MIT）
 *  - tools/data/words.json    常用词 + 拼音 + 词频（tools/extract_words.mjs 生成）
 *  - tools/data/SUBTLEX-CH-CHR.json  汉字字频（SUBTLEX-CH, MIT）
 * 输出：
 *  - band-app/src/common/pinyin_dict.js
 *
 * 排序：候选汉字按真实语料词频排序；候选词按词频排序。这样“我/你/的”等
 * 高频字会稳定排在各音节候选的第一位。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'tools', 'data');
const OUT = path.join(ROOT, 'band-app', 'src', 'common', 'pinyin_dict.js');

const TONE_MAP = {
  ā: 'a', á: 'a', ǎ: 'a', à: 'a',
  ē: 'e', é: 'e', ě: 'e', è: 'e',
  ī: 'i', í: 'i', ǐ: 'i', ì: 'i',
  ō: 'o', ó: 'o', ǒ: 'o', ò: 'o',
  ū: 'u', ú: 'u', ǔ: 'u', ù: 'u',
  ǖ: 'v', ǘ: 'v', ǚ: 'v', ǜ: 'v', ü: 'v',
  ń: 'n', ň: 'n', ǹ: 'n',
};

function stripTone(s) {
  let out = '';
  for (const ch of s) out += TONE_MAP[ch] || ch;
  return out.toLowerCase().replace(/[^a-z]/g, '');
}

function parseSyllables(text) {
  const map = new Map();
  const lines = text.split(/\r?\n/);
  let key = null;
  let buf = '';

  const push = (k, body) => {
    if (!k) return;
    const chars = [...body.matchAll(/'([^']*)'/g)]
      .map((x) => x[1])
      .filter((c) => c.length === 1);
    if (!chars.length) return;
    // 一个条目可能是多音字，如 'de dì dí dī'，需要拆到每个音节下
    for (const raw of k.split(/\s+/)) {
      const syl = stripTone(raw);
      if (!/^[a-z]{1,6}$/.test(syl)) continue;
      if (!map.has(syl)) map.set(syl, []);
      const list = map.get(syl);
      for (const c of chars) if (!list.includes(c)) list.push(c);
    }
  };

  for (const line of lines) {
    const m = line.match(/^\s{4}([^:]+):\s*(.*)$/);
    if (m) {
      if (key !== null) push(key, buf);
      key = m[1].replace(/['"]/g, '').trim();
      buf = m[2] || '';
      if (buf.includes(']')) {
        push(key, buf);
        key = null;
        buf = '';
      }
      continue;
    }
    if (key !== null) {
      buf += line;
      if (line.includes(']')) {
        push(key, buf);
        key = null;
        buf = '';
      }
    }
  }
  if (key !== null) push(key, buf);
  return map;
}

function main() {
  const syllables = parseSyllables(fs.readFileSync(path.join(DATA, 'dict1.mjs'), 'utf8'));

  // 字频
  const freqRaw = JSON.parse(fs.readFileSync(path.join(DATA, 'SUBTLEX-CH-CHR.json'), 'utf8'));
  const freq = new Map();
  for (const row of freqRaw.data) freq.set(row.Character, row.logCHR || 0);

  // 音节 -> 候选汉字（最多 24 个，按字频降序）
  const sylOut = [];
  let charCount = 0;
  for (const [syl, chars] of syllables) {
    const ranked = chars
      .map((c, i) => [c, freq.get(c) || 0, i])
      .sort((a, b) => b[1] - a[1] || a[2] - b[2])
      .slice(0, 24)
      .map((x) => x[0]);
    if (!ranked.length) continue;
    charCount += ranked.length;
    sylOut.push([syl, ranked.join('')]);
  }
  sylOut.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  // 词语（tools/data/words.json 已按词频降序），同拼音最多 3 个
  const allWords = JSON.parse(fs.readFileSync(path.join(DATA, 'words.json'), 'utf8'));
  const wordMap = new Map();
  for (const [word, key] of allWords) {
    if (!key || !/^[a-z]{2,12}$/.test(key)) continue;
    const list = wordMap.get(key) || [];
    if (list.length >= 3 || list.includes(word)) continue;
    list.push(word);
    wordMap.set(key, list);
  }
  const wordOut = [...wordMap.entries()].map(([k, v]) => [k, v.join('|')]);

  // 高频字序号：用于跨音节候选排序（例如输入单个 n 时“你”应排在“那”前）
  const rankOut = freqRaw.data.slice(0, 1600).map((row) => row.Character).join('');

  const payload = { v: 4, s: sylOut, w: wordOut, r: rankOut };
  const json = JSON.stringify(payload);
  const header = [
    '// 自动生成，请勿手改。生成器：tools/gen_pinyin_dict.mjs',
    '// 数据来源：pinyin-pro 词典（MIT）+ SUBTLEX-CH 字频（MIT）+ segmentit 词频（MIT）',
    `export default ${JSON.stringify(json)};`,
    '',
  ].join('\n');

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, header, 'utf8');

  console.log(`音节 ${sylOut.length} 个，汉字 ${charCount} 个`);
  console.log(`词语 ${wordOut.length} 条`);
  console.log(`输出 ${OUT}，${(header.length / 1024).toFixed(1)} KB`);
}

main();
