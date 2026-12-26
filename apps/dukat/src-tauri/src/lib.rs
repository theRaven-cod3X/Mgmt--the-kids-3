//! The desktop app's own API. The window (SvelteKit) calls the commands below and nothing else. They reach two
//! programs: `dukat-wallet`, which holds the keys and speaks to the chain, and `dukat-laptop`, which runs the node as a
//! service of this user. Secret words and passphrases pass through on their way to `dukat-wallet`; nothing here keeps
//! them, logs them or puts them in an error. The Game of Life and the lands are worked out here and touch no chain.
// The entry that Tauri writes for a phone is unsafe. Nothing written here is.
#![cfg_attr(not(mobile), forbid(unsafe_code))]

mod land;
mod life;
mod net;
mod node;
mod page;
mod parts;
mod phone;
mod pipe;
mod practice;
mod program;
#[cfg(target_os = "linux")]
mod stay;
mod wallet;
mod watch;

use std::{
    fs::OpenOptions,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use serde::Serialize;
use serde_json::Value;
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

use net::Net;
use node::{Backup, Block, Made, Making, Node, Status, Task};
use page::Page;
use phone::Phone;
use practice::{Crowd, Practice};
use program::{Alarm, Program};
use wallet::{Ask, Wallet};

/// Asks `dukat-wallet`. `Ask` lists everything it can be asked.
#[tauri::command]
async fn wallet(ask: Ask, with: Option<Value>, wallet: State<'_, Wallet>, net: State<'_, Net>) -> Result<Value, String> {
    wallet
        .ask(
            ask,
            with.unwrap_or_else(|| Value::Object(Default::default())),
            net.node().await.as_deref(),
        )
        .await
}

/// The private way to somebody else's chain, or from invited devices to this one. `Do` lists everything it can be asked.
#[tauri::command]
async fn net(ask: net::Do, with: Option<Value>, net: State<'_, Net>) -> Result<Value, String> {
    net.ask(ask, with.unwrap_or_else(|| Value::Object(Default::default()))).await
}

/// The pages for the owner's own phone, where Keplr signs. dukat-net gives them an address in the private network, and
/// dukat-wallet the pages.
#[tauri::command]
async fn phone_page(open: bool, net: State<'_, Net>, page: State<'_, Page>) -> Result<Value, String> {
    let nothing = || Value::Object(Default::default());
    if !open {
        page.away(None).await?;
        return net.ask(net::Do::PageEnd, nothing()).await;
    }
    let is = net.ask(net::Do::Page, nothing()).await?;
    if let Err(why) = page.away(is["page"].as_str()).await {
        let _ = net.ask(net::Do::PageEnd, nothing()).await;
        return Err(why);
    }
    Ok(is)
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

/// Takes one piece of an invitation as bytes. The header `at` says where in the file it belongs.
#[tauri::command]
async fn node_invitation(request: Request<'_>, node: State<'_, Node>) -> Result<(), String> {
    let at = request.headers().get("at").and_then(|at| at.to_str().ok()?.parse().ok());
    match (request.body(), at) {
        (InvokeBody::Raw(piece), Some(at)) => node.invitation(at, piece).await,
        _ => Err("this is no piece of an invitation".into()),
    }
}

#[tauri::command]
async fn node_logs(node: State<'_, Node>) -> Result<String, String> {
    node.logs().await
}

#[tauri::command]
async fn node_backups(node: State<'_, Node>) -> Result<Vec<Backup>, String> {
    Ok(node.backups().await)
}

/// The newest finished blocks after a known one: who made them, and whether this computer signed them.
#[tauri::command]
async fn node_blocks(after: i64, node: State<'_, Node>) -> Result<Vec<Block>, String> {
    node.blocks(after).await
}

/// The block that is being made now, and the step it is in.
#[tauri::command]
async fn node_making(node: State<'_, Node>) -> Result<Making, String> {
    node.making().await
}

/// The blocks this computer made after a known one. Their fingerprints become fossils (src/lib/fossils.ts).
#[tauri::command]
async fn node_made(after: i64, node: State<'_, Node>) -> Result<Made, String> {
    node.made(after).await
}

/// The private addresses other computers of the same network could reach this one at.
#[tauri::command]
async fn addresses(node: State<'_, Node>) -> Result<Vec<String>, String> {
    node.addresses().await
}

/// The ten made-up members of a practice chain. `work` lets them take part, or stops them.
#[tauri::command]
async fn practice(work: Option<bool>, practice: State<'_, Practice>) -> Result<Crowd, String> {
    practice.crowd(work).await
}

/// Makes them once, and gives their addresses for a new chain.
#[tauri::command]
async fn practice_make(practice: State<'_, Practice>) -> Result<Vec<String>, String> {
    practice.make().await
}

/// The page that shows a phone how the validator is doing. `turn` opens it, makes a new code, or closes it.
#[tauri::command]
async fn phone(turn: Option<phone::Turn>, phone: State<'_, Phone>) -> Result<phone::Look, String> {
    phone.look(turn).await
}

/// Opens the big world in the person's own browser, where Keplr is. The window itself goes nowhere.
#[tauri::command]
async fn world_open(page: State<'_, Page>, net: State<'_, Net>, room: page::Room, planet: u32) -> Result<(), String> {
    page.world(room, planet, net.node().await).await
}

/// The address at which the window itself shows a room of the game.
#[tauri::command]
async fn world_here(page: State<'_, Page>, net: State<'_, Net>, room: page::Room, planet: u32) -> Result<String, String> {
    page.within(room, planet, net.node().await).await
}

/// Whether this package brings the world drawn with Godot.
#[tauri::command]
fn world_drawn(page: State<'_, Page>) -> bool {
    page.is_drawn()
}

#[derive(Serialize)]
struct Version {
    is: String,
    /// Another one was installed while this window was open.
    replaced: bool,
}

#[tauri::command]
fn version(app: AppHandle, program: State<'_, Program>) -> Version {
    Version {
        is: app.package_info().version.to_string(),
        replaced: program.is_replaced(),
    }
}

/// Opens the version that is installed now and closes this one.
#[tauri::command]
fn version_open(
    app: AppHandle,
    program: State<'_, Program>,
    node: State<'_, Node>,
) -> Result<(), String> {
    if node.is_busy() {
        return Err("the node is being changed. Wait until that is done".into());
    }
    #[cfg(target_os = "linux")]
    stay::make_room();
    program.open()?;
    app.exit(0);
    Ok(())
}

/// Says on the desktop that the validator needs somebody.
#[tauri::command]
async fn alarm(about: Alarm, tongue: String) {
    program::tell(about, &tongue).await;
}

/// Looks after the validator also while this app is closed, or no longer.
#[tauri::command]
async fn watch(on: bool, tongue: String, app: AppHandle, program: State<'_, Program>) -> Result<(), String> {
    if !program::is_tongue(&tongue) {
        return Err("this app does not speak that language".into());
    }
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    watch::set(on, &home, program.path(), &tongue).await
}

/// How Dukát behaves in the background, after setting what is given. Only Linux has it, and elsewhere there is nothing.
#[tauri::command(async)]
fn background(stay: Option<bool>, login: Option<bool>, tongue: String, app: AppHandle, program: State<'_, Program>) -> Result<Value, String> {
    if !program::is_tongue(&tongue) {
        return Err("this app does not speak that language".into());
    }
    #[cfg(target_os = "linux")]
    return serde_json::to_value(stay::set(&app, stay, login, &tongue, program.path())?).map_err(|e| e.to_string());
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (stay, login, app, program);
        Ok(Value::Null)
    }
}

/// Ends the app, also when closing the window would only hide it.
#[tauri::command]
fn quit(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    return stay::quit(&app);
    #[cfg(not(target_os = "linux"))]
    {
        app.exit(0);
        Ok(())
    }
}

/// The folder for downloads. The files the window can save go there and nowhere else.
struct Downloads(PathBuf);

/// Writes a new file and never over another one: the second gets a number.
fn save(folder: &Path, stem: &str, ending: &str, text: &str) -> Result<String, String> {
    let failed = |e: std::io::Error| format!("the file could not be saved: {e}");
    for n in 1..1000 {
        let path = folder.join(if n == 1 {
            format!("{stem}.{ending}")
        } else {
            format!("{stem}-{n}.{ending}")
        });
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                return file
                    .write_all(text.as_bytes())
                    .map(|()| path.display().to_string())
                    .map_err(failed)
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
            Err(e) => return Err(failed(e)),
        }
    }
    Err("there are too many files of this name already".into())
}

