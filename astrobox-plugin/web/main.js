import { connectAstroboxWeb } from '@astrobox/plugin-v5/web'

const $ = (id) => document.getElementById(id)
const paths = {
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  bookmark: 'M6 21V5a2 2 0 012-2h8a2 2 0 012 2v16l-6-4z',
  refresh: 'M20 10a8 8 0 10-1 7M20 4v6h-6',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  up: 'M12 15V3M7 8l5-5 5 5M4 16v4h16v-4',
  clear: 'M6 6l12 12M18 6 6 18',
  paste: 'M9 5H6a2 2 0 00-2 2v13h16V7a2 2 0 00-2-2h-3M9 3h6v4H9zM8 12h8m-8 4h5',
  eye: 'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 11-6 0 3 3 0 016 0',
  hide: 'M3 3l18 18M2 12q2-4 5-5m3-2q7-1 12 7l-3 4m-3 2Q7 21 2 12',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
}
function icon(button, name, title) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(key, value)
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[name])
  svg.append(path)
  button.querySelector('svg')?.remove()
  button.prepend(svg)
  if (title) {
    button.title = title
    button.setAttribute('aria-label', title)
  }
}
document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon))

let web,
  endpoint = 'openai',
  dirty = false,
  current,
  waiting = false,
  fetching = false,
  poll
const fields = [
  ['baseUrl', '服务地址', 'Base URL', 'https://api.openai.com'],
  ['apiKey', 'API Key', '', '输入密钥'],
  ['model', '模型名称', '', '例如 gpt-4o-mini'],
  ['systemPrompt', '系统提示词', '选填', '设定回答风格和偏好'],
]
function notice(text, tone = '') {
  $('notice').textContent = text
  $('notice').dataset.tone = tone
}
function error(e) {
  notice(e.message || '操作失败，请重试', 'error')
}
function button(parent, action) {
  const el = document.createElement('button')
  el.type = 'button'
  el.onclick = action
  parent.append(el)
  return el
}
for (const [id, label, hint, placeholder] of fields) {
  const row = document.createElement('div')
  const multi = id === 'systemPrompt'
  row.innerHTML =
    '<label for="' +
    id +
    '">' +
    label +
    '<small>' +
    hint +
    '</small></label><div class="control"><div class="tools"></div></div>'
  const box = row.querySelector('.control'),
    tools = row.querySelector('.tools')
  const input = document.createElement(multi ? 'textarea' : 'input')
  if (multi) box.classList.add('multiline')
  else input.type = id === 'apiKey' ? 'password' : 'text'
  input.id = id
  input.spellcheck = false
  input.autocapitalize = 'off'
  input.autocomplete = 'off'
  input.placeholder = placeholder
  box.prepend(input)
  $('fields').append(row)
  const edit = () => {
    dirty = true
    notice('修改尚未推送到手环')
  }
  input.oninput = edit
  if (id === 'apiKey') {
    const eye = button(tools, () => {
      const show = input.type === 'password'
      input.type = show ? 'text' : 'password'
      icon(eye, show ? 'hide' : 'eye', show ? '隐藏密钥' : '显示密钥')
    })
    eye.id = 'eye'
    icon(eye, 'eye', '显示密钥')
  }
  icon(
    button(tools, async () => {
      try {
        const before = input.value
        const text = (await web.request('clipboard')).trim()
        if (!text) throw Error('剪贴板中没有文字')
        if (input.value !== before || input.matches(':disabled')) return
        input.value = text
        edit()
      } catch (e) {
        error(e)
      }
    }),
    'paste',
    '粘贴' + label,
  )
  icon(
    button(tools, () => {
      input.value = ''
      input.focus()
      edit()
    }),
    'clear',
    '清空' + label,
  )
}
function mode(value) {
  endpoint = value === 'responses' ? 'responses' : 'openai'
  for (const id of ['openai', 'responses']) $(id).setAttribute('aria-pressed', String(id === endpoint))
}
for (const id of ['openai', 'responses'])
  $(id).onclick = () => {
    mode(id)
    dirty = true
    notice('修改尚未推送到手环')
  }
