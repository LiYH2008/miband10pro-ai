//! AstroBox 插件界面：MD3 深色风格，负责填写并推送 AI 配置。

use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use crate::astrobox::psys_host_v4::{clipboard, device, interconnect, register, thirdpartyapp, timer, ui};
use crate::protocol::{self, AiConfig, BandEvent, BAND_PKG_NAME, BAND_ROUTE};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum StatusTone {
    Info,
    Success,
    Error,
}

struct PluginState {
    root_id: Option<String>,
    cfg: AiConfig,
    device_addr: Option<String>,
    device_name: String,
    app_installed: bool,
    app_version_name: String,
    status: Option<(StatusTone, String)>,
    awaiting_ack: bool,
    /// 等待与手环快应用建立互联后再执行的操作：push / pull
    pending_op: Option<String>,
    /// 本次握手会话号
    hs_session: String,
    /// 已经发出的握手 ping 次数
    hs_tries: u32,
    listener_addr: Option<String>,
    last_app_hello: Option<(String, Instant)>,
    focused_field: Option<String>,
    focus_generation: u64,
    render_pending: bool,
}

static STATE: OnceLock<Mutex<PluginState>> = OnceLock::new();

fn state() -> &'static Mutex<PluginState> {
    STATE.get_or_init(|| {
        Mutex::new(PluginState {
            root_id: None,
            cfg: AiConfig::default(),
            device_addr: None,
            device_name: String::new(),
            app_installed: false,
            app_version_name: String::new(),
            status: None,
            awaiting_ack: false,
            pending_op: None,
            hs_session: String::new(),
            hs_tries: 0,
            listener_addr: None,
            last_app_hello: None,
            focused_field: None,
            focus_generation: 0,
            render_pending: false,
        })
    })
}

fn lock_state() -> std::sync::MutexGuard<'static, PluginState> {
    state().lock().unwrap_or_else(|p| p.into_inner())
}

fn set_status(tone: StatusTone, msg: impl Into<String>) {
    {
        let mut st = lock_state();
        st.status = Some((tone, msg.into()));
    }
    redraw();
}

pub async fn render_root(element_id: &str) {
    {
        let mut st = lock_state();
        st.root_id = Some(element_id.to_string());
        st.focused_field = None;
        st.focus_generation += 1;
    }
    refresh_connection().await;
}

pub async fn refresh_connection() {
    let devices = device::get_connected_device_list().await;
    let Some(dev) = devices.into_iter().next() else {
        {
            let mut st = lock_state();
            st.device_addr = None;
            st.listener_addr = None;
            st.last_app_hello = None;
            st.device_name.clear();
            st.app_installed = false;
            st.app_version_name.clear();
        }
        redraw();
        return;
    };

    let apps = thirdpartyapp::get_thirdparty_app_list(dev.addr.clone()).await;
    let matched = apps
        .ok()
        .and_then(|list| list.into_iter().find(|a| a.package_name == BAND_PKG_NAME));

    {
        let mut st = lock_state();
        st.device_addr = Some(dev.addr.clone());
        st.device_name = dev.name.clone();
        st.app_installed = matched.is_some();
    }
    redraw();
}

async fn ensure_band_app_ready() -> Result<String, String> {
    let devices = device::get_connected_device_list().await;
    let dev = devices
        .into_iter()
        .next()
        .ok_or_else(|| "未检测到已连接的小米手环，请先在 AstroBox 中连接手环".to_string())?;

    let apps = thirdpartyapp::get_thirdparty_app_list(dev.addr.clone())
        .await
        .map_err(|e| format!("获取手环应用列表失败: {e}"))?;
    let app = apps
        .into_iter()
        .find(|a| a.package_name == BAND_PKG_NAME)
        .ok_or_else(|| "手环尚未安装「腕上AI」快应用（.rpk）".to_string())?;

    let app_is_active = lock_state().last_app_hello.as_ref().is_some_and(|(addr, seen_at)| {
        addr == &dev.addr && seen_at.elapsed() < Duration::from_secs(7)
    });
    if !app_is_active {
        thirdpartyapp::launch_qa(dev.addr.clone(), app, BAND_ROUTE.to_string())
            .await
            .map_err(|e| format!("拉起手环「腕上AI」失败: {e}"))?;
    }

    {
        let mut st = lock_state();
        st.device_addr = Some(dev.addr.clone());
        st.device_name = dev.name;
        st.app_installed = true;
    }
    Ok(dev.addr)
}

