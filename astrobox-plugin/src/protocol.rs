//! 插件与手环端（band-app/src/common/plugin_link.js）之间的互联协议。
//!
//! 插件 -> 手环：
//!   { type:'ai_config_push', config:{ endpoint, baseUrl, apiKey, model, systemPrompt } }
//!   { type:'ai_config_pull' }
//!   { type:'ai_ping' }
//! 手环 -> 插件：
//!   { type:'ai_config_ack', ok, message, versionName, versionCode }
//!   { type:'ai_config', config:{...} }
//!   { type:'ai_pong', versionName, versionCode }

use serde_json::{json, Value};

pub const BAND_PKG_NAME: &str = "com.liyh.aichat";
pub const BAND_ROUTE: &str = "pages/chat";

#[derive(Debug, Clone)]
pub struct AiConfig {
    pub endpoint: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub system_prompt: String,
}

impl Default for AiConfig {
    fn default() -> Self {
        Self {
            endpoint: "openai".to_string(),
            base_url: "https://api.openai.com".to_string(),
            api_key: String::new(),
            model: "gpt-4o-mini".to_string(),
            system_prompt: String::new(),
        }
    }
}

impl AiConfig {
    pub fn from_value(v: &Value) -> Self {
        let endpoint = v
            .get("endpoint")
            .and_then(|x| x.as_str())
            .unwrap_or("openai")
            .to_string();
        Self {
            endpoint: if endpoint == "responses" { endpoint } else { "openai".to_string() },
            base_url: v.get("baseUrl").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            api_key: v.get("apiKey").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            model: v.get("model").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            system_prompt: v
                .get("systemPrompt")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
        }
    }

    pub fn to_value(&self) -> Value {
        json!({
            "endpoint": self.endpoint,
            "baseUrl": self.base_url,
            "apiKey": self.api_key,
            "model": self.model,
            "systemPrompt": self.system_prompt,
        })
    }
}

pub fn msg_config_push(cfg: &AiConfig) -> String {
    json!({ "type": "ai_config_push", "config": cfg.to_value() }).to_string()
}

pub fn msg_config_pull() -> String {
    json!({ "type": "ai_config_pull" }).to_string()
}

pub fn msg_ping() -> String {
    json!({ "type": "ai_ping" }).to_string()
}

pub fn msg_hs_ping(session: &str) -> String {
    json!({ "type": "hs_ping", "session": session }).to_string()
}

pub fn msg_app_hello_ack() -> String {
    json!({ "type": "app_hello_ack" }).to_string()
}

#[derive(Debug, Clone)]
pub enum BandEvent {
    Config(AiConfig),
    Ack { ok: bool, message: String, version_name: String },
    Pong { version_name: String, version_code: u32 },
    HsPong { session: String },
    AppHello { version_name: String, version_code: u32 },
    Error { message: String },
}

/// AstroBox 转发过来的 payload 可能被 payloadText / data 包了一层甚至两层，
/// 这里逐层剥掉后再按 type 分发。
pub fn decode_band_event(payload: &str) -> Option<BandEvent> {
    let mut val: Value = serde_json::from_str(payload).ok()?;

    for _ in 0..4 {
        if let Some(pt) = val.get("payloadText") {
            if pt.is_object() {
                val = pt.clone();
                continue;
            }
            if let Some(text) = pt.as_str() {
                if let Ok(inner) = serde_json::from_str::<Value>(text) {
                    if inner.is_object() {
                        val = inner;
                        continue;
                    }
                }
            }
        }
        let Some(inner) = val.get("data") else { break };
        if inner.is_object() {
            val = inner.clone();
            continue;
        }
        if let Some(text) = inner.as_str() {
            if let Ok(parsed) = serde_json::from_str::<Value>(text) {
                if parsed.is_object() {
                    val = parsed;
                    continue;
                }
            }
        }
        break;
    }

    let ty = val.get("type")?.as_str()?;
    match ty {
        "ai_config" => Some(BandEvent::Config(AiConfig::from_value(&val["config"]))),
        "ai_config_ack" => Some(BandEvent::Ack {
            ok: val.get("ok").and_then(|x| x.as_bool()).unwrap_or(false),
            message: val.get("message").and_then(|x| x.as_str()).unwrap_or("").to_string(),
            version_name: val
                .get("versionName")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
        }),
        "ai_pong" => Some(BandEvent::Pong {
            version_name: val
                .get("versionName")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
            version_code: val.get("versionCode").and_then(|x| x.as_u64()).unwrap_or(0) as u32,
        }),
        "hs_pong" => Some(BandEvent::HsPong {
            session: val
                .get("session")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
        }),
        "app_hello" => Some(BandEvent::AppHello {
            version_name: val
                .get("versionName")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string(),
            version_code: val.get("versionCode").and_then(|x| x.as_u64()).unwrap_or(0) as u32,
        }),
        "error" => Some(BandEvent::Error {
            message: val.get("message").and_then(|x| x.as_str()).unwrap_or("操作失败").to_string(),
        }),
        _ => None,
    }
}

