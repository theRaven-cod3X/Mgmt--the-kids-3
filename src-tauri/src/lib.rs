//! The app shell for Violent Night. The game itself is the web game in `public/`, carried inside the app,
//! so it starts instantly and plays offline; it talks to https://gameoflife.digital/api like the website does.
//! The shell adds one thing the web cannot: links out of the game open in the phone's browser (the opener plugin).
//! It asks for no other permission: no files, no camera, no location. See capabilities/default.json.

/// Starts the app. On Android this is the entry point the system calls.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("Violent Night could not start");
}
