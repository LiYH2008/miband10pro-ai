import fs from 'node:fs';
const text = fs.readFileSync('band-app/src/common/pinyin_dict.js', 'utf8');
const lit = text.match(/export default (".*");/s)[1];
const d = JSON.parse(JSON.parse(lit));
const s = new Map(d.s.map(([k, v]) => [k, v]));
for (const k of ['wo', 'ni', 'shi', 'ma', 'de', 'xing', 'lv', 'hang']) {
  console.log(k, '=>', (s.get(k) || '').slice(0, 20));
}
for (const w of ['nihao', 'zaijian', 'xiexie', 'woaini']) console.log('word', w, '=>', d.w.find(([k]) => k === w));
console.log('syllables:', d.s.length, 'words:', d.w.length);
