//! Host-only integration tests exercise the actual guest entry points.
use serde_json::{Value, json};
use std::sync::Mutex;
static OUT: Mutex<Vec<Value>> = Mutex::new(Vec::new());
static TIMERS: Mutex<Vec<String>> = Mutex::new(Vec::new());
pub mod astrobox {
    pub mod psys_host_v4 {
        pub mod device {
            pub struct Dev {
                pub name: String,
                pub addr: String,
            }
            pub async fn get_connected_device_list() -> Vec<Dev> {
                vec![Dev {
                    name: "band".into(),
                    addr: "local".into(),
                }]
            }
        }
        pub mod thirdpartyapp {
            pub struct App {
                pub package_name: String,
            }
            pub async fn get_thirdparty_app_list(_: String) -> Result<Vec<App>, String> {
                Ok(vec![App {
                    package_name: "com.liyh.aichat".into(),
                }])
            }
            pub async fn launch_qa(_: String, _: App, page: String) -> Result<(), String> {
                assert_eq!(page, "pages/chat");
                Ok(())
            }
        }
        pub mod clipboard {
            pub async fn read_text() -> Result<String, String> {
                Ok("mock-secret".into())
            }
        }
        pub mod timer {
            pub fn set_timeout(_: u64, t: &str) -> u64 {
                crate::mock::TIMERS.lock().unwrap().push(t.into());
                1
            }
        }
        pub mod interconnect {
            pub async fn send_qaic_message(
                addr: String,
                pkg: String,
                msg: String,
            ) -> Result<(), String> {
                assert_eq!(addr, "local");
                assert_eq!(pkg, "com.liyh.aichat");
                crate::mock::OUT
                    .lock()
                    .unwrap()
                    .push(serde_json::from_str(&msg).unwrap());
                Ok(())
            }
        }
    }
    pub mod psys_web_v5 {
        pub mod host {
            pub fn emit(topic: &str, data: &str) -> Result<(), String> {
                assert_eq!(topic, "status");
                assert!(!data.contains("mock-secret"));
                Ok(())
            }
        }
        pub mod register {
            pub async fn register_interconnect_recv(_: String, _: String) -> Result<(), String> {
                Ok(())
            }
        }
    }
}
pub mod exports {
    pub mod astrobox {
        pub mod psys_web_v5 {
            pub mod backend {
                pub enum EventType {
                    Timer,
                    InterconnectMessage,
                    DeviceAction,
                    Other,
                }
                pub trait Guest {
                    async fn on_load() -> Result<(), String>;
                    async fn on_event(kind: EventType, payload: String);
                    async fn on_web_request(
                        method: String,
                        payload: String,
                    ) -> Result<String, String>;
                }
            }
        }
    }
}
use crate::guest::MyPlugin;
use exports::astrobox::psys_web_v5::backend::{EventType, Guest};
fn run<T>(f: impl Future<Output = T>) -> T {
    let mut cx = std::task::Context::from_waker(std::task::Waker::noop());
    match std::pin::pin!(f).poll(&mut cx) {
        std::task::Poll::Ready(value) => value,
        _ => panic!("mock unexpectedly pending"),
    }
}
fn req(method: &str, data: Value) -> Value {
    serde_json::from_str(&run(MyPlugin::on_web_request(method.into(), data.to_string())).unwrap())
        .unwrap()
}
fn fire(token: &str) {
    assert!(TIMERS.lock().unwrap().iter().any(|s| s == token));
    run(MyPlugin::on_event(
        EventType::Timer,
        json!({"payload":token,"kind":"timeout"}).to_string(),
    ))
}
fn band(data: Value) {
    run(MyPlugin::on_event(
        EventType::InterconnectMessage,
        json!({"addr":"local","pkgName":"com.liyh.aichat","payloadText":data.to_string()})
            .to_string(),
    ))
}
#[test]
fn v5_roundtrip() {
    run(MyPlugin::on_load()).unwrap();
    run(MyPlugin::on_event(EventType::Other, String::new()));
    run(MyPlugin::on_event(EventType::DeviceAction, String::new()));
    let state = req("refresh", Value::Null);
    assert_eq!(state["deviceId"], 1);
    let cfg =
        json!({"baseUrl":"https://example.com","apiKey":"mock-secret","model":"test","deviceId":1});
    assert_eq!(req("push", cfg.clone())["sync"]["busy"], true);
    fire("open:1");
    fire("tick:1");
    assert_eq!(OUT.lock().unwrap()[0]["type"], "hs_ping");
    band(json!({"type":"hs_pong","session":"hs1"}));
    band(json!({"type":"ai_pong"}));
    fire("tick:1");
    assert_eq!(OUT.lock().unwrap().len(), 2);
    assert_eq!(OUT.lock().unwrap()[1]["config"]["apiKey"], "mock-secret");
    band(json!({"type":"ai_config_ack","ok":true}));
    assert_eq!(req("status", Value::Null)["sync"]["tone"], "success");
    req("pull", cfg.clone());
    fire("open:2");
    fire("tick:2");
    fire("reply:1");
    band(json!({"type":"hs_pong","session":"hs2"}));
    assert_eq!(
        OUT.lock().unwrap().last().unwrap()["type"],
        "ai_config_pull"
    );
    band(json!({"type":"ai_config","config":cfg.clone()}));
    assert_eq!(req("result", json!(2))["apiKey"], "mock-secret");
    assert!(run(MyPlugin::on_web_request("result".into(), "2".into())).is_err());
    req("pull", cfg);
    fire("deadline:3");
    fire("open:3");
    assert_eq!(req("status", Value::Null)["sync"]["tone"], "error");
}
