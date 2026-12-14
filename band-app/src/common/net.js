import { subscribe, send } from './link.js';
import device from '@system.device';

const TIMEOUT_MS = 90000;

let seq = 0;
let lastExchange = '（暂无请求）';
const pending = new Map();
let modelCheck;
let verifiedUrl = '';

export function getBandModel() {
  if (!modelCheck) {
    modelCheck = new Promise((resolve) => {
      const finish = (supported) => {
        clearTimeout(timer);
        resolve(supported);
      };
      const timer = setTimeout(() => finish('未知设备'), 1500);
      try {
        device.getInfo({
          success(info) {
            const identifiers = [info && info.model, info && info.product];
            for (const value of identifiers) {
              const name = String(value || '').toLowerCase().replace(/[\s_-]/g, '');
              if (/^(?:miwear\.watch\.)?n67(?:cn|gl|global)?$/.test(name)
                || /^(?:xiaomi|mi)?(?:smart)?band9pro$/.test(name)
                || name === '小米手环9pro' || name === 'm2401b1') return finish('9 Pro');
              if (/^(?:miwear\.watch\.)?p67(?:cn|tc|gln?|global)?$/.test(name)
                || /^(?:xiaomi|mi)?(?:smart)?band10pro$/.test(name)
                || name === '小米手环10pro' || name === 'm2551b1' || name === 'm2553b1') return finish('10 Pro');
            }
            finish('未知设备');
          },
          fail: () => finish('未知设备'),
        });
      } catch {
        finish('未知设备');
      }
    });
  }
  return modelCheck;
}

function nativeRequest(api, options, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(bridgeError('native_timeout', '原生请求超时')), timeout);
    const fail = () => {
      clearTimeout(timer);
      reject(bridgeError('native_failed', '原生网络不可用'));
    };
    try {
      api.fetch({
        ...options,
        responseType: 'text',
        success(result) {
          clearTimeout(timer);
          const status = Number(result && result.code);
          if (!(status >= 100 && status <= 599)) return fail();
          const data = result.data;
          resolve({ status, body: typeof data === 'string' ? data : JSON.stringify(data || {}), route: '原生直连' });
        },
        fail,
      });
    } catch {
      fail();
    }
  });
}

export function getLastExchange() {
  return lastExchange;
}

function pickStatus(msg) {
  const r = msg.resp || (msg.data && msg.data.resp) || {};
  const list = [r.status, r.statusCode, r.status_code, msg.status, msg.statusCode, msg.status_code];
  for (const c of list) {
    const n = Number(c);
    if (n) return n;
  }
  return 0;
}

function pickBody(msg) {
  const r = msg.resp || (msg.data && msg.data.resp) || {};
  let body = r.body;
  if (body === undefined) body = msg.body;
  if (body === undefined) body = msg.bodyText;
  if (body === undefined) body = msg.text;
  if (body === undefined) body = msg.data;
  if (body && typeof body === 'object') {

    try {
      return JSON.stringify(body);
    } catch {
      return String(body);
    }
  }
  return body === undefined || body === null ? '' : String(body);
}

subscribe((msg) => {
  if (msg.tag && msg.tag !== 'fetch') return;
  const id = msg.id !== undefined ? msg.id : msg.requestId !== undefined ? msg.requestId : msg.request_id;
  if (id === undefined) return;
  const key = String(id);
  const waiter = pending.get(key);
  if (!waiter) return;

  clearTimeout(waiter.timer);
  pending.delete(key);

  const status = pickStatus(msg);
  const body = pickBody(msg);
  const response = msg.resp || (msg.data && msg.data.resp) || {};
  const responsePreview = waiter.diagnostic ? '' : ` ${body.slice(0, 200)}`;
  lastExchange = `${waiter.route} #${id} ${status || 'ERR'}${responsePreview}`;

  if (status < 400 && (msg.type === 'fetch_error' || msg.ok === false || response.ok === false)) {
    waiter.reject(bridgeError('bridge_error', `网桥转发失败：${body.slice(0, 150)}`));
    return;
  }
  waiter.resolve({ status: status || 200, body, route: waiter.route });
});

function bridgeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export async function request(options) {
  if ((await getBandModel()) !== '9 Pro') return requestViaBridge(options, 'FetchBridge');
  const { url, method, headers, body } = options;
  let api;
  try {
    api = require('@system.fetch');
    if (api && api.default) api = api.default;
    if (!api || typeof api.fetch !== 'function') throw new Error();
    if (verifiedUrl !== url) {
      await nativeRequest(api, { url, method: 'GET' }, 5000);
      verifiedUrl = url;
    }
  } catch {
    return requestViaBridge(options, '9 Pro 探测失败 → FetchBridge');
  }
  try {
    const result = await nativeRequest(api, { url, method, header: headers, data: body }, TIMEOUT_MS);
    lastExchange = `原生直连 HTTP ${result.status}`;
    return result;
  } catch (error) {
    verifiedUrl = '';
    const timedOut = error.code === 'native_timeout';
    lastExchange = timedOut ? '原生请求超时，可能已送达' : '原生请求异常，可能已送达';
    throw bridgeError(timedOut ? 'native_timeout' : 'native_failed', lastExchange + '，请确认后手动重试');
  }
}

function requestViaBridge({ url, method = 'GET', headers = {}, body = '', diagnostic = false }, route) {
  if (!url) return Promise.reject(new Error('请求地址为空'));
  const id = `f${++seq}-${Date.now()}`;
  const payload = {
    tag: 'fetch',
    id,
    url,
    options: {
      method,
      headers,
      body,
    },
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      lastExchange = `${route} #${id} 等待响应超时`;
      reject(bridgeError('no_response', 'FetchBridge 请求超时（90 秒），请检查 AstroBox 连接和监听状态'));
    }, TIMEOUT_MS);

    pending.set(id, { resolve, reject, timer, diagnostic, route });

    send(payload).catch(() => {
      if (!pending.has(id)) return;
      clearTimeout(timer);
      pending.delete(id);
      lastExchange = `${route} #${id} 发送状态未确认`;
      reject(bridgeError('send_failed', '网桥请求可能已送达，请确认后手动重试'));
    });
  });
}
