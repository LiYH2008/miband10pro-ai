import assert from 'node:assert/strict'
import fs from 'node:fs'
import { posix as path } from 'node:path'

const read = path => fs.readFileSync(new URL('../band-app/src/' + path, import.meta.url), 'utf8')
const script = path => read(path).replace(/^import .*$/gm, '').replace(/^export /gm, '')
const net = script('core/device.js') + '\n' + script('core/net.js')
for (const [model, product, expected] of [
  ['M2616B1', '', '手环 11'], ['M2617B1', '', '手环 11'],
  ['', 'miwear.watch.q66cn', '手环 11'], ['', 'q66nfc', '手环 11'],
  ['Xiaomi Smart Band 11 NFC', '', '手环 11'], ['小米手环 11', '', '手环 11'],
  ['Xiaomi Smart Band 11 Pro', '', '未知设备'], ['', 'miwear.watch.p67cn', '10 Pro'],
  ['', 'miwear.watch.n67cn', '9 Pro']
]) {
  const calls = []
  let receive
  const device = { getInfo: o => o.success({ model, product }) }
  const send = async o => {
    calls.push('bridge-' + o.options.method)
    receive({ tag: 'fetch', id: o.id, resp: { status: 200, body: 'ok' } })
  }
  const native = { fetch(o) {
    calls.push('native-' + o.method)
    o.success({ code: 200, data: 'ok' })
  } }
  const api = Function('device', 'send', 'subscribe', 'require', net + '\nreturn { getBandModel, request }')(
    device, send, fn => { receive = fn }, () => native)
  assert.equal(await api.getBandModel(), expected)
  const response = await api.request({ url: 'https://mock.invalid', method: 'POST', body: '{}' })
  assert.equal(response.body, 'ok')
  assert.deepEqual(calls, expected === '9 Pro' ? ['native-GET', 'native-POST'] : ['bridge-POST'])
}
console.log('PASS 9 model and simulated routing cases')

const llm = script('core/llm.js')
const settingsScript = read('pages/settings/index.ux').split('<script>')[1].split('</script>')[0]
  .replace(/^import .*$/gm, '').replace('export default', 'return')
for (const failure of ['unknown', 'fail', 'throw', 'timeout']) {
  let reads = 0, receive, late
  const calls = []
  const body = JSON.stringify({ choices: [{ message: { content: '正常' } }] })
  const device = { getInfo(o) {
    if (++reads > 1) return o.success({ product: 'n67cn' })
    if (failure === 'throw') throw Error('device unavailable')
    if (failure === 'fail') return o.fail()
    if (failure === 'unknown') return o.success({ model: 'new device' })
    late = o.success
  } }
  const send = async o => {
    calls.push('bridge-' + o.options.method)
    receive({ tag: 'fetch', id: o.id, resp: { status: 200, body } })
  }
  const native = { fetch(o) {
    calls.push('native-' + o.method)
    o.success({ code: 200, data: body })
  } }
  const api = Function('device', 'send', 'subscribe', 'require', net + '\n' + llm +
    '\nreturn { getBandModel, getLastExchange, testConnection, chat }')(
    device, send, fn => { receive = fn }, () => native)
  const page = Function(...Object.keys(api), settingsScript)(...Object.values(api))
  Object.assign(page, page.data, { testRunId: 0, settings: {
    baseUrl: 'https://mock.invalid', apiKey: 'mock', model: 'mock'
  } })
  await Promise.all([page.runTest(), page.runTest(), api.getBandModel()])
  assert.equal(reads, 1)
  assert.equal(page.testProgress.model, '未知设备')
  assert.equal(page.testProgress.bridge, 'FetchBridge')
  assert.equal(page.testProgress.api, '连接成功')
  assert.deepEqual(calls, ['bridge-POST'])
  const chat = () => api.chat(page.settings, [{ role: 'user', content: '你好' }])
  if (failure === 'throw') {
    assert.equal(await chat(), '正常')
  } else {
    await page.runTest()
    assert.equal(page.testProgress.model, '9 Pro')
    assert.equal(page.testProgress.bridge, '原生直连')
  }
  if (late) late({ model: 'M2616B1' })
  assert.equal(await api.getBandModel(), '9 Pro')
  assert.equal(await chat(), '正常')
  assert.equal(reads, 2)
  assert.deepEqual(calls, ['bridge-POST', 'native-GET', 'native-POST', 'native-POST'])
}
console.log('PASS retry on next diagnostic or chat, shared lookup, late callbacks and no duplicate POST')

// Check design coordinates, not rendering. The capsule ends are semicircles.
const width = JSON.parse(read('manifest.json')).config.designWidth
for (const [w, h] of [[336, 480], [212, 520]]) {
  const height = h * width / w
  function sizes(file) {
    const name = file.startsWith('keyboard/') ? 'keyboard' : file.split('/')[1]
    const imports = [...read(file).matchAll(/@import "([^"]+)";/g)].map(m => path.join(path.dirname(file), m[1]))
    assert.deepEqual(imports, ['shared', 'wide', 'narrow'].map(dir => 'ui/' + dir + '/' + name + '.css'))
    const [shared, wide, narrow] = imports.map(read)
    assert(narrow.startsWith('@media (max-aspect-ratio: 1 / 2)'))
    const base = shared + wide
    const map = {}
    for (const [, name, rules] of (base + (w / h <= .5 ? narrow : '')).matchAll(/[.#]([\w-]+)\s*\{([^{}]+)\}/g)) {
      const target = map[name] ||= {}
      for (const [, key, n] of rules.matchAll(/([\w-]+):\s*(-?\d+)px/g)) target[key] = Number(n)
    }
    return map
  }
  function checkRoundButton(x, y, radius) {
    if (w !== 212) return
    const dy = Math.max(0, width / 2 - y, y - height + width / 2)
    assert(Math.hypot(width / 2 - x, dy) + radius <= width / 2)
  }
  for (const page of ['chat', 'about', 'settings', 'textinput']) {
    const css = sizes('pages/' + page + '/index.ux')
    const back = css['btn-tl']
    assert(back.top + back.height <= (css.header || css['top-spacer']).height)
    checkRoundButton(back.left + back.width / 2, back.top + back.height / 2, back.width / 2)
    if (page === 'chat') {
      const dock = css['input-dock']
      const r = css['send-btn'].width / 2
      checkRoundButton(dock.left + dock.width - r, height - dock.bottom - r, r)
      assert(dock.bottom + dock.height <= css['retry-pill'].bottom)
      assert(css['retry-pill'].bottom + css['retry-pill'].height <= css['bottom-spacer-tall'].height)
    }
    if (page === 'textinput') {
      const ime = sizes('keyboard/InputMethod.ux')
      const top = height - ime.ime.bottom - ime.ime.height
      assert(css.header.height + css.box.height + css.tools.height + 20 <= top)
      assert(ime['t9-grid'].height >= 3 * ime.calbtnt9.height)
      assert(ime.keyboard67.height >= 3 * ime['letter-row'].height + 2 * ime['next-row']['margin-top'])
      assert(ime.list67.height + ime.pager.height + ime.pager['margin-top'] <= ime['expanded-panel'].height)
    }
  }
  console.log('PASS layout bounds', w, h)
}
