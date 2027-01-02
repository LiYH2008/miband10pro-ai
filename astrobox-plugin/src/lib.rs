#[cfg(target_arch = "wasm32")]
wit_bindgen::generate!({
    path: "wit",
    world: "psys-world-v5",
    generate_all,
});

pub mod protocol;
mod sync;
#[cfg(all(test,not(target_arch="wasm32")))]
mod mock;
#[cfg(all(test,not(target_arch="wasm32")))]
use mock::{astrobox,exports};


#[cfg(any(test,target_arch = "wasm32"))]
mod guest;

#[cfg(target_arch = "wasm32")]
use guest::MyPlugin;

#[cfg(target_arch = "wasm32")]
export!(MyPlugin);