/// 日志脱敏：任何要落盘的文本都先过这里。
///
/// 1. 键名命中敏感词的字符串值整体替换成 `***`（含 `payloadText` 里二次编码的 JSON）；
/// 2. 残留的 `sk-...` 形状密钥替换成 `sk-***`；
/// 3. 超长文本截断，避免把整段配置写进日志。
pub fn redact_secrets(input: &str) -> String {
    if let Ok(mut val) = serde_json::from_str::<Value>(input) {
        redact_value(&mut val);
        if let Ok(text) = serde_json::to_string(&val) {
            return truncate_for_log(&text);
        }
    }
    truncate_for_log(&mask_secret_tokens(input))
}

fn redact_value(v: &mut Value) {
    match v {
        Value::Object(map) => {
            for (k, val) in map.iter_mut() {
                if is_sensitive_key(k) {
                    if !val.is_null() {
                        *val = Value::String("***".to_string());
                    }
                } else {
                    redact_value(val);
                }
            }
        }
        Value::Array(items) => {
            for item in items.iter_mut() {
                redact_value(item);
            }
        }
        Value::String(s) => {
            // payloadText 常把内层报文再编码成字符串，先解开再清洗一遍。
            if let Ok(mut inner) = serde_json::from_str::<Value>(s) {
                if inner.is_object() || inner.is_array() {
                    redact_value(&mut inner);
                    if let Ok(text) = serde_json::to_string(&inner) {
                        *s = text;
                        return;
                    }
                }
            }
            *s = mask_secret_tokens(s);
        }
        _ => {}
    }
}

fn is_sensitive_key(key: &str) -> bool {
    let normalized: String = key
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_ascii_lowercase();
    matches!(
        normalized.as_str(),
        "apikey"
            | "key"
            | "token"
            | "accesstoken"
            | "refreshtoken"
            | "secret"
            | "clientsecret"
            | "password"
            | "pwd"
            | "authorization"
            | "auth"
    )
}

/// 把 `sk-xxxxxxxx`、`Bearer xxx` 这类裸密钥替换成占位符。
fn mask_secret_tokens(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < bytes.len() {
        let at_sk = i + 3 <= bytes.len() && text[i..].starts_with("sk-");
        if at_sk {
            let mut j = i + 3;
            while j < bytes.len() {
                let c = bytes[j] as char;
                if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                    j += 1;
                } else {
                    break;
                }
            }
            if j - (i + 3) >= 8 {
                out.push_str("sk-***");
                i = j;
                continue;
            }
        }
        let bearer = text[i..].to_ascii_lowercase().starts_with("bearer ");
        if bearer {
            let start = i + 7;
            let mut j = start;
            while j < bytes.len() {
                let c = bytes[j] as char;
                if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                    j += 1;
                } else {
                    break;
                }
            }
            if j - start >= 8 {
                out.push_str("Bearer ***");
                i = j;
                continue;
            }
        }
        let ch_len = text[i..].chars().next().map(|c| c.len_utf8()).unwrap_or(1);
        out.push_str(&text[i..i + ch_len]);
        i += ch_len;
    }
    out
}

