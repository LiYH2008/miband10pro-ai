import { request } from './net.js';

export const CONTEXT_MESSAGE_LIMIT = 10;
const OUTPUT_TOKEN_LIMIT = 1000;

function normalizeBaseUrl(input) {
  let u = String(input || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  u = u.replace(/\/+$/, '');

  u = u.replace(/\/(chat\/completions|completions|responses)$/i, '');

  if (!/\/v\d+[a-z]*$/i.test(u) && !/\/v\d+\//i.test(u)) {
    u += '/v1';
  }
  return u;
}

function endpointPath(endpoint) {
  return endpoint === 'responses' ? '/responses' : '/chat/completions';
}

function missingConfig(settings) {
  const missing = [];
  if (!String(settings.baseUrl || '').trim()) missing.push('Base URL');
  if (!String(settings.apiKey || '').trim()) missing.push('API Key');
  if (!String(settings.model || '').trim()) missing.push('模型名称');
  return missing;
}

function buildRequest(settings, messages) {
  const missing = missingConfig(settings);
  if (missing.length) throw new Error(`请先在设置里填写 ${missing[0]}`);
  const base = normalizeBaseUrl(settings.baseUrl);
  const key = String(settings.apiKey || '').trim();
  const model = String(settings.model || '').trim();

  const url = base + endpointPath(settings.endpoint);
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${key}`,
  };

  const system = String(settings.systemPrompt || '').trim();
  const history = messages
    .filter((m) => m && m.content && (m.role === 'user' || m.role === 'assistant'))
    .slice(-CONTEXT_MESSAGE_LIMIT);

  let body;
  if (settings.endpoint === 'responses') {
    body = {
      model,
      instructions: system || undefined,
      input: history.map((m) => ({
        role: m.role,
        content: [{ type: m.role === 'assistant' ? 'output_text' : 'input_text', text: m.content }],
      })),
      max_output_tokens: OUTPUT_TOKEN_LIMIT,
      stream: false,
    };
  } else {
    const list = [];
    if (system) list.push({ role: 'system', content: system });
    for (const m of history) list.push({ role: m.role, content: m.content });
    body = {
      model,
      messages: list,
      max_tokens: OUTPUT_TOKEN_LIMIT,
      stream: false,
      temperature: 0.7,
    };
  }

  return { url, headers, body: JSON.stringify(body) };
}

function messageFromError(status, body) {
  try {
    const j = JSON.parse(body);
    const msg =
      (j.error && (j.error.message || j.error.type)) ||
      j.message ||
      (typeof j.error === 'string' ? j.error : '');
    if (msg) return `接口返回 ${status}：${msg}`;
  } catch {}
  return `接口返回 ${status}：${String(body || '').slice(0, 160)}`;
}

function textFromChatJson(j) {
  const choice = j.choices && j.choices[0];
  if (!choice) return '';
  const c = choice.message ? choice.message.content : choice.text;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    return c
      .map((part) => (typeof part === 'string' ? part : part && (part.text || part.content) ? part.text || part.content : ''))
      .join('');
  }
  return '';
}

function textFromResponsesJson(j) {
  if (typeof j.output_text === 'string' && j.output_text.trim()) return j.output_text;
  const out = j.output;
  if (Array.isArray(out)) {
    const texts = [];
    for (const item of out) {
      if (!item) continue;
      if (item.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if (c && (c.type === 'output_text' || c.type === 'text') && c.text) texts.push(c.text);
        }
      } else if (item.type === 'output_text' && item.text) {
        texts.push(item.text);
      }
    }
    if (texts.length) return texts.join('\n');
  }
  if (typeof j.output === 'string') return j.output;
  return '';
}

function readReply(res, endpoint) {
  if (res.status >= 400) throw new Error(messageFromError(res.status, res.body));

  let json;
  try {
    json = JSON.parse(res.body);
  } catch {
    throw new Error(`返回内容不是 JSON：${String(res.body || '').slice(0, 120)}`);
  }
  if (json.error) throw new Error(messageFromError(res.status, res.body));

  const text =
    endpoint === 'responses' ? textFromResponsesJson(json) : textFromChatJson(json);
  if (!text || !text.trim()) {
    throw new Error('接口没有返回文本内容，请检查模型名称或端点类型');
  }
  return text.trim();
}

export async function chat(settings, messages) {
  const req = buildRequest(settings, messages);
  const res = await request({ ...req, method: 'POST' });
  return readReply(res, settings.endpoint);
}

export async function testConnection(settings, report, bandModel) {
  const missing = missingConfig(settings);
  if (missing.length) {
    report({ config: '缺少配置', detail: `请填写：${missing.join('、')}` });
    return;
  }

  const req = buildRequest(settings, [{ role: 'user', content: '只回复两个字：正常' }]);
  report({ config: '通过', bridge: '等待回应…' });
  let response;
  try {
    response = await request({ ...req, method: 'POST', diagnostic: true }, bandModel);
  } catch (error) {
    if (error.code === 'native_timeout' || error.code === 'native_failed') {
      report({ bridge: error.code === 'native_timeout' ? '原生直连超时' : '原生直连异常', detail: '请求可能已送达，请确认后手动重试。' });
    } else if (error.code === 'send_failed') {
      report({ bridge: '网桥发送状态未确认', detail: '请求可能已送达，请检查 AstroBox 连接后手动重试。' });
    } else if (error.code === 'no_response') {
      report({
        bridge: '90 秒内未收到回应',
        detail: '请检查 AstroBox 连接和 FetchBridge 监听。首次使用时，可在 FetchBridge 里添加腕上AI。',
      });
    } else if (error.code === 'bridge_error') {
      report({ bridge: '已回应，转发失败', detail: '请检查电脑网络、Base URL 和接口回复大小。' });
    } else {
      report({ bridge: '互联发送失败', detail: '请重新连接手环和 AstroBox，再试一次。' });
    }
    return;
  }

  if (response.status === 401) {
    report({ bridge: response.route, api: '401 鉴权失败', detail: '请确认 API Key 有效，且与 Base URL 对应。' });
    return;
  }
  if (response.status >= 400) {
    report({
      bridge: response.route,
      api: `返回 HTTP ${response.status}`,
      detail: '请检查接口地址、端点类型、模型名称或服务商状态。',
    });
    return;
  }
  try {
    readReply(response, settings.endpoint);
    report({ bridge: response.route, api: '连接成功', detail: '接口已返回有效文本。' });
  } catch {
    report({ bridge: response.route, api: '回复无法读取', detail: '请检查端点类型和模型是否返回文本。' });
  }
}
