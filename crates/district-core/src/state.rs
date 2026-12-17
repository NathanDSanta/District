//! What the bot knows about the chosen server, kept up to date from Gateway
//! events. Each change returns the [`Event`] the house should hear, if any.

use std::collections::HashMap;

use crate::content::{self, Names};
use crate::model::{ChatMessage, Event, Member, Status};

/// A member as Discord describes them; the display name is worked out later.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Person {
    pub username: String,
    pub global_name: Option<String>,
    pub nick: Option<String>,
    pub avatar: Option<String>,
    pub guild_avatar: Option<String>,
    pub bot: bool,
}

impl Person {
    /// Server nickname, else global display name, else username.
    pub fn display_name(&self) -> &str {
        self.nick
            .as_deref()
            .or(self.global_name.as_deref())
            .filter(|n| !n.trim().is_empty())
            .unwrap_or(&self.username)
    }
}

/// A new message as it arrives, before it is turned into bubble text.
#[derive(Debug, Clone, Default)]
pub struct Incoming<'a> {
    pub id: u64,
    pub author: u64,
    pub channel: u64,
    pub raw: &'a str,
    pub attachments: usize,
    pub stickers: usize,
    /// Unix milliseconds.
    pub at: i64,
}

#[derive(Debug, Default)]
pub struct GuildState {
    pub id: u64,
    pub name: String,
    people: HashMap<u64, Person>,
    presence: HashMap<u64, Status>,
    channels: HashMap<u64, String>,
    roles: HashMap<u64, String>,
}

impl GuildState {
    pub fn new(id: u64, name: impl Into<String>) -> Self {
        Self {
            id,
            name: name.into(),
            ..Self::default()
        }
    }

    pub fn len(&self) -> usize {
        self.people.len()
    }

    pub fn is_empty(&self) -> bool {
        self.people.is_empty()
    }

    pub fn set_channel(&mut self, id: u64, name: impl Into<String>) {
        self.channels.insert(id, name.into());
    }

    pub fn remove_channel(&mut self, id: u64) {
        self.channels.remove(&id);
    }

    pub fn set_role(&mut self, id: u64, name: impl Into<String>) {
        self.roles.insert(id, name.into());
    }

    /// Adds or updates someone. Returns an event only when something the
    /// house shows (name, picture, status, bot flag) actually changed.
    pub fn upsert(&mut self, id: u64, person: Person) -> Option<Event> {
        let before = self.people.get(&id).map(|_| self.member(id));
        self.people.insert(id, person);
        let after = self.member(id);
        (before.as_ref() != Some(&after)).then_some(Event::Member { member: after })
    }

    /// Records a status. People Discord has not told us about yet are
    /// remembered, and appear with that status once their member data comes.
    pub fn set_presence(&mut self, id: u64, status: Status) -> Option<Event> {
        let old = self.presence.insert(id, status);
        let changed = old.unwrap_or(Status::Offline) != status;
        (changed && self.people.contains_key(&id)).then(|| Event::Presence {
            id: id.to_string(),
            status,
        })
    }

    pub fn remove(&mut self, id: u64) -> Option<Event> {
        self.presence.remove(&id);
        self.people
            .remove(&id)
            .map(|_| Event::MemberRemoved { id: id.to_string() })
    }

    pub fn member(&self, id: u64) -> Member {
        let p = self.people.get(&id).cloned().unwrap_or_default();
        Member {
            id: id.to_string(),
            name: p.display_name().to_string(),
            avatar_url: self.avatar_url(id, &p),
            status: self.presence.get(&id).copied().unwrap_or(Status::Offline),
            bot: p.bot,
        }
    }

    /// Everyone, sorted by id so the order is the same every time.
    pub fn snapshot(&self) -> Vec<Member> {
        let mut ids: Vec<u64> = self.people.keys().copied().collect();
        ids.sort_unstable();
        ids.into_iter().map(|id| self.member(id)).collect()
    }

    /// A message in this server as the house shows it, or None if there is
    /// nothing to show (an empty system message, say).
    pub fn message(&self, m: &Incoming) -> Option<Event> {
        let mut text = content::to_plain(m.raw, self);
        if text.is_empty() {
            text = match (m.attachments, m.stickers) {
                (0, 0) => return None,
                (0, _) => "(sent a sticker)".into(),
                (1, _) => "(sent a file)".into(),
                (n, _) => format!("(sent {n} files)"),
            };
        }
        Some(Event::Message {
            message: ChatMessage {
                id: m.id.to_string(),
                author_id: m.author.to_string(),
                channel_name: self.channels.get(&m.channel).cloned().unwrap_or_default(),
                text,
                at: m.at,
            },
        })
    }