pub async fn handle_ui_event(ev: ui::Event, event_id: &str, payload: &str) -> String {
    match ev {
        ui::Event::Focus if is_config_input(event_id) => {
            let mut st = lock_state();
            st.focused_field = Some(event_id.to_owned());
            st.focus_generation += 1;
        }
        ui::Event::Blur if is_config_input(event_id) => {
            let generation = {
                let mut st = lock_state();
                if st.focused_field.as_deref() != Some(event_id) {
                    return String::new();
                }
                st.focus_generation += 1;
                st.focus_generation
            };
            // Allow a focus or click on the next control to finish before replacing the tree.
            timer::set_timeout(180, &format!("form_blur:{generation}"));
        }
        ui::Event::Input => {
            let mut st = lock_state();
            let field = match event_id {
                "in_base" => &mut st.cfg.base_url,
                "in_key" => &mut st.cfg.api_key,
                "in_model" => &mut st.cfg.model,
                "in_prompt" => &mut st.cfg.system_prompt,
                _ => return String::new(),
            };
            let value = protocol::extract_input_value(payload);
            if *field != value {
                *field = value;
                st.render_pending = true;
            }
        }
        ui::Event::Click => match event_id {
            "paste_base" | "paste_key" | "paste_model" | "paste_prompt" => {
                let text = clipboard::read_text()
                    .await
                    .unwrap_or_default()
                    .trim()
                    .to_string();
                if text.is_empty() {
                    set_status(StatusTone::Error, "剪贴板里没有文本，请先复制要填写的内容");
                    return String::new();
                }
                {
                    let mut st = lock_state();
                    match event_id {
                        "paste_base" => st.cfg.base_url = text,
                        "paste_key" => st.cfg.api_key = text,
                        "paste_model" => st.cfg.model = text,
                        "paste_prompt" => st.cfg.system_prompt = text,
                        _ => {}
                    }
                }
                set_status(StatusTone::Success, "已从剪贴板粘贴，点「推送到手环」生效");
                return String::new();
            }
            "clear_base" | "clear_key" | "clear_model" | "clear_prompt" => {
                {
                    let mut st = lock_state();
                    match event_id {
                        "clear_base" => st.cfg.base_url.clear(),
                        "clear_key" => st.cfg.api_key.clear(),
                        "clear_model" => st.cfg.model.clear(),
                        "clear_prompt" => st.cfg.system_prompt.clear(),
                        _ => {}
                    }
                }
                redraw();
                return String::new();
            }
            "dismiss_status" => {
                lock_state().status = None;
                redraw();
            }
            "refresh_conn" => {
                set_status(StatusTone::Info, "正在检查手环连接…");
                refresh_connection().await;
            }
            "ep_openai" | "ep_responses" => {
                {
                    let mut st = lock_state();
                    st.cfg.endpoint = if event_id == "ep_responses" {
                        "responses".to_string()
                    } else {
                        "openai".to_string()
                    };
                }
                redraw();
            }
            "push_cfg" => {
                let cfg = lock_state().cfg.clone();
                if cfg.base_url.trim().is_empty() {
                    set_status(StatusTone::Error, "请先填写 Base URL，例如 https://api.openai.com");
                    return String::new();
                }
                if cfg.model.trim().is_empty() {
                    set_status(StatusTone::Error, "请先填写模型名称，例如 gpt-4o-mini");
                    return String::new();
                }
                match ensure_band_app_ready().await {
                    Ok(addr) => {
                        begin_handshake(addr, "push");
                    }
                    Err(e) => set_status(StatusTone::Error, e),
                }
            }
            "pull_cfg" => match ensure_band_app_ready().await {
                Ok(addr) => {
                    begin_handshake(addr, "pull");
                }
                Err(e) => set_status(StatusTone::Error, e),
            },
            _ => {}
        },
        _ => {}
    }
    String::new()
}

fn is_config_input(event_id: &str) -> bool {
    matches!(event_id, "in_base" | "in_key" | "in_model" | "in_prompt")
}

const HS_POLL_MS: u64 = 600;
const HS_MAX_TRIES: u32 = 50;

fn new_session() -> String {
    let ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("hs{}", ms)
}