fn truncate_for_log(text: &str) -> String {
    const MAX: usize = 512;
    if text.len() <= MAX {
        return text.to_string();
    }
    let mut end = MAX;
    while end > 0 && !text.is_char_boundary(end) {
        end -= 1;
    }
    format!("{}…({}B)", &text[..end], text.len())
}

/// 互联收包的安全摘要：只给类型、长度和“是否带 Key”，不含任何配置值。
pub fn summarize_event_for_log(payload: &str) -> String {
    let len = payload.len();
    let Some(ev) = decode_band_event(payload) else {
        return format!("unparsed {len}B");
    };
    match ev {
        BandEvent::Config(cfg) => format!(
            "ai_config {len}B apiKey={}",
            if cfg.api_key.is_empty() { "empty" } else { "set" }
        ),
        BandEvent::Ack { ok, version_name, .. } => format!(
            "ai_config_ack {len}B ok={ok} ver={version_name}"
        ),
        BandEvent::Pong { version_name, version_code } => {
            format!("ai_pong {len}B ver={version_name}/{version_code}")
        }
        BandEvent::HsPong { session } => format!("hs_pong {len}B session_len={}", session.len()),
        BandEvent::AppHello { version_name, version_code } => {
            format!("app_hello {len}B ver={version_name}/{version_code}")
        }
        BandEvent::Error { message } => format!("error {len}B message_len={}", message.chars().count()),
    }
}