fn board<'a>(request: &'a Request<'_>) -> Result<(&'a [u8], usize), String> {
    match request.body() {
        InvokeBody::Raw(cells) => Ok((cells, life::side(cells)?)),
        InvokeBody::Json(_) => Err("this is no board".into()),
    }
}

/// A board one generation later. Boards go in and out as bytes, one for each square.
#[tauri::command]
fn life_step(request: Request<'_>) -> Result<Response, String> {
    let (cells, side) = board(&request)?;
    Ok(Response::new(life::step(cells, side)))
}

#[tauri::command]
fn life_save(request: Request<'_>, downloads: State<'_, Downloads>) -> Result<String, String> {
    let (cells, side) = board(&request)?;
    save(&downloads.0, "life", "rle", &life::write(cells, side))
}

/// Opens a pattern that this or another Game of Life program saved.
#[tauri::command]
fn life_open(text: String, least: usize) -> Result<Response, String> {
    life::read(&text, least).map(Response::new)
}

#[tauri::command(async)]
fn land_make(recipe: land::Recipe) -> Result<land::Land, String> {
    land::make(recipe)
}

/// Makes the land again and saves it, so the window never says what is in the file.
#[tauri::command(async)]
fn land_save(recipe: land::Recipe, downloads: State<'_, Downloads>) -> Result<String, String> {
    let land = land::make(recipe)?;
    save(
        &downloads.0,
        &land::stem(&land),
        "json",
        &serde_json::to_string_pretty(&land).map_err(|e| e.to_string())?,
    )
}