/// 启动后先等应用 JS 初始化，再注册互联并持续 ping，直到收到 hs_pong。
/// AstroBox 的互联注册必须发生在快应用启动之后，否则消息会静默丢弃。
fn begin_handshake(addr: String, op: &str) {
    {
        let mut st = lock_state();
        st.device_addr = Some(addr);
        st.pending_op = Some(op.to_string());
        st.hs_session = new_session();
        st.hs_tries = 0;
        st.awaiting_ack = false;
    }
    set_status(StatusTone::Info, "正在连接手环应用，准备同步配置…");
    timer::set_timeout(900, "hs_tick");
}

async fn hs_tick() {
    let mut timed_out = false;
    let (addr, session, tries, registered) = {
        let mut st = lock_state();
        if st.pending_op.is_none() {
            return;
        }
        if st.hs_tries >= HS_MAX_TRIES {
            st.pending_op = None;
            timed_out = true;
            (String::new(), String::new(), 0, false)
        } else {
            st.hs_tries += 1;
            let addr = st.device_addr.clone().unwrap_or_default();
            let registered = st.listener_addr.as_deref() == Some(addr.as_str());
            (addr, st.hs_session.clone(), st.hs_tries, registered)
        }
    };

    if timed_out {
        set_status(
            StatusTone::Error,
            "无法与手环快应用建立通信，请确认手环亮屏、应用已打开后重试",
        );
        return;
    }
    if addr.is_empty() {
        lock_state().pending_op = None;
        set_status(StatusTone::Error, "手环连接已断开");
        return;
    }

    if !registered {
        match register::register_interconnect_recv(addr.clone(), BAND_PKG_NAME.to_string()).await {
            Ok(_) => {
                lock_state().listener_addr = Some(addr.clone());
            }
            Err(e) => {
                if tries == 1 {
                    set_status(StatusTone::Error, format!("注册互联通道失败: {e}"));
                }
                timer::set_timeout(HS_POLL_MS, "hs_tick");
                return;
            }
        }
    }

    let ping = protocol::msg_hs_ping(&session);
    let ping_err = interconnect::send_qaic_message(addr.clone(), BAND_PKG_NAME.into(), ping)
        .await
        .err();
    // 兼容尚未更新到 1.1.1 的旧手环包：它不认识 hs_ping，但仍会回 ai_pong。
    let old_err = interconnect::send_qaic_message(addr, BAND_PKG_NAME.into(), protocol::msg_ping())
        .await
        .err();

    if let (Some(e1), Some(e2)) = (&ping_err, &old_err) {
        if tries == 1 {
            set_status(StatusTone::Error, format!("消息下发失败: {e1} / {e2}"));
        }
    } else if tries % 3 == 1 {
        set_status(
            StatusTone::Info,
            format!("正在等待手环应用响应（{}/{}）…", tries, HS_MAX_TRIES),
        );
    }
    timer::set_timeout(HS_POLL_MS, "hs_tick");
}

/// 收到手环的 hs_pong：通道已就绪，执行挂起的推送/读取。
async fn on_channel_ready(session: &str) {
    let (pending, addr, cfg, expected) = {
        let st = lock_state();
        (
            st.pending_op.clone(),
            st.device_addr.clone(),
            st.cfg.clone(),
            st.hs_session.clone(),
        )
    };
    if pending.is_none() {
        return;
    }
    if !session.is_empty() && !expected.is_empty() && session != expected {
        return;
    }

    let Some(addr) = addr else {
        lock_state().pending_op = None;
        set_status(StatusTone::Error, "手环连接已断开");
        return;
    };

    match pending.as_deref() {
        Some("push") => {
            let msg = protocol::msg_config_push(&cfg);
            {
                let mut st = lock_state();
                st.pending_op = None;
                st.awaiting_ack = true;
            }
            match interconnect::send_qaic_message(addr, BAND_PKG_NAME.into(), msg).await {
                Ok(_) => {
                    set_status(StatusTone::Info, "通道已建立，配置已发出，等待手环确认…");
                    timer::set_timeout(6000, "ack_timeout");
                }
                Err(e) => {
                    lock_state().awaiting_ack = false;
                    set_status(StatusTone::Error, format!("推送失败: {e}"));
                }
            }
        }
        Some("pull") => {
            {
                lock_state().pending_op = None;
            }
            let msg = protocol::msg_config_pull();
            match interconnect::send_qaic_message(addr, BAND_PKG_NAME.into(), msg).await {
                Ok(_) => {
                    set_status(StatusTone::Info, "通道已建立，正在读取手环配置…");
                    timer::set_timeout(6000, "pull_timeout");
                }
                Err(e) => set_status(StatusTone::Error, format!("读取失败: {e}")),
            }
        }
        _ => {}
    }
}

