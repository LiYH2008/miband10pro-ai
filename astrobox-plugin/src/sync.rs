use crate::protocol::{AiConfig, BandEvent};
use serde_json::{Value, json};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Phase {
    Idle,
    Opening,
    Connecting,
    Writing,
    Reading,
}

#[derive(Default)]
pub struct Sync {
    pub id: u64,
    pub phase: Phase,
    pub push: Option<AiConfig>,
    pub received: Option<AiConfig>,
    pub tries: u32,
    pub tone: &'static str,
    pub message: String,
}
impl Default for Phase {
    fn default() -> Self {
        Self::Idle
    }
}

impl Sync {
    pub fn start(&mut self, push: Option<AiConfig>) -> Result<u64, String> {
        if self.phase != Phase::Idle {
            return Err("正在同步，请稍候".into());
        }
        if let Some(c) = &push {
            if c.base_url.trim().is_empty() || c.model.trim().is_empty() {
                return Err("请填写服务地址和模型名称".into());
            }
        }
        *self = Self {
            id: self.id + 1,
            phase: Phase::Opening,
            push,
            ..Default::default()
        };
        self.progress("正在打开腕上AI…");
        Ok(self.id)
    }
    pub fn progress(&mut self, msg: &str) {
        self.tone = "busy";
        self.message = msg.into()
    }
    pub fn finish(&mut self, ok: bool, msg: &str) {
        self.phase = Phase::Idle;
        self.push = None;
        self.tone = if ok { "success" } else { "error" };
        self.message = msg.into();
    }
    pub fn status(&self) -> Value {
        json!({"busy":self.phase!=Phase::Idle,"id":self.id,"tone":self.tone,"message":self.message,"hasResult":self.received.is_some()})
    }
    pub fn ready(&mut self, session: &str) -> Option<String> {
        if self.phase != Phase::Connecting
            || (!session.is_empty() && session != format!("hs{}", self.id))
        {
            return None;
        }
        if let Some(cfg) = self.push.take() {
            self.phase = Phase::Writing;
            self.progress("配置已发出，等待手环确认…");
            Some(crate::protocol::msg_config_push(&cfg))
        } else {
            self.phase = Phase::Reading;
            self.progress("正在读取手环配置…");
            Some(crate::protocol::msg_config_pull())
        }
    }
    pub fn complete(&mut self, event: BandEvent) {
        match (self.phase, event) {
            (Phase::Reading, BandEvent::Config(c)) => {
                self.received = Some(c);
                self.finish(true, "已读取手环配置")
            }
            (Phase::Writing, BandEvent::Ack { ok, .. }) => self.finish(
                ok,
                if ok {
                    "配置已保存到手环"
                } else {
                    "手环保存失败，请重试"
                },
            ),
            _ => {}
        }
    }
}

pub fn profile(data: &Value) -> Result<Value, String> {
    let c = AiConfig::from_value(data);
    let base = c.base_url.trim();
    if !(base.starts_with("https://") || base.starts_with("http://"))
        || base.contains(['?', '#', '@'])
        || base.len() > 512
        || c.model.trim().is_empty()
        || c.model.len() > 128
    {
        return Err("请检查模型和地址，保存的地址不能含账号或查询参数".into());
    }
    Ok(json!({"endpoint":c.endpoint,"model":c.model.trim(),"baseUrl":base}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn push_is_single_and_private() {
        let mut s = Sync::default();
        let mut c = AiConfig::default();
        c.api_key = "mock-secret".into();
        s.start(Some(c)).unwrap();
        assert!(s.start(None).is_err());
        assert!(!s.status().to_string().contains("mock-secret"));
        s.phase = Phase::Connecting;
        assert!(s.ready("hs0").is_none());
        assert!(s.ready("hs1").unwrap().contains("mock-secret"));
        assert!(s.ready("").is_none());
        s.complete(BandEvent::Config(AiConfig::default()));
        assert_eq!(s.phase, Phase::Writing);
        s.complete(
            crate::protocol::decode_band_event(r#"{"type":"ai_config_ack","ok":true}"#).unwrap(),
        );
        assert_eq!(s.tone, "success");
    }
    #[test]
    fn pull_only_accepts_expected_response() {
        let mut s = Sync::default();
        s.start(None).unwrap();
        s.phase = Phase::Connecting;
        assert!(s.ready("").unwrap().contains("ai_config_pull"));
        s.complete(BandEvent::Config(AiConfig::default()));
        assert!(s.received.is_some());
        s.start(None).unwrap();
        s.finish(false, "超时");
        s.complete(BandEvent::Config(AiConfig::default()));
        assert!(s.received.is_none());
    }
    #[test]
    fn profile_whitelist() {
        let mut c = AiConfig::default();
        c.api_key = "test-key".into();
        c.system_prompt = "test-prompt".into();
        assert!(
            !profile(&c.to_value())
                .unwrap()
                .to_string()
                .contains("test-")
        );
        c.base_url = "https://example.com/?key=value".into();
        assert!(profile(&c.to_value()).is_err());
    }
}
