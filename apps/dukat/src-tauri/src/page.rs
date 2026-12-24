//! `dukat-wallet page`: the pages for the browser that has Keplr. The app starts it when somebody wants to play in the
//! big world and ends it with the window. It answers on this computer only and holds no key; Keplr signs.

use std::{path::PathBuf, process::Stdio, time::Duration};

use tokio::{
    process::Child,
    sync::Mutex,
    time::{sleep, Instant},
};

use crate::parts;

const AT: &str = "http://127.0.0.1:8119";
/// It may look for the node first.
const PATIENCE: Duration = Duration::from_secs(15);

pub struct Page {
    program: PathBuf,
    child: Mutex<Option<Child>>,
}

/// What answers at an address.
#[derive(Debug, PartialEq)]
enum Heard {
    Nothing,
    World,
    /// The page is there, and says why the world is not.
    Not(String),
    /// An older page, or another program.
    Other,
}

impl Page {
    pub fn new(program: PathBuf) -> Self {
        Self { program, child: Mutex::new(None) }
    }

    /// Opens the big world in the person's own browser.
    pub async fn world(&self) -> Result<(), String> {
        let mut child = self.child.lock().await;
        let mut heard = ask(AT).await;
        if heard == Heard::Nothing {
            *child = Some(
                parts::command(&self.program)
                    .args(["page", "--with-app"])
                    .stdin(Stdio::piped()) // it ends when this closes, however the app stops
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .kill_on_drop(true)
                    .spawn()
                    .map_err(|e| format!("the game’s page does not start: {e}"))?,
            );
            let end = Instant::now() + PATIENCE;
            while heard == Heard::Nothing && Instant::now() < end {
                sleep(Duration::from_millis(200)).await;
                heard = ask(AT).await;
            }
        }
        match heard {
            Heard::World => browse(&format!("{AT}/realm.html")),
            Heard::Not(why) => Err(why),
            Heard::Nothing => Err("the game’s page does not answer".into()),
            Heard::Other => Err("another program, or an older wallet page, answers at 127.0.0.1:8119. End it and try again".into()),
        }
    }
}

async fn ask(at: &str) -> Heard {
    let url = format!("{at}/api/realm");
    tokio::task::spawn_blocking(move || {
        // Straight to this computer, whatever proxy the desktop has set.
        let agent: ureq::Agent =
            ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(5))).http_status_as_error(false).proxy(None).build().into();
        let mut res = match agent.get(url).call() {
            Ok(res) => res,
            Err(ureq::Error::ConnectionFailed | ureq::Error::Io(_)) => return Heard::Nothing,
            Err(_) => return Heard::Other,
        };
        let body: serde_json::Value = res.body_mut().read_to_string().ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
        match body["error"].as_str() {
            Some(why) => Heard::Not(why.into()),
            None if body["seed"].is_string() => Heard::World,
            None => Heard::Other,
        }
    })
    .await
    .unwrap_or(Heard::Other)
}

fn browse(url: &str) -> Result<(), String> {
    let mut child = parts::command("xdg-open")
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| format!("your browser does not open. Open {url} in it yourself"))?;
    // It can last as long as the browser does.
    tokio::spawn(async move { child.wait().await });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };

    /// Answers once.
    fn pretend(status: &'static str, body: &'static str) -> String {
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = format!("http://{}", door.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut c, _) = door.accept().unwrap();
            let _ = c.read(&mut [0; 2048]);
            write!(c, "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).unwrap();
        });
        at
    }

    #[tokio::test]
    async fn it_knows_who_answers() {
        assert_eq!(ask(&pretend("200 OK", r#"{"seed":"Pip"}"#)).await, Heard::World);
        assert_eq!(ask(&pretend("400 Bad Request", r#"{"error":"no big world"}"#)).await, Heard::Not("no big world".into()));
        assert_eq!(ask(&pretend("404 Not Found", "404 page not found")).await, Heard::Other);
        assert_eq!(ask("http://127.0.0.1:1").await, Heard::Nothing);
    }
}