/// 宿主 v4 把定时器 payload 包在 JSON 信封里，例如
/// `{"kind":"timeout","payload":"hs_tick","timerId":1}`，必须先解开。
fn unwrap_timer_payload(raw: &str) -> String {
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
        if let Some(s) = v.get("payload").and_then(|x| x.as_str()) {
            return s.to_string();
        }
        if let Some(s) = v.as_str() {
            return s.to_string();
        }
    }
    raw.to_string()
}

pub async fn handle_timer_event(payload: &str) {
    let payload = unwrap_timer_payload(payload);
    if let Some(generation) = payload.strip_prefix("form_blur:").and_then(|value| value.parse::<u64>().ok()) {
        let refresh = {
            let mut st = lock_state();
            if st.focus_generation != generation {
                return;
            }
            st.focused_field = None;
            st.render_pending
        };
        if refresh {
            redraw();
        }
        return;
    }
    match payload.as_str() {
        "hs_tick" => {
            hs_tick().await;
            return;
        }
        _ => {}
    }
    match payload.as_str() {
        "do_push" => {
            let (addr, msg) = {
                let st = lock_state();
                (st.device_addr.clone(), protocol::msg_config_push(&st.cfg))
            };
            if let Some(addr) = addr {
                match interconnect::send_qaic_message(addr, BAND_PKG_NAME.into(), msg).await {
                    Ok(_) => {
                        set_status(StatusTone::Info, "配置已发出，等待手环确认…");
                        timer::set_timeout(6000, "ack_timeout");
                    }
                    Err(e) => {
                        lock_state().awaiting_ack = false;
                        set_status(StatusTone::Error, format!("推送失败: {e}"));
                    }
                }
            } else {
                lock_state().awaiting_ack = false;
                set_status(StatusTone::Error, "手环连接已断开");
            }
        }
        "do_pull" => {
            let addr = lock_state().device_addr.clone();
            if let Some(addr) = addr {
                let _ = interconnect::send_qaic_message(
                    addr,
                    BAND_PKG_NAME.into(),
                    protocol::msg_config_pull(),
                )
                .await;
                timer::set_timeout(6000, "pull_timeout");
            }
        }
        "ack_timeout" => {
            let mut st = lock_state();
            if st.awaiting_ack {
                st.awaiting_ack = false;
                drop(st);
                set_status(
                    StatusTone::Error,
                    "手环未确认，请确认手环已亮屏且「腕上AI」已安装并更新到 1.1.1",
                );
            }
        }
        "pull_timeout" => {
            let st = lock_state();
            let still_info = matches!(st.status, Some((StatusTone::Info, _)));
            drop(st);
            if still_info {
                set_status(StatusTone::Error, "读取超时，请确认手环已亮屏，且「腕上AI」已更新到 1.1.1");
            }
        }
        _ => {}
    }
}

