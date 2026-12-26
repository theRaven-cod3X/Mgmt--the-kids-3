#![forbid(unsafe_code)]

fn main() {
    if std::env::args().nth(1).as_deref() == Some(dukat_desktop::LOOK) {
        return dukat_desktop::look();
    }
    #[cfg(target_os = "linux")]
    if std::env::args().nth(1).as_deref() == Some(dukat_desktop::LEAVE) {
        std::process::exit(if dukat_desktop::leave() { 0 } else { 1 });
    }
    dukat_desktop::run()
}
