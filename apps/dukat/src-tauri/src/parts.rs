//! The programs that come with the app, and how to start them.

use std::path::{Path, PathBuf};

use tokio::process::Command;

#[cfg(not(windows))]
pub const WALLET: &str = "bin/dukat-wallet";
#[cfg(windows)]
pub const WALLET: &str = "bin/dukat-wallet.exe";
#[cfg(not(windows))]
pub const NET: &str = "bin/dukat-net";
#[cfg(windows)]
pub const NET: &str = "bin/dukat-net.exe";
/// Runs a node, which only Linux can for now.
pub const SCRIPT: &str = "deploy/dukat-laptop.sh";

/// Finds the folder with the parts: where a package puts it, or beside the program.
pub fn find(resources: Option<PathBuf>) -> Result<PathBuf, String> {
    let beside = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf));
    let near = beside.as_ref().map(|d| d.join("../lib/Dukat"));
    [resources, near, beside]
        .into_iter()
        .flatten()
        .find(|d| (d.join(SCRIPT).is_file() || cfg!(not(target_os = "linux"))) && d.join(WALLET).is_file())
        .ok_or_else(|| "a part of the app is missing. Install it again".into())
}

/// Starts a program of this computer. An AppImage points these variables at its own libraries, which would break it.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(program);
    if std::env::var_os("APPDIR").is_some() {
        for name in ["LD_LIBRARY_PATH", "LD_PRELOAD", "PYTHONHOME", "PYTHONPATH", "PERLLIB", "GIO_MODULE_DIR", "GSETTINGS_SCHEMA_DIR", "XDG_DATA_DIRS"] {
            c.env_remove(name);
        }
    }
    // Without this, every program would open a black window of its own.
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    c
}