pub async fn handle_interconnect_message(payload: &str) {
    let Some(ev) = protocol::decode_band_event(payload) else {
        return;
    };
    eprintln!("[腕上AI] interconnect recv: {}", protocol::summarize_event_for_log(payload));
    match ev {
        BandEvent::Config(cfg) => {
            {
                let mut st = lock_state();
                st.cfg = cfg;
            }
            set_status(StatusTone::Success, "已读取手环上的配置");
        }
        BandEvent::Ack { ok, message, version_name } => {
            {
                let mut st = lock_state();
                st.awaiting_ack = false;
                if !version_name.is_empty() {
                    st.app_version_name = version_name;
                }
            }
            if ok {
                set_status(StatusTone::Success, format!("推送成功：{}", if message.is_empty() { "手环已保存".to_string() } else { message }));
            } else {
                set_status(StatusTone::Error, format!("手环拒绝保存：{message}"));
            }
        }
        BandEvent::Pong { version_name, version_code } => {
            let has_pending = lock_state().pending_op.is_some();
            if has_pending {
                on_channel_ready("").await;
            }
            {
                let mut st = lock_state();
                if !version_name.is_empty() {
                    st.app_version_name = version_name;
                } else if version_code > 0 {
                    st.app_version_name = format!("v{}", version_code);
                }
            }
            redraw();
        }
        BandEvent::HsPong { session } => {
            on_channel_ready(&session).await;
        }
        BandEvent::AppHello { version_name, version_code } => {
            let (has_pending, version_changed) = {
                let mut st = lock_state();
                if let Ok(envelope) = serde_json::from_str::<serde_json::Value>(payload) {
                    if let Some(addr) = envelope["addr"].as_str() {
                        st.last_app_hello = Some((addr.to_owned(), Instant::now()));
                    }
                }
                let version = if !version_name.is_empty() {
                    version_name
                } else if version_code > 0 {
                    format!("v{}", version_code)
                } else {
                    st.app_version_name.clone()
                };
                let changed = st.app_version_name != version;
                st.app_version_name = version;
                (st.pending_op.is_some(), changed)
            };
            // 应用主动报到即可视为通道已就绪，不再依赖下行 ping 是否送达。
            if has_pending {
                on_channel_ready("").await;
            } else if version_changed {
                redraw();
            }
        }
        BandEvent::Error { message } => {
            set_status(StatusTone::Error, message);
        }
    }
}

fn md3_text(s: &str, size: u32, color: &str) -> ui::Element {
    ui::Element::new(ui::ElementType::P, Some(s))
        .size(size)
        .text_color(color)
        .prop("style", "margin:0; overflow-wrap:anywhere")
}

fn md3_btn(label: &str, event: &str, bg: &str, fg: &str, enabled: bool) -> ui::Element {
    let mut el = ui::Element::new(ui::ElementType::Button, None)
        .without_default_styles()
        .radius(999)
        .min_height(38)
        .padding_left(16)
        .padding_right(16)
        .padding_top(8)
        .padding_bottom(8)
        .bg(bg)
        .text_color(fg)
        .flex()
        .align_center()
        .justify_center()
        .child(ui::Element::new(ui::ElementType::P, Some(label)).size(13).text_color(fg));
    if enabled {
        el = el.on(ui::Event::Click, event);
    } else {
        el = el.disabled().opacity(0.4);
    }
    el
}

fn md3_card() -> ui::Element {
    ui::Element::new(ui::ElementType::Div, None)
        .flex()
        .flex_direction(ui::FlexDirection::Column)
        .width_full()
        .bg("#1E1D24")
        .radius(20)
        .border(1, "#49454F")
        .padding(14)
        .gap(10)
}

fn md3_input(event: &str, value: &str, placeholder: &str) -> ui::Element {
    ui::Element::new(ui::ElementType::Input, None)
        .width_full()
        .height(42)
        .bg("#292731")
        .radius(12)
        .border(1, "#49454F")
        .padding_left(12)
        .padding_right(12)
        .padding_top(10)
        .padding_bottom(10)
        .text_color("#E6E1E5")
        .size(14)
        .prop("defaultValue", value)
        .prop("placeholder", placeholder)
        .on(ui::Event::Input, event)
        .on(ui::Event::Focus, event)
        .on(ui::Event::Blur, event)
}

fn md3_textarea(event: &str, value: &str, placeholder: &str) -> ui::Element {
    ui::Element::new(ui::ElementType::Textarea, None)
        .width_full()
        .min_height(88)
        .bg("#292731")
        .radius(12)
        .border(1, "#49454F")
        .padding(10)
        .text_color("#E6E1E5")
        .size(13)
        .prop("defaultValue", value)
        .prop("placeholder", placeholder)
        .prop("rows", "3")
        .on(ui::Event::Input, event)
        .on(ui::Event::Focus, event)
        .on(ui::Event::Blur, event)
}

fn md3_mini_btn(label: &str, event: &str) -> ui::Element {
    ui::Element::new(ui::ElementType::Button, None)
        .without_default_styles()
        .min_height(30)
        .padding_left(10)
        .padding_right(10)
        .padding_top(4)
        .padding_bottom(4)
        .bg("#4A4458")
        .radius(999)
        .flex()
        .align_center()
        .justify_center()
        .child(ui::Element::new(ui::ElementType::P, Some(label)).size(12).text_color("#E8DEF8"))
        .on(ui::Event::Click, event)
}

