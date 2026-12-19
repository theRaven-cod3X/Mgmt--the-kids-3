//! The app shell for PIP the Bot LLM. The game itself is the web game in `public/`, carried inside the app,
//! so it starts instantly and plays offline; it talks to https://gameoflife.digital/api like the website does.
//! The shell adds two things the web cannot: links out of the game open in the phone's browser (the opener plugin),
//! and the App Link https://gameoflife.digital/app/return opens the app (the deep-link plugin). Signing in uses both:
//! Google does not let its sign-in run inside an app, so the game opens the website's sign-in page in the browser and
//! the player comes back through that link (public/app-bridge.js, server/app-link.js).
//! It asks for no other permission: no files, no camera, no location. See capabilities/default.json.

/// Starts the app. On Android this is the entry point the system calls.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .run(tauri::generate_context!())
        .expect("PIP the Bot LLM could not start");
}
