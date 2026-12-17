//! The desktop shell: a window for the house, plus the commands the page
//! uses to manage the Discord bot connection. The connection itself lives
//! in `district-core`.

use std::sync::Mutex;

use district_core::config::{Config, ConfigFile};
use district_core::gateway::{self, Command};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::mpsc;

/// The running connection, if any, and where settings are saved.
struct Link {
    commands: Mutex<Option<mpsc::UnboundedSender<Command>>>,
    file: ConfigFile,
    /// Serialises reads and writes of the settings file.
    config: Mutex<Config>,
}

impl Link {
    fn update(&self, change: impl FnOnce(&mut Config)) -> Result<(), String> {
        let mut config = self.config.lock().map_err(|e| e.to_string())?;
        change(&mut config);
        self.file.save(&config).map_err(|e| e.to_string())
    }

    fn stop(&self) {
        if let Some(tx) = self.commands.lock().ok().and_then(|mut c| c.take()) {
            let _ = tx.send(Command::Stop);
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LinkConfig {
    has_token: bool,
    guild_id: Option<String>,
    auto_connect: bool,
}

#[tauri::command]
fn discord_config(link: State<'_, Link>) -> Result<LinkConfig, String> {
    let c = link.config.lock().map_err(|e| e.to_string())?;
    Ok(LinkConfig {
        has_token: c.token.is_some(),
        guild_id: c.guild_id.clone(),
        auto_connect: c.auto_connect,
    })
}

/// A bot token is three dot-separated parts; catching a pasted client
/// secret or a stray space here gives a clearer message than Discord would.
fn check_token(token: &str) -> Result<(), String> {
    let parts: Vec<&str> = token.split('.').collect();
    let ok = parts.len() == 3
        && parts.iter().all(|p| {
            !p.is_empty()
                && p.chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        });
    if ok {
        Ok(())
    } else {
        Err("That does not look like a bot token. In the developer portal, open Bot and use Reset Token, then copy the whole token.".into())
    }
}

#[tauri::command]
fn discord_connect(
    app: AppHandle,
    link: State<'_, Link>,
    token: Option<String>,
    guild_id: Option<String>,
) -> Result<(), String> {
    if let Some(t) = token.as_deref().map(str::trim) {
        check_token(t)?;
        link.update(|c| c.token = Some(t.to_string()))?;
    }
    if let Some(g) = guild_id.clone() {
        link.update(|c| c.guild_id = Some(g))?;
    }
    link.update(|c| c.auto_connect = true)?;
    let (token, wanted) = {
        let c = link.config.lock().map_err(|e| e.to_string())?;
        (
            c.token.clone().ok_or("Paste a bot token first.")?,
            c.guild_id.as_deref().and_then(|g| g.parse().ok()),
        )
    };

    link.stop();
    let (tx, rx) = mpsc::unbounded_channel();
    *link.commands.lock().map_err(|e| e.to_string())? = Some(tx);
    let emitter = app.clone();
    let saver = app.clone();
    tauri::async_runtime::spawn(async move {
        gateway::run(
            token,
            wanted,
            rx,
            move |event| {
                let _ = emitter.emit("discord", event);
            },
            move |id| {
                let _ = saver
                    .state::<Link>()
                    .update(|c| c.guild_id = Some(id.to_string()));
            },
        )
        .await;
    });
    Ok(())
}

#[tauri::command]
fn discord_disconnect(link: State<'_, Link>) -> Result<(), String> {
    link.stop();
    // Stay disconnected next time too, until the user connects again.
    link.update(|c| c.auto_connect = false)
}

#[tauri::command]
fn discord_select_guild(link: State<'_, Link>, guild_id: String) -> Result<(), String> {
    let id: u64 = guild_id
        .parse()
        .map_err(|_| "Unknown server.".to_string())?;
    let commands = link.commands.lock().map_err(|e| e.to_string())?;
    commands
        .as_ref()
        .ok_or("Not connected.")?
        .send(Command::SelectGuild(id))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn discord_forget(link: State<'_, Link>) -> Result<(), String> {
    link.stop();
    link.update(|c| *c = Config::default())
}

/// Opens a web page in the default browser. Only web links, so the page can
/// never ask to open a file or program.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Only web links can be opened.".into());
    }
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            let file = ConfigFile::new(&dir);
            let config = file.load();
            app.manage(Link {
                commands: Mutex::new(None),
                file,
                config: Mutex::new(config),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            discord_config,
            discord_connect,
            discord_disconnect,
            discord_select_guild,
            discord_forget,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("District could not start");
}

#[cfg(test)]
mod tests {
    use super::check_token;

    #[test]
    fn token_shape_is_checked() {
        // Built from parts so secret scanners don't mistake it for a real token.
        let fake = ["bm90LWEtcmVhbC1ib3Q", "AAAAAA", "fake_token-for-tests"].join(".");
        assert!(check_token(&fake).is_ok());
        assert!(check_token("not a token").is_err());
        assert!(check_token("a.b").is_err());
        assert!(check_token("a..c").is_err());
        assert!(check_token("a.b.c d").is_err());
    }
}