function config() {
  return { endpoint, baseUrl: $('baseUrl').value.trim(), model: $('model').value.trim() }
}
function fill(c, fromBand) {
  const changed = $('baseUrl').value.trim() !== c.baseUrl
  mode(c.endpoint)
  $('baseUrl').value = c.baseUrl
  $('model').value = c.model
  if (fromBand || changed) $('apiKey').value = fromBand ? c.apiKey : ''
  if (fromBand) $('systemPrompt').value = c.systemPrompt
  if ($('apiKey').type === 'text') $('eye').click()
  dirty = !fromBand
  if (!fromBand) notice(changed ? '已切换服务地址，请重新填写密钥' : '已应用方案，请确认后推送')
}
function controls() {
  const busy = waiting || fetching || current?.sync.busy
  const off = busy || !current?.connected || current.installed === false
  document.querySelector('fieldset').disabled = busy || !current
  $('push').disabled = $('pull').disabled = off
  $('profiles').disabled = busy || !current
  $('refresh').disabled = busy
}
async function render(s) {
  const prev = current
  current = s
  $('device').classList.toggle('connected', s.connected)
  $('online').textContent = s.connected ? '已连接' : '未连接'
  $('name').textContent = s.connected ? s.device : '未连接手环'
  $('app').textContent = !s.connected
    ? '请先在 AstroBox 中连接设备'
    : s.installed === false
      ? '尚未安装腕上AI'
      : s.version
        ? '腕上AI v' + s.version
        : s.installed
          ? '腕上AI 已安装'
          : '应用状态未知'
  if (prev && prev.deviceId !== s.deviceId) {
    $('sheet').close()
    if (prev.connected) $('apiKey').value = ''
  }
  const sync = s.sync
  clearTimeout(poll)
  if (sync.busy) poll = setTimeout(() => requestStatus('status'), 2500)
  if (sync.hasResult && !fetching) {
    fetching = true
    controls()
    try {
      const cfg = await web.request('result', sync.id)
      if (s.deviceId === current.deviceId && current.sync.id === sync.id) {
        fill(cfg, true)
        notice(sync.message, sync.tone)
      }
    } catch (e) {
      error(e)
    } finally {
      fetching = false
    }
  } else if (
    !prev ||
    prev.sync.id !== sync.id ||
    prev.sync.message !== sync.message ||
    prev.deviceId !== s.deviceId
  ) {
    if (sync.tone === 'success' && !fetching) dirty = false
    notice(sync.message || '伴侣只同步配置，联网请按需启用 FetchBridge', sync.tone)
  }
  controls()
}
async function requestStatus(method) {
  try {
    await render(await web.request(method))
  } catch (e) {
    error(e)
    if (current?.sync.busy) poll = setTimeout(() => requestStatus('status'), 4000)
  }
}
$('refresh').onclick = async () => {
  $('refresh').disabled = true
  await requestStatus('refresh')
  controls()
}
function dialog(title, text, action) {
  $('title').textContent = title
  $('note').textContent = text
  $('list').replaceChildren()
  $('confirm').hidden = !action
  $('confirm').onclick = () => {
    $('sheet').close()
    action?.()
  }
  if (!$('sheet').open) $('sheet').showModal()
}
$('close').onclick = () => $('sheet').close()
function showProfiles(list) {
  dialog('配置方案', '仅在本机保留最近 8 个方案。方案不含密钥和提示词，切换服务地址时会清空密钥。')
  if (!list.length) $('note').textContent = '暂无方案。填写服务地址和模型名称后，点击「保存方案」。'
  for (const item of list) {
    const row = document.createElement('div')
    row.className = 'choice'
    const use = button(row, () => {
      $('sheet').close()
      fill(item, false)
    })
    use.textContent = item.model
    const meta = document.createElement('small')
    meta.textContent = (item.endpoint === 'responses' ? 'Responses' : 'Chat') + ' · ' + item.baseUrl
    use.append(meta)
    icon(
      button(row, async () => {
        try {
          showProfiles(await web.request('remove', item))
        } catch (e) {
          $('note').textContent = e.message
        }
      }),
      'trash',
      '删除方案 ' + item.model,
    )
    $('list').append(row)
  }
}
$('profiles').onclick = async () => {
  try {
    showProfiles(await web.request('profiles'))
  } catch (e) {
    error(e)
  }
}
$('save').onclick = async () => {
  try {
    await web.request('save', config())
    notice('已保存地址、模型和接口类型，不含密钥和提示词', 'success')
  } catch (e) {
    error(e)
  }
}
async function start(op) {
  if (waiting || current?.sync.busy || !current?.connected) return
  waiting = true
  controls()
  try {
    const data = { deviceId: current.deviceId }
    if (op === 'push')
      Object.assign(data, config(), {
        apiKey: $('apiKey').value.trim(),
        systemPrompt: $('systemPrompt').value,
      })
    await render(await web.request(op, data))
  } catch (e) {
    error(e)
  } finally {
    waiting = false
    controls()
  }
}
$('pull').onclick = () => {
  if (dirty || $('apiKey').value)
    dialog('读取手环配置', '手环上的配置将替换当前表单，未推送的修改会丢失。', () => start('pull'))
  else start('pull')
}
$('push').onclick = () => {
  if ($('push').disabled) return
  const { baseUrl, model } = config()
  try {
    const url = new URL(baseUrl)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error()
  } catch {
    notice('请输入完整的 HTTP 或 HTTPS 服务地址', 'error')
    $('baseUrl').focus()
    return
  }
  if (!model) {
    notice('请填写模型名称', 'error')
    $('model').focus()
    return
  }
  if (!$('apiKey').value.trim())
    dialog('未填写 API Key', '继续推送会清空手环上原有的 API Key。确定继续吗？', () => start('push'))
  else start('push')
}
fill(
  {
    endpoint: 'openai',
    baseUrl: 'https://api.openai.com',
    model: 'gpt-4o-mini',
    systemPrompt: '',
    apiKey: '',
  },
  true,
)
controls()
try {
  web = connectAstroboxWeb({ timeoutMs: 15000 })
  web.on('status', render)
  requestStatus('refresh')
} catch {
  notice('请在支持 API Level 5 的 AstroBox 中打开', 'error')
}
