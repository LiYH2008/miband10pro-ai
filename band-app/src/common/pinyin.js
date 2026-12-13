/**
 * 拼音输入引擎（离线，无网络依赖）。
 *
 * - 全拼：输入 nihao，候选「你好」；输入 wo，首选「我」
 * - 逐字：无词组时按首个音节给字，选字后保留剩余字母继续输入
 * - 词库：415 个音节、8500 余汉字、2500 常用词，均按真实语料词频排序
 */
import DICT_RAW from './pinyin_dict.js';

let dict = null;

function ensureDict() {
  if (dict) return dict;
  const raw = JSON.parse(DICT_RAW);
  const charMap = new Map();
  let maxLen = 0;
  for (const [syl, chars] of raw.s) {
    charMap.set(syl, chars);
    if (syl.length > maxLen) maxLen = syl.length;
  }
  const rank = new Map();
  const rankStr = raw.r || '';
  for (let i = 0; i < rankStr.length; i++) rank.set(rankStr[i], i);
  dict = { charMap, wordEntries: raw.w, wordMap: null, maxLen, rank };
  return dict;
}

function exactWords(d, buffer) {
  if (!d.wordMap) {
    d.wordMap = new Map(d.wordEntries);
    d.wordEntries = null;
  }
  return d.wordMap.get(buffer);
}

/** 把拼音串切成音节，返回 [{ syl, complete }] */
function splitSyllables(buffer) {
  const d = ensureDict();
  const parts = [];
  let pos = 0;
  while (pos < buffer.length) {
    let matched = '';
    const max = Math.min(d.maxLen, buffer.length - pos);
    for (let len = max; len >= 1; len--) {
      const s = buffer.substr(pos, len);
      if (d.charMap.has(s)) {
        matched = s;
        break;
      }
    }
    if (!matched) {
      parts.push({ syl: buffer.slice(pos), complete: false });
      break;
    }
    parts.push({ syl: matched, complete: true });
    pos += matched.length;
  }
  return parts;
}

function pushChars(items, chars, consume, limit) {
  if (!chars) return;
  for (const ch of chars) {
    if (items.length >= limit) return;
    items.push({ text: ch, consume });
  }
}

function rankOf(ch) {
  const rank = ensureDict().rank.get(ch);
  return rank === undefined ? 9999 : rank;
}

/** 收集所有以 prefix 开头的音节的首批候选字，按全局字频排序 */
function prefixChars(prefix, limit) {
  const d = ensureDict();
  const seen = new Set();
  const list = [];
  for (const [syl, chars] of d.charMap) {
    if (syl.indexOf(prefix) !== 0) continue;
    for (const ch of chars.slice(0, 2)) {
      if (seen.has(ch)) continue;
      seen.add(ch);
      list.push(ch);
    }
    if (list.length > limit * 3) break;
  }
  list.sort((a, b) => rankOf(a) - rankOf(b));
  return list.slice(0, limit);
}

/**
 * 计算候选。
 * @param {string} buffer 已输入的拼音字母（小写）
 * @param {number} limit 最多返回多少个候选
 * @returns {Array<{text:string, consume:number}>} consume 表示选中后应从 buffer 头部消耗多少字符
 */
export function candidates(buffer, limit = 6) {
  const buf = String(buffer || '').toLowerCase();
  if (!buf) return [];
  const d = ensureDict();

  const parts = splitSyllables(buf);
  const allComplete = parts.every((p) => p.complete);
  const items = [];

  if (allComplete) {
    if (parts.length === 1) {
      if (buf === 'a' || buf === 'o' || buf === 'e') {
        pushChars(items, d.charMap.get(buf), buf.length, limit);
        return items;
      }
      if (buf === 'n' || buf === 'm') {
        // n/m 本身是生僻音节（唔/呣），单字母时按前缀给常用字
        pushChars(items, prefixChars(buf, limit), buf.length, limit);
        return items;
      }
      pushChars(items, d.charMap.get(parts[0].syl), buf.length, limit);
      return items;
    }

    // 多音节：优先整词
    const words = exactWords(d, buf);
    if (words) {
      for (const w of words.split('|')) {
        if (items.length >= limit) break;
        items.push({ text: w, consume: buf.length });
      }
    }
    // 词不够时补首音节的字，选完保留剩余拼音
    if (items.length < limit) {
      pushChars(items, d.charMap.get(parts[0].syl), parts[0].syl.length, limit);
    }
    return items;
  }

  // 末尾还有未完成的音节：先给整词前缀匹配，再给音节前缀的字
  const last = parts[parts.length - 1];
  if (buf.length >= 2) {
    for (const [key, words] of d.wordMap || d.wordEntries) {
      if (items.length >= limit) break;
      if (key.length > buf.length && key.indexOf(buf) === 0) {
        const separator = words.indexOf('|');
        items.push({ text: separator < 0 ? words : words.slice(0, separator), consume: buf.length });
      }
    }
  }

  if (items.length < limit && last && !last.complete) {
    pushChars(items, prefixChars(last.syl, limit - items.length), buf.length, limit);
  }

  return items;
}

/** 是否含有待上屏的拼音 */
export function hasComposing(buffer) {
  return !!buffer;
}
