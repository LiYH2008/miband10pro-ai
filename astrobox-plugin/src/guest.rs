use crate::astrobox::{
    psys_host_v4::{clipboard, device, interconnect, thirdpartyapp, timer},
    psys_web_v5::{host, register},
};
use crate::exports::astrobox::psys_web_v5::backend::{EventType, Guest};
use crate::protocol::{self, AiConfig, BAND_PKG_NAME, BAND_ROUTE, BandEvent};
use crate::sync::{Phase, Sync, profile};
use serde_json::{Value, json};
use std::{
    fs,
    sync::{Mutex, MutexGuard, OnceLock},
    time::{Duration, Instant},
};

pub struct MyPlugin;
#[derive(Default)]
struct State {
    addr: String,
    name: String,
    installed: Option<bool>,
    version: String,
    listener: bool,
    hello: Option<Instant>,
    sync: Sync,
    refresh_id: u64,
    device_id: u64,
}
fn state() -> MutexGuard<'static, State> {
    static STATE: OnceLock<Mutex<State>> = OnceLock::new();
    STATE
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}
fn snapshot() -> Value {
    let s = state();
    json!({"device":s.name,"deviceId":s.device_id,"connected":!s.addr.is_empty(),"installed":s.installed,"version":s.version,"sync":s.sync.status()})
}
fn notify() {
    let _ = host::emit("status", &snapshot().to_string());
}
fn active(id: u64, phase: Phase) -> bool {
    let st = state();
    st.sync.id == id && st.sync.phase == phase
}
fn fail(id: u64, msg: &str) {
    let mut st = state();
    if st.sync.id != id || st.sync.phase == Phase::Idle {
        return;
    }
    st.sync.finish(false, msg);
    drop(st);
    notify();
}

async fn refresh() {
    let seq = {
        let mut s = state();
        s.refresh_id += 1;
        s.refresh_id
    };
    let dev = device::get_connected_device_list().await.into_iter().next();
    let (addr, name, installed) = if let Some(d) = dev {
        let found = thirdpartyapp::get_thirdparty_app_list(d.addr.clone())
            .await
            .ok()
            .map(|apps| apps.iter().any(|a| a.package_name == BAND_PKG_NAME));
        (d.addr, d.name, found)
    } else {
        (String::new(), String::new(), None)
    };
    let mut st = state();
    if st.refresh_id != seq {
        return;
    }
    if st.addr != addr {
        st.device_id += 1;
        st.hello = None;
        st.listener = false;
        st.version.clear();
        if st.sync.phase == Phase::Idle {
            st.sync.tone = "";
            st.sync.message.clear();
        } else {
            st.sync.finish(false, "连接已改变，请检查手环后重试")
        }
        st.sync.received = None;
    }
    st.addr = addr;
    st.name = name;
    st.installed = installed;
    drop(st);
    notify();
}

