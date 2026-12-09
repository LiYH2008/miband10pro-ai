use crate::astrobox::psys_host_v4::ui as ui_event;
use crate::exports::astrobox::psys_plugin_v4::{event, lifecycle};

pub struct MyPlugin;

impl lifecycle::Guest for MyPlugin {
    async fn on_load() {}
}

impl event::Guest for MyPlugin {
    async fn on_event(event_type: event::EventType, event_payload: String) -> String {
        match event_type {
            event::EventType::InterconnectMessage => {
                crate::ui::handle_interconnect_message(&event_payload).await;
            }
            event::EventType::Timer => {
                crate::ui::handle_timer_event(&event_payload).await;
            }
            event::EventType::DeviceAction => {
                crate::ui::refresh_connection().await;
            }
            _ => {}
        }
        String::new()
    }

    async fn on_ui_event(
        event_id: String,
        event_type: ui_event::Event,
        event_payload: String,
    ) -> String {
        crate::ui::handle_ui_event(event_type, &event_id, &event_payload).await
    }

    async fn on_ui_render(element_id: String) {
        crate::ui::render_root(&element_id).await;
    }

    async fn on_card_render(_card_id: String) {}
}
