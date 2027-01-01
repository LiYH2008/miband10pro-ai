import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../band-app/src/', import.meta.url))
const read = path => fs.readFileSync(root + path, 'utf8')
const component = 'keyboard/'
const assets = component + 'assets/'
const script = path => read(path).split('<script>')[1].split('</script>')[0]
  .replace(/^import .*$/gm, '').replace('export default', 'return')
const requests = []
const file = { readText: options => requests.push(options) }
function flush(fail = false) {
  let count = 0
  while (requests.length) {
    assert.equal(requests.length, 1)
    assert(++count <= 26)
    const r = requests.shift()
    if (fail) r.fail()
    else r.success({ text: read(r.uri.slice(1)) })
  }
}
const base = JSON.parse(read(assets + 'cn.js').slice('export default '.length).trim().slice(0, -1))
const util = read(assets + 'dicUtil.js').replace(/export \{.*\}/, '')
const loader = read(assets + 'dictionaryLoader.js').replace(/^import .*$/gm, '').replace('export function', 'function')
const keyboard = Function('file', 'base', util + '\n' + loader + '\n' + script(component + 'InputMethod.ux'))(file, base)
const saved = new Map()
const storage = {
  get: o => o.success(saved.get(o.key)),
  set: o => setImmediate(() => { saved.set(o.key, o.value); o.success() }),
}
const openConfig = () => Function('storage', ['core/storage.js', 'core/settings.js', 'keyboard/preferences.js'].map(read).join('\n')
  .replace(/^import .*$/gm, '').replace(/^export /gm, '') +
  '\nreturn {loadKeyboard, saveKeyboard, saveSettings}') (storage)
const config = openConfig()
const preferences = Function('loadKeyboard', 'saveKeyboard', script('pages/settings/index.ux'))(
  config.loadKeyboard, config.saveKeyboard)
assert.equal(await config.loadKeyboard(), 'QWERTY')
await preferences.setKeyboard('T9')
await config.saveSettings({ apiKey: 'mock' })
assert.equal(await openConfig().loadKeyboard(), 'T9')
const editor = Function('loadKeyboard', 'getClockText', 'readEdit', script('pages/textinput/index.ux'))(
  config.loadKeyboard, () => '10:00', async () => ({ field: 'apiKey', text: '' }))
const page = { ...editor, ...editor.data }
await page.onInit()
assert.equal(page.initialLang, 'en')
assert.equal(page.keyboard, 'T9')
function mount(initiallang, keyboardtype = 'QWERTY') {
  const k = {
    ...keyboard, ...keyboard.data, initiallang, keyboardtype,
    $watch() {},
    $emit(event, detail) {
      if (event === 'complete') page.onComplete({ detail })
      else if (event === 'delete') page.onDelete()
      else assert.fail(event)
    },
  }
  k.onInit()
  return k
}
const k = mount('cn')
const type = str => { for (const ch of str) k.onSelect(ch.toUpperCase()) }
type('nihao')
flush()
assert(k.resultRow0.includes('你好'))
k.onRsSelect('你好')
assert.equal(page.draft, '你好')
type('shi')
flush()
k.onBtnClick('down')
k.nextPage()
k.prevPage()
assert.equal(k.pageIndex, 0)
const seen = []
do {
  assert(k.resultList2.length <= 12)
  seen.push(...k.resultList2)
  k.nextPage()
} while (k.pageIndex !== 0)
for (const ch of '诗石湿狮拾') assert(seen.includes(ch))
assert.equal(new Set(seen).size, seen.length)
k.onRsSelect('诗')
assert.equal(page.draft, '你好诗')
k.onBtnClick('D')
assert.equal(page.draft, '你好')
type('zhong')
k.onBtnClick('D')
assert.equal(k.cval, 'zhon')
k.resetComposition()
flush()
assert.equal(k.resultRow0.length, 0)
page.clearAll()
k.onBtnClick('lang')
type('sk')
k.onBtnClick('switchNum')
for (const ch of '-_:/@.123') {
  assert(k.keys.sign.flat().includes(ch))
  k.onSelect(ch)
}
k.onBtnClick('switchCn')
k.onBtnClick('switchUpper')
type('a')
page.moveLeft()
k.onBtnClick('switchLow')
type('b')
assert.equal(page.draft, 'sk-_:/@.123bA')
k.onBtnClick('lang')
const table = JSON.parse(base).chars
let missing = 0
for (const [syl, chars] of Object.entries(table)) {
  type(syl)
  flush()
  k.onBtnClick('down')
  const expanded = []
  do {
    assert(k.resultList2.length <= 12)
    expanded.push(...k.resultList2)
    k.nextPage()
  } while (k.pageIndex)
  for (const ch of chars) if (!expanded.includes(ch)) missing++
  assert.equal(new Set(expanded).size, expanded.length)
  assert(k.resultRow0.length <= 5)
  k.resetComposition()
}
assert.equal(missing, 0)
k.resetComposition()
type('shei')
flush()
assert(k.allCandidates.includes('谁'))
k.resetComposition()
type('shi')
flush(true)
assert(k.allCandidates.includes('诗'))
type('nihao')
k.onDestroy()
flush()
console.log('PASS', Object.keys(table).length, 'syllables, shi:', seen.length, 'candidates, editing, input modes, delayed and failed reads')

page.clearAll()
const nine = mount('cn', 'T9')
function nineType(word) {
  for (const letter of word) {
    const group = nine.keys.t9.flat().find(g => g.includes(letter))
    if (group === nine.waitingGroup) nine.confirmKey()
    for (let i = 0; i <= group.indexOf(letter); i++) nine.onGroup(group)
  }
}
for (const [syl, chars] of Object.entries(table)) {
  nineType(syl)
  assert.equal(nine.cval, syl)
  flush()
  for (const c of chars) assert(nine.allCandidates.includes(c))
  nine.resetComposition()
}
nineType('nihao')
flush()
assert(nine.resultRow0.includes('你好'))
nine.onRsSelect('你好')
assert.equal(page.draft, '你好')
nineType('shi')
flush()
nine.onBtnClick('down')
while (!nine.resultList2.includes('诗') && nine.pageIndex < 6) nine.nextPage()
assert(nine.resultList2.includes('诗'))
nine.onRsSelect('诗')
assert.equal(page.draft, '你好诗')
nine.onBtnClick('lang')
nineType('book')
assert.equal(page.draft, '你好诗book')
nine.onBtnClick('switchUpper')
nineType('abc')
nine.onBtnClick('switchNum')
nine.onSelect('1')
nine.onBtnClick('switchCn')
nine.onBtnClick('D')
assert.equal(page.draft, '你好诗bookABC')
nine.confirmKey()
assert.equal(page.draft, '你好诗bookABC ')
nine.onDestroy()
await Promise.all(['QWERTY', 'T9', 'QWERTY'].map(v => preferences.setKeyboard(v)))
assert.equal(await openConfig().loadKeyboard(), 'QWERTY')
console.log('PASS T9 415 syllables, paging, same-group letters, space, digits, deletion, layout persistence and sync isolation')
