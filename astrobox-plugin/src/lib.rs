//! 腕上AI 伴侣 — AstroBox V2 插件 (API Level 4 / wasi_version 3)。
//! 负责把 OpenAI 端点配置推送到小米手环10 Pro 上的「腕上AI」快应用。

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
