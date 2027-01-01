import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = file => fs.readFileSync(new URL('../band-app/src/' + file, import.meta.url), 'utf8')
const mock = (file, deps, exports) => {
  const source = read(file).replace(/^import .*$/gm, '').replace(/^export /gm, '')
  return Function(...Object.keys(deps), source + '\nreturn { ' + exports + ' }')(...Object.values(deps))
}
const saved = new Map([
  ['liyh_ai_settings_v1', JSON.stringify({ model: 'old', apiKey: 'mock' })],
  ['liyh_ai_keyboard_v1', 'T9'],
  ['liyh_ai_active_v1', '2'],
  ['liyh_ai_chat_v1', JSON.stringify([{ role: 'user', content: '一' }, { role: 'assistant', content: '二' }])],
])
const storage = {
  get: o => o.success(saved.get(o.key)),
  set: o => { saved.set(o.key, o.value); o.success() },
}
const store = mock('core/storage.js', { storage }, 'storageGet, storageSet')
const settings = mock('core/settings.js', store, 'loadSettings, saveSettings')
const sessions = mock('core/sessions.js', store, 'CHAT_HISTORY_LIMIT, activeChat, selectChat, readSession, saveChat')
const keyboard = mock('keyboard/preferences.js', store, 'loadKeyboard')
const editor = mock('keyboard/editor.js', { ...store, get: store.storageGet },
  'beginEdit, readEdit, finishEdit, cancelEdit, consumeEdit')
assert.equal((await settings.loadSettings()).model, 'old')
assert.equal(await sessions.activeChat(), 2)
assert.equal((await sessions.readSession(1)).history[1].content, '二')
await editor.beginEdit('一', 'chat', '输入消息')
assert.equal((await editor.readEdit()).text, '一')
await editor.finishEdit('二')
assert.deepEqual(await editor.consumeEdit(), { saved: true, text: '二', field: 'chat', label: '输入消息' })
assert.equal((await editor.consumeEdit()).saved, false)
await editor.beginEdit('三', 'chat', '输入消息')
await editor.cancelEdit()
assert.equal((await editor.consumeEdit()).saved, false)

let receive
const replies = []
const sync = mock('core/sync.js', {
  ...settings, subscribe: fn => { receive = fn }, send: async msg => { replies.push(msg) },
  setInterval: () => 0, APP_VERSION: 'test', APP_VERSION_CODE: 0,
}, 'initPluginLink')
sync.initPluginLink()
await receive({ type: 'ai_config_push', config: { model: 'new', apiKey: 'mock' } })
assert.equal(replies.at(-1).type, 'ai_config_ack')
assert.equal(replies.at(-1).ok, true)
assert.equal((await settings.loadSettings()).model, 'new')
assert.equal(await keyboard.loadKeyboard(), 'T9')

const rows = Array.from({ length: 36 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i) }))
await sessions.saveChat(2, rows, '未发送')
assert.equal(JSON.parse(saved.get('liyh_ai_chat_v1_2')).length, 31)
assert.deepEqual(await sessions.readSession(2), { history: rows.slice(-30), failed: '未发送' })
await sessions.selectChat(3)
assert.equal(saved.get('liyh_ai_active_v1'), '3')
assert.deepEqual(await sessions.readSession(3), { history: [], failed: '' })

const requests = []
const deps = { ...sessions, ...mock('core/llm.js', {}, 'CONTEXT_MESSAGE_LIMIT'),
  chat: async (_, messages) => { requests.push(messages); return '回复' } }
const script = read('pages/chat/index.ux').split('<script>')[1].split('</script>')[0]
  .replace(/^import .*$/gm, '').replace('export default', 'return')
const page = Function(...Object.keys(deps), script)(...Object.values(deps))
Object.assign(page, page.data, { sessions: {}, settings: await settings.loadSettings(), reveal() {} })
await page.showChat(2)
assert.equal(page.messages.length, 20)
assert.equal(page.lastFailed, '未发送')
page.inputText = '新问题'
await page.onSend()
assert.deepEqual(requests, [rows.slice(-9).concat({ role: 'user', content: '新问题' })])
await page.showChat(3)
assert.equal(page.sessions[2].history, null)
assert.equal(page.messages.length, 0)
await page.showChat(2)
assert.equal(page.lastFailed, '')
assert.equal(page.messages.length, 20)
assert.equal(page.messages.at(-1).content, '回复')
assert.equal((await sessions.readSession(1)).history.length, 2)
console.log('PASS existing keys, editor, companion sync, keyboard preference, sessions and 30/20/10 limits')
