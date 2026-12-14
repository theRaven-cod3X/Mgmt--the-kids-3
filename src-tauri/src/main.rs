// Desktop entry point. Android and iOS start from run() in lib.rs instead.
// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    violent_night_lib::run()
}
