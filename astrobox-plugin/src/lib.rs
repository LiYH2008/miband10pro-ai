//! 腕上AI伴侣 — AstroBox V2 插件 (API Level 4 / wasi_version 3)。
//! 负责把 OpenAI 端点配置推送到小米手环上的「腕上AI」快应用。
//!
//! 日志规范（审核要求）：本插件不把互联报文原文写进日志。
//! 需要记录时只能用 `protocol::summarize_event_for_log`（只输出类型与长度）
//! 或 `protocol::redact_secrets`（键名与 sk- 密钥全部掩码）。

#[cfg(target_arch = "wasm32")]
wit_bindgen::generate!({
    path: "wit",
    world: "psys-world-v4",
    generate_all,
});

pub mod protocol;

#[cfg(target_arch = "wasm32")]
pub mod ui;

#[cfg(target_arch = "wasm32")]
mod guest;

#[cfg(target_arch = "wasm32")]
pub use guest::MyPlugin;

#[cfg(target_arch = "wasm32")]
export!(MyPlugin);
