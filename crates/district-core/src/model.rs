//! Events for the house, serialised exactly like `src/lib/discord/types.ts`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Online,
    Idle,
    Dnd,
    Offline,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Member {
    /// Discord ids are 64-bit; JavaScript numbers are not, so they travel as text.
    pub id: String,
    pub name: String,
    pub avatar_url: Option<String>,
    pub status: Status,
    pub bot: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub id: String,
    pub author_id: String,
    pub channel_name: String,
    pub text: String,
    /// Unix milliseconds.
    pub at: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum LinkState {
    Disconnected {
        #[serde(skip_serializing_if = "Option::is_none")]
        reason: Option<String>,
    },
    Connecting,
    #[serde(rename_all = "camelCase")]
    Connected {
        guild_name: String,
        guild_id: String,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GuildInfo {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Event {
    State { state: LinkState },
    Snapshot { members: Vec<Member> },
    Member { member: Member },
    MemberRemoved { id: String },
    Presence { id: String, status: Status },
    Message { message: ChatMessage },
    Guilds { guilds: Vec<GuildInfo> },
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn events_match_the_typescript_shape() {
        let e = Event::Presence {
            id: "1".into(),
            status: Status::Dnd,
        };
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({"type": "presence", "id": "1", "status": "dnd"})
        );

        let e = Event::State {
            state: LinkState::Connected {
                guild_name: "Home".into(),
                guild_id: "2".into(),
            },
        };
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({"type": "state", "state": {"kind": "connected", "guildName": "Home", "guildId": "2"}})
        );

        let e = Event::State {
            state: LinkState::Disconnected { reason: None },
        };
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({"type": "state", "state": {"kind": "disconnected"}})
        );

        let e = Event::MemberRemoved { id: "3".into() };
        assert_eq!(
            serde_json::to_value(&e).unwrap(),
            json!({"type": "memberRemoved", "id": "3"})
        );

        let m = Member {
            id: "4".into(),
            name: "Ann".into(),
            avatar_url: None,
            status: Status::Online,
            bot: false,
        };
        assert_eq!(
            serde_json::to_value(Event::Member { member: m }).unwrap(),
            json!({"type": "member", "member": {"id": "4", "name": "Ann", "avatarUrl": null, "status": "online", "bot": false}})
        );
    }
}
