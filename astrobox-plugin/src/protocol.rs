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
}
