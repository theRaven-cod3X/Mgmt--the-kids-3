//! The programs that come with the app, and how to start them.

use std::{
    path::{Path, PathBuf},
    sync::OnceLock,
};

use tokio::process::Command;

#[cfg(not(any(windows, target_os = "android")))]
pub const WALLET: &str = "bin/dukat-wallet";
#[cfg(windows)]
pub const WALLET: &str = "bin/dukat-wallet.exe";
#[cfg(not(any(windows, target_os = "android")))]
pub const NET: &str = "bin/dukat-net";
#[cfg(windows)]
pub const NET: &str = "bin/dukat-net.exe";
// Android runs a program only from the folder of an app's libraries, and keeps only files with such names there.
#[cfg(target_os = "android")]
pub const WALLET: &str = "libdukat_wallet.so";
#[cfg(target_os = "android")]
pub const NET: &str = "libdukat_net.so";
/// Runs a node, which only Linux can for now.
pub const SCRIPT: &str = "deploy/dukat-laptop.sh";

/// Finds the folder with the parts: where a package puts it, or beside the program.
pub fn find(resources: Option<PathBuf>) -> Result<PathBuf, String> {
    let beside = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf));
    let near = beside.as_ref().map(|d| d.join("../lib/Dukat"));
    [resources, near, beside, libraries()]
        .into_iter()
        .flatten()
        .find(|d| (d.join(SCRIPT).is_file() || cfg!(not(target_os = "linux"))) && d.join(WALLET).is_file())
        .ok_or_else(|| "a part of the app is missing. Install it again".into())
}

/// Where Android has put this app's libraries: the folder that this one was loaded from.
fn libraries() -> Option<PathBuf> {
    if cfg!(not(target_os = "android")) {
        return None;
    }
    let maps = std::fs::read_to_string("/proc/self/maps").ok()?;
    let own = maps.lines().find_map(|l| l.split_once('/').map(|(_, path)| path).filter(|path| path.ends_with("/libdukat_desktop.so")))?;
    Path::new("/").join(own).parent().map(Path::to_path_buf)
}

static HOME: OnceLock<PathBuf> = OnceLock::new();

/// Where the programs keep what is theirs. Android names no such folder by itself.
pub fn live_in(home: &Path) {
    let _ = HOME.set(home.into());
}

/// Starts a program of this computer. An AppImage points these variables at its own libraries, which would break it.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(program);
    if std::env::var_os("APPDIR").is_some() {
        for name in ["LD_LIBRARY_PATH", "LD_PRELOAD", "PYTHONHOME", "PYTHONPATH", "PERLLIB", "GIO_MODULE_DIR", "GSETTINGS_SCHEMA_DIR", "XDG_DATA_DIRS"] {
            c.env_remove(name);
        }
    }
    if let (true, Some(home)) = (cfg!(target_os = "android"), HOME.get()) {
        c.env("HOME", home);
    }
    // Without this, every program would open a black window of its own.
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    c
}
