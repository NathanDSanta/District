//! The saved settings, including the bot token.
//!
//! The token is a password for the bot, so the file is written readable only
//! by the user (mode 0600 on Linux; on Windows the per-user app data folder
//! already belongs to the user). It is written to a temporary file first and
//! then moved into place, so a crash never leaves half a file.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Config {
    pub token: Option<String>,
    /// The server shown in the house, when the bot is in more than one.
    pub guild_id: Option<String>,
    /// Connect at start-up when a token is saved.
    pub auto_connect: bool,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            token: None,
            guild_id: None,
            auto_connect: true,
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("could not save settings: {0}")]
    Io(#[from] std::io::Error),
    #[error("could not save settings: {0}")]
    Json(#[from] serde_json::Error),
}

pub struct ConfigFile {
    path: PathBuf,
}

impl ConfigFile {
    pub fn new(dir: &Path) -> Self {
        Self {
            path: dir.join("config.json"),
        }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Reads the settings. A missing or damaged file gives the defaults, so a
    /// bad file never stops the app from starting.
    pub fn load(&self) -> Config {
        fs::read_to_string(&self.path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    pub fn save(&self, config: &Config) -> Result<(), ConfigError> {
        let dir = self.path.parent().unwrap_or(Path::new("."));
        fs::create_dir_all(dir)?;
        let tmp = self.path.with_extension("json.tmp");
        {
            let mut file = private_file(&tmp)?;
            file.write_all(serde_json::to_string_pretty(config)?.as_bytes())?;
            file.sync_all()?;
        }
        fs::rename(&tmp, &self.path)?;
        Ok(())
    }
}

#[cfg(unix)]
fn private_file(path: &Path) -> std::io::Result<fs::File> {
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
    let file = fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)?;
    // `mode` only applies to new files; make sure an older one is private too.
    file.set_permissions(fs::Permissions::from_mode(0o600))?;
    Ok(file)
}

#[cfg(not(unix))]
fn private_file(path: &Path) -> std::io::Result<fs::File> {
    fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_and_loads() {
        let dir = tempfile::tempdir().unwrap();
        let file = ConfigFile::new(&dir.path().join("nested"));
        assert_eq!(file.load(), Config::default());
        let config = Config {
            token: Some("secret".into()),
            guild_id: Some("42".into()),
            auto_connect: false,
        };
        file.save(&config).unwrap();
        assert_eq!(file.load(), config);
    }

    #[test]
    fn damaged_file_gives_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let file = ConfigFile::new(dir.path());
        fs::write(file.path(), "{ nope").unwrap();
        assert_eq!(file.load(), Config::default());
        fs::write(file.path(), r#"{"token":"t"}"#).unwrap();
        assert_eq!(
            file.load(),
            Config {
                token: Some("t".into()),
                ..Config::default()
            }
        );
    }

    #[cfg(unix)]
    #[test]
    fn token_file_is_private() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let file = ConfigFile::new(dir.path());
        fs::write(file.path(), "{}").unwrap();
        fs::set_permissions(file.path(), fs::Permissions::from_mode(0o644)).unwrap();
        file.save(&Config {
            token: Some("secret".into()),
            ..Config::default()
        })
        .unwrap();
        let mode = fs::metadata(file.path()).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);
    }
}