fn mask_secret(value: &str) -> String {
    let k = value.trim();
    if k.is_empty() {
        return "（未填写）".to_string();
    }
    let chars: Vec<char> = k.chars().collect();
    if chars.len() <= 8 {
        return format!("{}…", chars[..2.min(chars.len())].iter().collect::<String>());
    }
    let head: String = chars[..5].iter().collect();
    let tail: String = chars[chars.len() - 4..].iter().collect();
    format!("{head}…{tail}")
}

fn current_line(value: &str, secret: bool) -> ui::Element {
    let shown = if secret {
        mask_secret(value)
    } else if value.trim().is_empty() {
        "（空）".to_string()
    } else {
        let chars: Vec<char> = value.chars().collect();
        if chars.len() > 48 {
            format!("{}…", chars[..48].iter().collect::<String>())
        } else {
            value.to_string()
        }
    };
    md3_text(&format!("当前：{shown}"), 11, "#938F99")
}

fn action_row(paste_event: &str, clear_event: &str) -> ui::Element {
    ui::Element::new(ui::ElementType::Div, None)
        .flex()
        .flex_direction(ui::FlexDirection::Row)
        .gap(8)
        .child(md3_mini_btn("从剪贴板粘贴", paste_event))
        .child(md3_mini_btn("清空", clear_event))
}

fn text_field(
    label: &str,
    hint: &str,
    control: ui::Element,
    paste_event: &str,
    clear_event: &str,
    value: &str,
    secret: bool,
) -> ui::Element {
    field(label, hint, control)
        .child(current_line(value, secret))
        .child(action_row(paste_event, clear_event))
}

fn field(label: &str, hint: &str, control: ui::Element) -> ui::Element {
    let mut el = ui::Element::new(ui::ElementType::Div, None)
        .flex()
        .flex_direction(ui::FlexDirection::Column)
        .width_full()
        .gap(6)
        .child(md3_text(label, 12, "#CAC4D0"))
        .child(control);
    if !hint.is_empty() {
        el = el.child(md3_text(hint, 11, "#938F99"));
    }
    el
}

