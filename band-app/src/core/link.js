import interconnect from '@system.interconnect';

let conn = null;
const handlers = [];

function normalize(raw) {
  if (raw && typeof raw.data === 'string') {
    try {
      return JSON.parse(raw.data);
    } catch {
      return null;
    }
  }
  if (raw && raw.data && typeof raw.data === 'object') return raw.data;
  if (raw && typeof raw === 'object' && (raw.tag || raw.type)) return raw;
  return null;
}

function replyHandshake(count) {
  if (count >= 2) return;
  const c = ensureLink();
  if (!c) return;
  try {
    c.send({ data: { tag: '__hs__', count: count + 1 } });
  } catch {}
}

function dispatch(raw) {
  const msg = normalize(raw);
  if (!msg) return;
  if (msg.tag === '__hs__') {
    replyHandshake(Number(msg.count) || 0);
    return;
  }
  for (const fn of handlers) {
    try {
      fn(msg);
    } catch {}
  }
}

function ensureLink() {
  if (conn) return conn;
  try {
    conn = interconnect.instance();
    conn.onmessage = dispatch;
    conn.onopen = () => {};
    conn.onclose = () => {
      conn = null;
    };
    conn.onerror = () => {};
  } catch {
    conn = null;
  }
  return conn;
}

export function subscribe(fn) {
  ensureLink();
  handlers.push(fn);
  return () => {
    const i = handlers.indexOf(fn);
    if (i >= 0) handlers.splice(i, 1);
  };
}

export function send(msg) {
  return new Promise((resolve, reject) => {
    const c = ensureLink();
    if (!c) {
      reject(new Error('互联通道不可用'));
      return;
    }
    let done = false;
    const ok = () => {
      if (!done) {
        done = true;
        resolve(true);
      }
    };
    try {
      c.send({
        data: msg,
        success: ok,
        fail: () => {
          if (!done) {
            done = true;
            reject(new Error('互联消息发送失败'));
          }
        },
        complete: ok,
      });
    } catch (e) {
      reject(e);
      return;
    }

    setTimeout(ok, 400);
  });
}