async fn open(id: u64, addr: String) -> Result<(), String> {
    let dev = device::get_connected_device_list()
        .await
        .into_iter()
        .find(|d| d.addr == addr)
        .ok_or("手环已断开，请刷新连接")?;
    let app = thirdpartyapp::get_thirdparty_app_list(dev.addr.clone())
        .await
        .map_err(|_| "读取应用列表失败，请检查权限")?
        .into_iter()
        .find(|a| a.package_name == BAND_PKG_NAME)
        .ok_or("请先在手环安装腕上AI")?;
    if !active(id, Phase::Opening) {
        return Ok(());
    }
    let running = state()
        .hello
        .is_some_and(|t| t.elapsed() < Duration::from_secs(7));
    if !running {
        thirdpartyapp::launch_qa(addr, app, BAND_ROUTE.into())
            .await
            .map_err(|_| "启动失败，请在手环打开腕上AI后重试")?;
    }
    if !active(id, Phase::Opening) {
        return Ok(());
    }
    {
        let mut st = state();
        st.installed = Some(true);
        st.sync.phase = Phase::Connecting;
        st.sync.progress("正在连接手环应用…");
    }
    notify();
    timer::set_timeout(if running { 50 } else { 900 }, &format!("tick:{id}"));
    Ok(())
}
async fn send(addr: String, msg: String) -> bool {
    interconnect::send_qaic_message(addr, BAND_PKG_NAME.into(), msg)
        .await
        .is_ok()
}
async fn tick(id: u64) {
    if !active(id, Phase::Connecting) {
        return;
    }
    let (addr, registered, tries) = {
        let mut s = state();
        s.sync.tries += 1;
        (s.addr.clone(), s.listener, s.sync.tries)
    };
    if tries > 50 {
        state().listener = false;
        fail(id, "连接超时，请点亮手环并打开腕上AI");
        return;
    }
    if !registered {
        let ok = register::register_interconnect_recv(addr.clone(), BAND_PKG_NAME.into())
            .await
            .is_ok();
        if !active(id, Phase::Connecting) {
            return;
        }
        if !ok {
            if tries >= 5 {
                fail(id, "互联注册失败，请检查插件权限");
                return;
            }
            timer::set_timeout(600, &format!("tick:{id}"));
            return;
        }
        state().listener = true;
    }
    send(addr.clone(), protocol::msg_hs_ping(&format!("hs{id}"))).await;
    if !active(id, Phase::Connecting) {
        return;
    }
    if tries >= 2 {
        send(addr, protocol::msg_ping()).await;
    }
    timer::set_timeout(600, &format!("tick:{id}"));
}
async fn on_timer(raw: &str) {
    let v = serde_json::from_str::<Value>(raw).unwrap_or_default();
    let token = v["payload"].as_str().or(v.as_str()).unwrap_or(raw);
    let Some((op, seq)) = token.split_once(':') else {
        return;
    };
    let Ok(id) = seq.parse() else { return };
    match op {
        "open" if active(id, Phase::Opening) => {
            let addr = state().addr.clone();
            if let Err(e) = open(id, addr).await {
                fail(id, &e)
            }
        }
        "tick" => tick(id).await,
        "deadline" => fail(id, "同步超时，请检查连接并读取手环配置确认"),
        "reply" if active(id, Phase::Reading) || active(id, Phase::Writing) => {
            fail(id, "手环未确认，请检查手环配置后重试")
        }
        _ => {}
    }
}
async fn on_band(raw: &str) {
    let Ok(v) = serde_json::from_str::<Value>(raw) else {
        return;
    };
    {
        let s = state();
        if s.addr.is_empty()
            || v["addr"].as_str().is_some_and(|a| a != s.addr)
            || v["pkgName"].as_str().is_some_and(|p| p != BAND_PKG_NAME)
        {
            return;
        }
    }
    let Some(event) = protocol::decode_band_event(raw) else {
        return;
    };
    let mut s = state();
    let session = match event {
        BandEvent::Config(_) | BandEvent::Ack { .. } => {
            if let BandEvent::Ack { version_name, .. } = &event {
                if !version_name.is_empty() {
                    s.version = version_name.clone()
                }
            }
            s.sync.complete(event);
            drop(s);
            notify();
            return;
        }
        BandEvent::AppHello {
            ref version_name, ..
        }
        | BandEvent::Pong {
            ref version_name, ..
        } => {
            s.hello = Some(Instant::now());
            if !version_name.is_empty() && s.version != *version_name {
                s.version = version_name.clone();
                drop(s);
                notify();
                s = state()
            }
            if !s.listener {
                return;
            }
            String::new()
        }
        BandEvent::HsPong { session } => session,
        BandEvent::Error { .. } => return,
    };
    let Some(msg) = s.sync.ready(&session) else {
        return;
    };
    let (id, phase, addr) = (s.sync.id, s.sync.phase, s.addr.clone());
    drop(s);
    notify();
    timer::set_timeout(6500, &format!("reply:{id}"));
    if !send(addr, msg).await && active(id, phase) {
        fail(id, "消息发送失败，请检查手环连接")
    }
}

const PROFILES: &str = "/data/profiles.json";
fn profiles() -> Result<Vec<Value>, String> {
    match fs::read(PROFILES) {
        Ok(data) => serde_json::from_slice(&data).map_err(|_| "本地方案无法解析".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(vec![]),
        Err(_) => Err("当前宿主无法读取本地方案".into()),
    }
}
fn edit_profiles(method: &str, data: &Value) -> Result<Value, String> {
    let mut list = profiles()?;
    if method != "profiles" {
        let item = profile(data)?;
        list.retain(|v| *v != item);
        if method == "save" {
            list.insert(0, item);
            list.truncate(8)
        }
        fs::write("/data/profiles.tmp", json!(list).to_string())
            .and_then(|_| fs::rename("/data/profiles.tmp", PROFILES))
            .map_err(|_| "本地保存失败，请检查 AstroBox 存储支持")?;
    }
    Ok(json!(list))
}

impl Guest for MyPlugin {
    async fn on_load() -> Result<(), String> {
        Ok(())
    }
    async fn on_event(kind: EventType, payload: String) {
        match kind {
            EventType::DeviceAction => refresh().await,
            EventType::InterconnectMessage => on_band(&payload).await,
            EventType::Timer => on_timer(&payload).await,
            _ => {}
        }
    }
    async fn on_web_request(method: String, payload: String) -> Result<String, String> {
        let data: Value = serde_json::from_str(&payload).map_err(|_| "参数无效")?;
        let value = match method.as_str() {
            "refresh" => {
                refresh().await;
                snapshot()
            }
            "status" => snapshot(),
            "clipboard" => json!(
                clipboard::read_text()
                    .await
                    .map_err(|_| "无法读取剪贴板，请检查权限")?
            ),
            "profiles" | "save" | "remove" => edit_profiles(&method, &data)?,
            "push" | "pull" => {
                let mut st = state();
                if st.addr.is_empty() {
                    return Err("请先连接手环".into());
                }
                if data["deviceId"].as_u64() != Some(st.device_id) {
                    return Err("设备已更改，请刷新后重试".into());
                }
                let config = (method == "push").then(|| AiConfig::from_value(&data));
                let id = st.sync.start(config)?;
                drop(st);
                timer::set_timeout(40_000, &format!("deadline:{id}"));
                timer::set_timeout(10, &format!("open:{id}"));
                snapshot()
            }
            "result" => {
                let mut s = state();
                if data.as_u64() != Some(s.sync.id) {
                    return Err("读取结果已过期".into());
                }
                s.sync.received.take().ok_or("请重新读取配置")?.to_value()
            }
            _ => return Err("不支持此操作".into()),
        };
        Ok(value.to_string())
    }
}