fn redraw() {
    let tree = {
        let mut st = lock_state();
        let Some(root_id) = st.root_id.clone() else { return; };
        if st.focused_field.is_some() {
            st.render_pending = true;
            return;
        }
        st.render_pending = false;

        let mut root = ui::Element::new(ui::ElementType::Div, None)
            .flex()
            .flex_direction(ui::FlexDirection::Column)
            .width_full()
            .padding(16)
            .gap(12);

        // 顶部标题
        root = root.child(
            ui::Element::new(ui::ElementType::Div, None)
                .flex()
                .flex_direction(ui::FlexDirection::Column)
                .gap(2)
                .child(md3_text("腕上AI伴侣", 22, "#E6E1E5"))
                .child(md3_text("小米手环 · 配置推送与设备管理", 12, "#938F99")),
        );

        // 状态条
        if let Some((tone, text)) = &st.status {
            let (bg, fg) = match tone {
                StatusTone::Success => ("rgba(48,209,88,0.16)", "#A6F4C5"),
                StatusTone::Error => ("#601410", "#F9DEDC"),
                StatusTone::Info => ("#4F378B", "#EADDFF"),
            };
            root = root.child(
                ui::Element::new(ui::ElementType::Div, None)
                    .width_full()
                    .bg(bg)
                    .radius(14)
                    .padding(12)
                    .on(ui::Event::Click, "dismiss_status")
                    .child(md3_text(text, 13, fg)),
            );
        }

        // 设备状态卡片
        let conn_desc = if st.device_addr.is_some() {
            if st.app_installed {
                let ver = if st.app_version_name.is_empty() {
                    "已安装".to_string()
                } else {
                    format!("已安装 {}", st.app_version_name)
                };
                format!("{} · 腕上AI {}", st.device_name, ver)
            } else {
                format!("{} · 未安装「腕上AI」快应用", st.device_name)
            }
        } else {
            "未检测到已连接的手环（请先在 AstroBox 中连接小米手环）".to_string()
        };
        let mut conn_card = md3_card().child(
            ui::Element::new(ui::ElementType::Div, None)
                .flex()
                .flex_direction(ui::FlexDirection::Row)
                .align_center()
                .gap(8)
                .child(md3_text(&conn_desc, 13, "#CAC4D0").flex_grow(1.0))
                .child(md3_btn("刷新", "refresh_conn", "#4A4458", "#E8DEF8", true)),
        );
        if !st.app_installed {
            conn_card = conn_card.child(md3_text(
                "首次使用：请先安装腕上AI 的 .rpk，再回到本插件推送配置。",
                12,
                "#938F99",
            ));
        }
        root = root.child(conn_card);

        // 端点选择
        let ep = st.cfg.endpoint.as_str();
        let seg = ui::Element::new(ui::ElementType::Div, None)
            .flex()
            .flex_direction(ui::FlexDirection::Row)
            .width_full()
            .bg("#1E1D24")
            .radius(999)
            .padding(4)
            .gap(4)
            .child(
                md3_btn(
                    "OpenAI Chat",
                    "ep_openai",
                    if ep == "openai" { "#4F378B" } else { "transparent" },
                    if ep == "openai" { "#EADDFF" } else { "#CAC4D0" },
                    true,
                )
                .flex_grow(1.0),
            )
            .child(
                md3_btn(
                    "OpenAI Responses",
                    "ep_responses",
                    if ep == "responses" { "#4F378B" } else { "transparent" },
                    if ep == "responses" { "#EADDFF" } else { "#CAC4D0" },
                    true,
                )
                .flex_grow(1.0),
            );
        root = root.child(
            md3_card()
                .child(md3_text("接口端点", 16, "#E6E1E5"))
                .child(md3_text(
                    "Chat 走 /chat/completions，Responses 走 /responses，按你的服务商选择。",
                    12,
                    "#938F99",
                ))
                .child(seg),
        );

        // 配置表单
        let form = md3_card()
            .child(md3_text("连接配置", 16, "#E6E1E5"))
            .child(text_field(
                "Base URL",
                "填 API 地址即可（以 /v1 开头），程序会自动补全；不带版本号会自动加 /v1。",
                md3_input("in_base", &st.cfg.base_url, "https://api.openai.com"),
                "paste_base",
                "clear_base",
                &st.cfg.base_url,
                false,
            ))
            .child(text_field(
                "API Key",
                "只保存在手环本机设置中，插件不会上传到任何第三方，也不会写入日志。",
                md3_input("in_key", &st.cfg.api_key, "sk-..."),
                "paste_key",
                "clear_key",
                &st.cfg.api_key,
                true,
            ))
            .child(text_field(
                "模型名称",
                "例如 gpt-4o-mini、gpt-5、deepseek-chat。",
                md3_input("in_model", &st.cfg.model, "gpt-4o-mini"),
                "paste_model",
                "clear_model",
                &st.cfg.model,
                false,
            ))
            .child(text_field(
                "系统提示词",
                "会放在每条对话之前；留空表示不使用。",
                md3_textarea("in_prompt", &st.cfg.system_prompt, "你是一个简洁、友好的中文助手。"),
                "paste_prompt",
                "clear_prompt",
                &st.cfg.system_prompt,
                false,
            ));
        root = root.child(form);

        // 操作按钮
        root = root.child(
            ui::Element::new(ui::ElementType::Div, None)
                .flex()
                .flex_direction(ui::FlexDirection::Row)
                .width_full()
                .gap(10)
                .child(md3_btn("读取手环配置", "pull_cfg", "#4A4458", "#E8DEF8", st.app_installed && st.device_addr.is_some()).flex_grow(1.0))
                .child(md3_btn("推送到手环", "push_cfg", "#D0BCFF", "#381E72", st.device_addr.is_some()).flex_grow(1.0)),
        );

        // 说明
        root = root.child(
            md3_card()
                .child(md3_text("说明", 15, "#E6E1E5"))
                .child(md3_text(
                    "· 推送会覆盖手环上的接口配置。\n· 重新打开本插件后，可点「读取手环配置」回填。\n· 腕上AI伴侣负责同步配置，手环通过 FetchBridge 联网。",
                    12,
                    "#938F99",
                ))
                .child(md3_text("手环端 v1.0.1 · 作者 LiYH · 仅供测试使用", 11, "#938F99")),
        );

        (root_id, root)
    };

    ui::render(&tree.0, tree.1);
}



