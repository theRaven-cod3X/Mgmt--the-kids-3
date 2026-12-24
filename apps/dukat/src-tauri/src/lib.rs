//! The desktop app's own API. The window (SvelteKit) calls the commands below and nothing else. They reach two
//! programs: `dukat-wallet`, which holds the keys and speaks to the chain, and `dukat-laptop`, which runs the node as a
//! service of this user. Secret words and passphrases pass through on their way to `dukat-wallet`; nothing here keeps
//! them, logs them or puts them in an error.
#![forbid(unsafe_code)]

mod node;
mod parts;
mod wallet;

use serde_json::Value;
use tauri::{Manager, State};

use node::{Backup, Node, Status, Task};
use wallet::{Ask, Wallet};

/// Asks `dukat-wallet`. `Ask` lists everything it can be asked.
#[tauri::command]
async fn wallet(ask: Ask, with: Option<Value>, wallet: State<'_, Wallet>) -> Result<Value, String> {
    wallet.ask(ask, with.unwrap_or_else(|| Value::Object(Default::default()))).await
}

#[tauri::command]
async fn node_status(node: State<'_, Node>) -> Result<Status, String> {
    Ok(node.status().await)
}

/// Does one thing with the node and gives what `dukat-laptop` said.
#[tauri::command]
async fn node_do(task: Task, node: State<'_, Node>) -> Result<String, String> {
    node.run(task).await
}

#[tauri::command]
async fn node_logs(node: State<'_, Node>) -> Result<String, String> {
    node.logs().await
}

#[tauri::command]
async fn node_backups(node: State<'_, Node>) -> Result<Vec<Backup>, String> {
    Ok(node.backups().await)
}

/// The private addresses other computers of the same network could reach this one at.
#[tauri::command]
async fn addresses(node: State<'_, Node>) -> Result<Vec<String>, String> {
    node.addresses().await
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let parts = parts::find(app.path().resource_dir().ok())?;
            let home = app.path().home_dir()?;
            let downloads = app.path().download_dir().unwrap_or_else(|_| home.clone());
            app.manage(Wallet::new(parts.join(parts::WALLET)));
            app.manage(Node::new(parts.join(parts::SCRIPT), home, downloads));
            Ok(())
        })
        // The window waits for a change of the node to end, so none is cut off in the middle.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<Node>().is_busy() {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![wallet, node_status, node_do, node_logs, node_backups, addresses])
        .run(tauri::generate_context!())
        .expect("the window could not open");
}