/// Saves the piece of a planet that is on the map, as a land of its own.
#[tauri::command(async)]
fn planet_save(piece: land::Piece, downloads: State<'_, Downloads>) -> Result<String, String> {
    let (stem, land) = land::cut(piece)?;
    save(
        &downloads.0,
        &stem,
        "json",
        &serde_json::to_string_pretty(&land).map_err(|e| e.to_string())?,
    )
}

/// What the timer starts (watch.rs): one look at the validator, without a window.
pub fn look() {
    let tongue = std::env::args().nth(2).unwrap_or_default();
    let Some(home) = std::env::var_os("HOME").map(PathBuf::from) else { return };
    tauri::async_runtime::block_on(watch::look(home, &tongue));
}

/// The first word after the program's name that asks for it.
pub const LOOK: &str = watch::FLAG;

/// What the installer starts (stay.rs): a hidden app of this user ends. Says whether none runs any more.
#[cfg(target_os = "linux")]
pub use stay::{leave, LEAVE};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    let hidden = std::env::args().nth(1).as_deref() == Some(stay::HIDDEN);
    #[cfg(target_os = "linux")]
    if stay::is_shown_elsewhere(hidden) {
        return;
    }
    tauri::Builder::default()
        .setup(move |app| {
            let parts = parts::find(app.path().resource_dir().ok())?;
            // On a phone only this app can look into its own folder.
            let home = if cfg!(target_os = "android") { app.path().app_data_dir()? } else { app.path().home_dir()? };
            parts::live_in(&home);
            let downloads = app.path().download_dir().unwrap_or_else(|_| home.clone());
            app.manage(Wallet::new(parts.join(parts::WALLET)));
            app.manage(Page::new(parts.join(parts::WALLET), parts.join("world")));
            app.manage(Practice::new(parts.join(parts::WALLET)));
            app.manage(Phone::new(parts.join(parts::WALLET)));
            app.manage(Program::here());
            app.manage(Net::new(parts.join(parts::NET), home.clone()));
            if app.state::<Net>().is_used() {
                let app = app.handle().clone();
                tauri::async_runtime::spawn(async move { app.state::<Net>().ask(net::Do::Look, Value::Null).await });
            }
            app.manage(Downloads(downloads.clone()));
            #[cfg(target_os = "linux")]
            app.manage(stay::Stay::new(&app.path().app_config_dir()?, &home));
            app.manage(Node::new(parts.join(parts::SCRIPT), home, downloads));
            #[cfg(target_os = "linux")]
            stay::begin(app.handle(), hidden);
            #[cfg(all(desktop, not(target_os = "linux")))]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
            }
            Ok(())
        })
        // The window waits for a change of the node to end, so none is cut off in the middle.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                #[cfg(target_os = "linux")]
                if stay::hides(window.app_handle()) {
                    return api.prevent_close();
                }
                if window.state::<Node>().is_busy() {
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            wallet,
            net,
            phone_page,
            node_status,
            practice,
            practice_make,
            phone,
            node_do,
            node_invitation,
            node_logs,
            node_backups,
            node_blocks,
            node_made,
            node_making,
            addresses,
            world_open,
            world_here,
            world_drawn,
            version,
            version_open,
            alarm,
            watch,
            background,
            quit,
            life_step,
            life_save,
            life_open,
            land_make,
            land_save,
            planet_save
        ])
        .run(tauri::generate_context!())
        .expect("the window could not open");
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_saved_file_never_replaces_another() {
        let folder = tempfile::tempdir().unwrap();
        let first = super::save(folder.path(), "life", "rle", "one").unwrap();
        let second = super::save(folder.path(), "life", "rle", "two").unwrap();
        assert!(first.ends_with("/life.rle") && second.ends_with("/life-2.rle"));
        assert_eq!(std::fs::read_to_string(first).unwrap(), "one");
        assert!(super::save(&folder.path().join("nowhere"), "life", "rle", "").is_err());
    }
}