    fn avatar_url(&self, id: u64, p: &Person) -> Option<String> {
        const CDN: &str = "https://cdn.discordapp.com";
        if let Some(hash) = &p.guild_avatar {
            return Some(format!(
                "{CDN}/guilds/{}/users/{id}/avatars/{hash}.png?size=64",
                self.id
            ));
        }
        p.avatar
            .as_ref()
            .map(|hash| format!("{CDN}/avatars/{id}/{hash}.png?size=64"))
    }
}

impl Names for GuildState {
    fn user(&self, id: u64) -> Option<String> {
        self.people.get(&id).map(|p| p.display_name().to_string())
    }
    fn channel(&self, id: u64) -> Option<String> {
        self.channels.get(&id).cloned()
    }
    fn role(&self, id: u64) -> Option<String> {
        self.roles.get(&id).cloned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ann() -> Person {
        Person {
            username: "ann_99".into(),
            global_name: Some("Ann".into()),
            avatar: Some("abc".into()),
            ..Person::default()
        }
    }

    #[test]
    fn display_name_prefers_nick_then_global_name() {
        let mut p = ann();
        assert_eq!(p.display_name(), "Ann");
        p.nick = Some("Annie".into());
        assert_eq!(p.display_name(), "Annie");
        p.nick = Some("  ".into());
        p.global_name = None;
        assert_eq!(p.display_name(), "ann_99");
    }

    #[test]
    fn upsert_reports_only_real_changes() {
        let mut g = GuildState::new(7, "Home");
        assert!(matches!(g.upsert(1, ann()), Some(Event::Member { .. })));
        assert_eq!(g.upsert(1, ann()), None);
        let mut renamed = ann();
        renamed.nick = Some("Annie".into());
        match g.upsert(1, renamed) {
            Some(Event::Member { member }) => assert_eq!(member.name, "Annie"),
            other => panic!("expected a member event, got {other:?}"),
        }
    }

    #[test]
    fn presence_before_member_is_kept() {
        let mut g = GuildState::new(7, "Home");
        assert_eq!(g.set_presence(1, Status::Idle), None);
        g.upsert(1, ann());
        assert_eq!(g.member(1).status, Status::Idle);
        assert_eq!(g.set_presence(1, Status::Idle), None);
        assert_eq!(
            g.set_presence(1, Status::Online),
            Some(Event::Presence {
                id: "1".into(),
                status: Status::Online
            })
        );
    }

    #[test]
    fn avatars_use_the_server_picture_first() {
        let mut g = GuildState::new(7, "Home");
        g.upsert(1, ann());
        assert_eq!(
            g.member(1).avatar_url.as_deref(),
            Some("https://cdn.discordapp.com/avatars/1/abc.png?size=64")
        );
        let mut p = ann();
        p.guild_avatar = Some("srv".into());
        g.upsert(1, p);
        assert_eq!(
            g.member(1).avatar_url.as_deref(),
            Some("https://cdn.discordapp.com/guilds/7/users/1/avatars/srv.png?size=64")
        );
    }

    #[test]
    fn removing_forgets_status_too() {
        let mut g = GuildState::new(7, "Home");
        g.upsert(1, ann());
        g.set_presence(1, Status::Online);
        assert_eq!(g.remove(1), Some(Event::MemberRemoved { id: "1".into() }));
        assert_eq!(g.remove(1), None);
        g.upsert(1, ann());
        assert_eq!(g.member(1).status, Status::Offline);
    }

    #[test]
    fn messages_resolve_names_and_describe_files() {
        let mut g = GuildState::new(7, "Home");
        g.upsert(1, ann());
        g.set_channel(5, "general");
        let msg = |raw, attachments, stickers| Incoming {
            id: 10,
            author: 1,
            channel: 5,
            raw,
            attachments,
            stickers,
            at: 1000,
        };
        match g.message(&msg("hey <@1> **look**", 0, 0)) {
            Some(Event::Message { message }) => {
                assert_eq!(message.text, "hey @Ann look");
                assert_eq!(message.channel_name, "general");
                assert_eq!(message.author_id, "1");
            }
            other => panic!("expected a message, got {other:?}"),
        }
        let text = |e: Option<Event>| match e {
            Some(Event::Message { message }) => message.text,
            _ => String::new(),
        };
        assert_eq!(text(g.message(&msg("", 2, 0))), "(sent 2 files)");
        assert_eq!(text(g.message(&msg("  ", 0, 1))), "(sent a sticker)");
        assert_eq!(g.message(&msg("", 0, 0)), None);
    }

    #[test]
    fn snapshot_is_sorted_and_complete() {
        let mut g = GuildState::new(7, "Home");
        g.upsert(30, ann());
        g.upsert(
            2,
            Person {
                username: "bob".into(),
                bot: true,
                ..Person::default()
            },
        );
        let ids: Vec<String> = g.snapshot().into_iter().map(|m| m.id).collect();
        assert_eq!(ids, vec!["2", "30"]);
        assert_eq!(g.len(), 2);
    }
}
