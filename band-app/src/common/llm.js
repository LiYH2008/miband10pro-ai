/**
 * OpenAI 兼容接口调用（chat/completions 与 Responses 两种端点）。
 *
 * Base URL 规则：用户只填站点地址（如 https://api.openai.com），
 * 程序自动补 /v1；若已包含 /v1、/v1beta 等版本段则原样使用。
 * 也允许误粘贴完整端点地址（/v1/chat/completions），会自动剥掉。
 */
import { request } from './net.js';

const CONTEXT_MESSAGE_LIMIT = 10;
const OUTPUT_TOKEN_LIMIT = 1000;

export function normalizeBaseUrl(input) {
  let u = String(input || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  u = u.replace(/\/+$/, '');
  // 误填完整端点时，先剥掉端点路径
  u = u.replace(/\/(chat\/completions|completions|responses)$/i, '');
  // 已经有版本段（/v1、/v1beta、/api/v3 等）就保留
  if (!/\/v\d+[a-z]*$/i.test(u) && !/\/v\d+\//i.test(u)) {
    u += '/v1';
  }
  return u;
}

export function endpointPath(endpoint) {
  return endpoint === 'responses' ? '/responses' : '/chat/completions';
}

export function buildRequest(settings, messages) {
  const base = normalizeBaseUrl(settings.baseUrl);
  if (!base) throw new Error('请先在设置里填写 Base URL');
  const key = String(settings.apiKey || '').trim();
  if (!key) throw new Error('请先在设置里填写 API Key');
  const model = String(settings.model || '').trim();
  if (!model) throw new Error('请先在设置里填写模型名称');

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
  } catch (e) {}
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

/**
 * 发送一次对话请求，返回助手回复文本。
 * @param {object} settings
 * @param {Array<{role:string, content:string}>} messages 含本轮用户消息
 */
export async function chat(settings, messages) {
  const req = buildRequest(settings, messages);
  const res = await request({
    url: req.url,
    method: 'POST',
    headers: req.headers,
    body: req.body,
  });

  if (res.status >= 400) throw new Error(messageFromError(res.status, res.body));

  let json;
  try {
    json = JSON.parse(res.body);
  } catch (e) {
    throw new Error(`返回内容不是 JSON：${String(res.body || '').slice(0, 120)}`);
  }
  if (json.error) throw new Error(messageFromError(res.status, res.body));

  const text =
    settings.endpoint === 'responses' ? textFromResponsesJson(json) : textFromChatJson(json);
  if (!text || !text.trim()) {
    throw new Error('接口没有返回文本内容，请检查模型名称或端点类型');
  }
  return text.trim();
}

export async function testConnection(settings) {
  const reply = await chat(settings, [{ role: 'user', content: '只回复两个字：正常' }]);
  return reply.slice(0, 60);
}
