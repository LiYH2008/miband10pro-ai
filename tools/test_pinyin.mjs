import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(ROOT, '.local', 'work', 'test');
fs.mkdirSync(tmp, { recursive: true });
for (const f of ['pinyin.js', 'pinyin_dict.js']) {
  fs.copyFileSync(path.join(ROOT, 'tools', 'legacy-pinyin', f), path.join(tmp, f));
}
fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ type: 'module' }));

import { pathToFileURL } from 'node:url';
const { candidates } = await import(pathToFileURL(path.join(tmp, 'pinyin.js')).href);

const cases = [
  ['wo', ['我']],
  ['ni', ['你']],
  ['shi', ['是']],
  ['de', ['的']],
  ['nihao', ['你好']],
  ['xiexie', ['谢谢']],
  ['zaijian', ['再见']],
  ['bangwo', ['帮我']],
  ['jintian', ['今天']],
  ['n', ['你']],
  ['nih', ['你好']],
  ['xian', ['先', '现']],
  ['', []],
];

let pass = 0;
for (const [input, expectAny] of cases) {
  const out = candidates(input, 6).map((x) => x.text);
  const ok = expectAny.length ? expectAny.some((e) => out.includes(e)) : out.length === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} "${input}" => ${out.join(' ')}`);
  if (ok) pass++;
}
console.log(`${pass}/${cases.length} 通过`);

// 组合消费逻辑：多音节无整词时，选首字应保留剩余拼音
const buf = 'xianzai';
const list = candidates(buf, 6);
console.log('xianzai =>', list.map((x) => `${x.text}(${x.consume})`).join(' '));
console.log('选首字后剩余:', buf.slice(list[0].consume));