/// 从 UI 事件的 payload 中取出输入框当前值。
///
/// 宿主可能直接给裸文本，也可能给 `{"value":..}`、`{"target":{"value":..}}`、
/// `{"data":{"value":..}}`，甚至把 JSON 再编码成字符串包一层，这里逐层兼容。
pub fn extract_input_value(payload: &str) -> String {
    let text = payload.trim();
    if text.is_empty() {
        return String::new();
    }

    // 形如 "\"abc\"" 或 "\"{\\\"value\\\":\\\"abc\\\"}\"" 的 JSON 字符串
    if let Ok(Value::String(inner)) = serde_json::from_str::<Value>(text) {
        let inner_trimmed = inner.trim();
        if inner_trimmed.starts_with('{') || inner_trimmed.starts_with('"') {
            return extract_input_value(&inner);
        }
        return inner;
    }

    if let Ok(v) = serde_json::from_str::<Value>(text) {
        for key in ["value", "text", "content"] {
            if let Some(s) = v.get(key).and_then(|x| x.as_str()) {
                return s.to_string();
            }
        }
        if let Some(s) = v
            .get("target")
            .and_then(|t| t.get("value"))
            .and_then(|x| x.as_str())
        {
            return s.to_string();
        }
        match v.get("data") {
            Some(Value::String(s)) => return s.clone(),
            Some(Value::Object(_)) => {
                if let Some(s) = v
                    .get("data")
                    .and_then(|d| d.get("value"))
                    .and_then(|x| x.as_str())
                {
                    return s.to_string();
                }
            }
            _ => {}
        }
        // 是 JSON 但没有可识别的字段，宁可返回空串也不要写入整段 JSON
        return String::new();
    }

    text.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_direct_and_wrapped_ack() {
        let direct = r#"{"type":"ai_config_ack","ok":true,"message":"已保存到本机","versionName":"1.0.0"}"#;
        assert!(matches!(decode_band_event(direct), Some(BandEvent::Ack { ok: true, .. })));

        let wrapped = json!({
            "payloadText": json!({ "data": serde_json::from_str::<Value>(direct).unwrap() }).to_string()
        })
        .to_string();
        assert!(matches!(decode_band_event(&wrapped), Some(BandEvent::Ack { ok: true, .. })));
    }

    #[test]
    fn decodes_hs_pong_from_object_payload_text() {
        let wrapped = json!({
            "addr": "20:25:CC:73:5B:0E",
            "payloadText": { "type": "hs_pong", "session": "hs1" }
        })
        .to_string();
        let Some(BandEvent::HsPong { session }) = decode_band_event(&wrapped) else {
            panic!("expected hs_pong");
        };
        assert_eq!(session, "hs1");
    }

    #[test]
    fn decodes_config() {
        let msg = r#"{"type":"ai_config","config":{"endpoint":"responses","baseUrl":"https://x.dev","apiKey":"sk-a","model":"gpt-5","systemPrompt":"hi"}}"#;
        let Some(BandEvent::Config(cfg)) = decode_band_event(msg) else {
            panic!("expected config");
        };
        assert_eq!(cfg.endpoint, "responses");
        assert_eq!(cfg.model, "gpt-5");
    }

    #[test]
    fn push_message_shape() {
        let cfg = AiConfig::default();
        let v: Value = serde_json::from_str(&msg_config_push(&cfg)).unwrap();
        assert_eq!(v["type"], "ai_config_push");
        assert_eq!(v["config"]["endpoint"], "openai");
        assert_eq!(v["config"]["baseUrl"], "https://api.openai.com");
    }

    #[test]
    fn extracts_input_value_shapes() {
        assert_eq!(extract_input_value("abc"), "abc");
        assert_eq!(extract_input_value("\"abc\""), "abc");
        assert_eq!(extract_input_value(r#"{"value":"sk-1"}"#), "sk-1");
        assert_eq!(
            extract_input_value(r#"{"id":"in_base","value":"https://x.dev"}"#),
            "https://x.dev"
        );
        assert_eq!(
            extract_input_value(r#"{"target":{"value":"gpt-4o"}}"#),
            "gpt-4o"
        );
        assert_eq!(
            extract_input_value(r#"{"data":{"value":"hi"}}"#),
            "hi"
        );
        assert_eq!(
            extract_input_value(r#"{"payload":{"value":"nested"}}"#),
            ""
        );
        assert_eq!(extract_input_value(r#""{\"value\":\"double\"}""#), "double");
        assert_eq!(extract_input_value(""), "");
    }

    #[test]
    fn redacts_api_key_in_config_message() {
        let msg = r#"{"type":"ai_config","config":{"endpoint":"openai","baseUrl":"https://x.dev","apiKey":"sk-abcdefgh12345678","model":"gpt-4o","systemPrompt":"hi"}}"#;
        let safe = redact_secrets(msg);
        assert!(!safe.contains("sk-abcdefgh12345678"), "apiKey 必须被掩码：{safe}");
        assert!(safe.contains("***"));
        assert!(safe.contains("https://x.dev"));
    }

    #[test]
    fn redacts_double_encoded_payload_text() {
        let inner = r#"{"type":"ai_config","config":{"apiKey":"plain-key-value"}}"#;
        let wrapped = json!({ "payloadText": inner }).to_string();
        let safe = redact_secrets(&wrapped);
        assert!(!safe.contains("plain-key-value"), "二次编码的 apiKey 也要掩码：{safe}");
    }

    #[test]
    fn masks_bare_secret_tokens() {
        let text = "Authorization: Bearer abcdefgh12345678 key sk-zzzzzzzzzzzz done";
        let safe = redact_secrets(text);
        assert!(!safe.contains("abcdefgh12345678"), "Bearer token 必须掩码：{safe}");
        assert!(!safe.contains("sk-zzzzzzzzzzzz"), "sk- 密钥必须掩码：{safe}");
    }

    #[test]
    fn summarize_never_leaks_key() {
        let msg = r#"{"type":"ai_config","config":{"endpoint":"openai","baseUrl":"https://x.dev","apiKey":"sk-abcdefgh12345678","model":"gpt-4o","systemPrompt":"secret prompt"}}"#;
        let s = summarize_event_for_log(msg);
        assert!(s.starts_with("ai_config"), "摘要要保留类型：{s}");
        assert!(!s.contains("sk-"), "摘要不能出现密钥：{s}");
        assert!(!s.contains("x.dev"), "摘要不能出现配置值：{s}");
        assert!(s.contains("apiKey=set"));
    }

    #[test]
    fn summarize_marks_missing_key() {
        let msg = r#"{"type":"ai_config","config":{"apiKey":""}}"#;
        assert!(summarize_event_for_log(msg).contains("apiKey=empty"));
    }
}
