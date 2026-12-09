import fs from 'node:fs';
const t = fs.readFileSync('tools/data/dict1.mjs', 'utf8');
const l = t.split('\n')[3];
console.log(JSON.stringify(l));
console.log('startsWith 4 spaces:', l.startsWith('    '));
console.log('literal match:', /^    ([^:]+):\s*(.*)$/.exec(l));
console.log('colon index:', l.indexOf(':'));
console.log('slice:', JSON.stringify(l.slice(0, 30)));
