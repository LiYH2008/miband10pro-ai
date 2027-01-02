const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const html = fs.readFileSync(process.argv[2], 'utf8')
const calls = []
async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.exposeFunction('record', (...data) => calls.push(data))
    await page.route('https://test.invalid/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><body style="height:100vh;margin:0"></body>',
      }),
    )
    await page.goto('https://test.invalid/')
    await page.setContent(
      '<!DOCTYPE html><style>html,body{margin:0;height:100%}iframe{width:100%;height:100%;border:0;display:block}</style><iframe sandbox="allow-scripts"></iframe>',
    )
    await page.evaluate((html) => {
      const frame = document.querySelector('iframe')
      const session = 'test'
      let state = {
        connected: true,
        deviceId: 1,
        device: '小米手环 11',
        installed: true,
        version: '1.1.15',
        sync: { id: 0, message: '', tone: '', busy: false },
      }
      let profiles = []
      window.addEventListener('message', (e) => {
        if (e.data.type !== 'ready') return
        const { port1, port2 } = new MessageChannel()
        const post = (data) => port1.postMessage({ astroboxWeb: 5, session, ...data })
        window.update = (patch) => {
          Object.assign(state, patch)
          post({ type: 'event', topic: 'status', payload: JSON.stringify(state) })
        }
        port1.onmessage = ({ data: m }) => {
          if (m.type === 'connected') return post({ type: 'ready' })
          const p = JSON.parse(m.payload)
          window.record(m.method, p)
          let result = state
          if (m.method === 'save') profiles = [p]
          if (m.method === 'profiles') result = profiles
          if (m.method === 'remove') result = profiles = []
          if (m.method === 'clipboard') result = 'mock-secret'
          if (m.method === 'result')
            result = {
              apiKey: 'mock-read',
              model: 'read-model',
              baseUrl: 'https://test.invalid',
              systemPrompt: '简短',
              endpoint: 'openai',
            }
          if (['push', 'pull'].includes(m.method)) {
            state.sync = { id: state.sync.id + 1, busy: true, tone: 'busy', message: '正在同步' }
            setTimeout(
              () =>
                window.update({
                  sync: {
                    ...state.sync,
                    busy: false,
                    hasResult: m.method === 'pull',
                    tone: 'success',
                    message: '同步成功',
                  },
                }),
              200,
            )
          }
          post({ type: 'response', ok: true, id: m.id, payload: JSON.stringify(result) })
        }
        frame.contentWindow.postMessage({ type: 'connect', astroboxWeb: 5, session }, '*', [port2])
      })
      frame.srcdoc = html.replace(
        '<head>',
        '<head><script>window.__ASTROBOX_WEB_SESSION__="test"</script>',
      )
    }, html)
    const frame = page.frameLocator('iframe'),
      el = (s) => frame.locator(s)
    page.setDefaultTimeout(4000)
    await el('#name').getByText('小米手环 11').waitFor()
    for (const [width, height, colorScheme] of [
      [390, 844, 'light'],
      [320, 620, 'dark'],
      [720, 810, 'dark'],
    ]) {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme })
      await page.waitForTimeout(120)
      assert.ok(await el('body').evaluate((b) => b.scrollWidth <= innerWidth))
      await page.screenshot({ path: 'target/preview-' + width + '.png' })
    }
    await el('#model').fill('')
    await el('#model').pressSequentially('abc')
    await page.evaluate(() => window.update({ version: '1.1.16' }))
    await el('#model').pressSequentially('def')
    assert.equal(await el('#model').inputValue(), 'abcdef')
    assert.ok(await el('#model').evaluate((e) => document.activeElement === e))
    await el('#systemPrompt').fill('请用中文回复')
    await el('#responses').click()
    await el('[title="粘贴API Key"]').click()
    await el('#eye').click()
    assert.equal(await el('#apiKey').getAttribute('type'), 'text')
    await el('#save').click()
    await el('#profiles').click()
    await el('.choice button:first-child').click()
    assert.deepEqual(Object.keys(calls.find((x) => x[0] === 'save')[1]).sort(), [
      'baseUrl',
      'endpoint',
      'model',
    ])
    await el('#push').click()
    await el('#push:disabled').waitFor()
    await el('#push:enabled').waitFor()
    assert.equal(calls.filter((x) => x[0] === 'push').length, 1)
    assert.equal(calls.find((x) => x[0] === 'push')[1].apiKey, 'mock-secret')
    await el('#pull').click()
    await el('#confirm').click()
    await el('#pull:disabled').waitFor()
    await el('#pull:enabled').waitFor()
    assert.equal(await el('#model').inputValue(), 'read-model')
    assert.equal(await el('#apiKey').getAttribute('type'), 'password')
    await el('[title="清空API Key"]').click()
    await el('#push').click()
    await el('#close').click()
    assert.equal(calls.filter((x) => x[0] === 'push').length, 1)
    await page.evaluate(() =>
      window.update({ connected: false, deviceId: 2, device: '', sync: { id: 2, busy: false } }),
    )
    await el('#push:disabled').waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS V5 Web SDK iframe, responsive layout, input focus, profiles, clipboard, secret, push/pull, disconnect',
    )
  } finally {
    await browser.close()
  }
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
