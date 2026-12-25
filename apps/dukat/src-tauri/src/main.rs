#![forbid(unsafe_code)]

fn main() {
    if std::env::args().nth(1).as_deref() == Some(dukat_desktop::LOOK) {
        return dukat_desktop::look();
    }
    dukat_desktop::run()
}
