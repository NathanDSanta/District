//! The live connection to Discord, through the user's own bot.
//!
//! The bot asks for three privileged intents: Server Members (to know
//! everyone, not only who spoke), Presence (online, idle, do not disturb) and
//! Message Content (to show what people say). It only listens; nothing is
//! ever sent to a channel.

use std::collections::{BTreeMap, HashMap, HashSet};

use tokio::sync::mpsc;
use twilight_gateway::{
    CloseFrame, Event as Gw, EventTypeFlags, Intents, Shard, ShardId, StreamExt,
};
use twilight_model::gateway::payload::outgoing::RequestGuildMembers;
use twilight_model::gateway::presence::{Presence, Status as GwStatus};
use twilight_model::guild::Member as GwMember;
use twilight_model::user::User;

use crate::model::{Event, GuildInfo, LinkState, Status};
use crate::state::{GuildState, Incoming, Person};

pub fn intents() -> Intents {
    Intents::GUILDS
        | Intents::GUILD_MEMBERS
        | Intents::GUILD_PRESENCES
        | Intents::GUILD_MESSAGES
        | Intents::MESSAGE_CONTENT
}

/// What the app can ask a running connection to do.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    /// Show another server the bot is in.
    SelectGuild(u64),
    /// Close the connection.
    Stop,
}

/// Explains why Discord closed the connection for good, in plain words.
pub fn close_reason(code: u16) -> String {
    match code {
        4004 => "Discord did not accept the bot token. Copy it again from the developer portal.".into(),
        4013 | 4014 => "The bot is missing permissions. In the developer portal, under Bot, turn on Presence, Server Members and Message Content.".into(),
        4010 | 4011 => "This bot is in too many servers for District.".into(),
        _ => format!("Discord closed the connection (code {code})."),
    }
}

pub fn status_of(s: GwStatus) -> Status {
    match s {
        GwStatus::Online => Status::Online,
        GwStatus::Idle => Status::Idle,
        GwStatus::DoNotDisturb => Status::Dnd,
        // Invisible people look offline to everyone else, so here too.
        GwStatus::Invisible | GwStatus::Offline => Status::Offline,
    }
}

/// Which server to show: the saved one if the bot is still in it, otherwise
/// the first one (by id, so it is always the same) once it has arrived.
pub fn choose_guild(
    in_ready: &HashSet<u64>,
    arrived: &BTreeMap<u64, String>,
    wanted: Option<u64>,
) -> Option<u64> {
    match wanted {
        Some(id) if in_ready.contains(&id) => arrived.contains_key(&id).then_some(id),
        _ => arrived.keys().next().copied(),
    }
}

fn person(user: &User, nick: Option<&str>, guild_avatar: Option<String>) -> Person {
    Person {
        username: user.name.clone(),
        global_name: user.global_name.clone(),
        nick: nick.map(str::to_owned),
        avatar: user.avatar.map(|h| h.to_string()),
        guild_avatar,
        bot: user.bot,
    }
}

fn member_person(m: &GwMember) -> Person {
    person(&m.user, m.nick.as_deref(), m.avatar.map(|h| h.to_string()))
}

/// All the servers the bot is in, and which one the house shows.
#[derive(Default)]
pub struct Session {
    guilds: HashMap<u64, GuildState>,
    names: BTreeMap<u64, String>,
    in_ready: HashSet<u64>,
    wanted: Option<u64>,
    current: Option<u64>,
}

/// Something the connection loop must do after an event.
#[derive(Debug, PartialEq, Eq)]
pub enum Action {
    /// Ask Discord for every member of a server (and their status).
    RequestMembers(u64),
}

impl Session {
    pub fn new(wanted: Option<u64>) -> Self {
        Self {
            wanted,
            ..Self::default()
        }
    }

    pub fn current(&self) -> Option<u64> {
        self.current
    }

    fn guild_list(&self) -> Event {
        let mut guilds: Vec<GuildInfo> = self
            .names
            .iter()
            .map(|(id, name)| GuildInfo {
                id: id.to_string(),
                name: name.clone(),
            })
            .collect();
        guilds.sort_by_key(|g| g.name.to_lowercase());
        Event::Guilds { guilds }
    }

    /// Switches the house to a server. Returns nothing if the bot is not in it.
    pub fn select(&mut self, id: u64) -> (Vec<Event>, Vec<Action>) {
        let Some(g) = self.guilds.get(&id) else {
            return (vec![], vec![]);
        };
        self.current = Some(id);
        self.wanted = Some(id);
        let events = vec![
            Event::State {
                state: LinkState::Connected {
                    guild_name: g.name.clone(),
                    guild_id: id.to_string(),
                },
            },
            Event::Snapshot {
                members: g.snapshot(),
            },
        ];
        (events, vec![Action::RequestMembers(id)])
    }

    fn maybe_select(&mut self) -> (Vec<Event>, Vec<Action>) {
        if self.current.is_some() {
            return (vec![], vec![]);
        }
        match choose_guild(&self.in_ready, &self.names, self.wanted) {
            Some(id) => self.select(id),
            None => (vec![], vec![]),
        }
    }

    /// Applies one Gateway event. Events about other servers update what is
    /// known about them but tell the house nothing.
    pub fn handle(&mut self, event: &Gw) -> (Vec<Event>, Vec<Action>) {
        let mut out = Vec::new();
        match event {
            Gw::Ready(ready) => {
                self.in_ready = ready.guilds.iter().map(|g| g.id.get()).collect();
                if self.in_ready.is_empty() {
                    out.push(Event::State {
                        state: LinkState::Disconnected { reason: Some("The bot is not in any server yet. Add it with the invite link in Settings.".into()) },
                    });
                }
            }
            Gw::GuildCreate(create) => {
                if let twilight_model::gateway::payload::incoming::GuildCreate::Available(guild) =
                    &**create
                {
                    let id = guild.id.get();
                    let mut g = GuildState::new(id, guild.name.clone());
                    for c in guild.channels.iter().chain(&guild.threads) {
                        if let Some(name) = &c.name {
                            g.set_channel(c.id.get(), name.clone());
                        }
                    }
                    for r in &guild.roles {
                        g.set_role(r.id.get(), r.name.clone());
                    }
                    for m in &guild.members {
                        g.upsert(m.user.id.get(), member_person(m));
                    }
                    for p in &guild.presences {
                        g.set_presence(p.user.id().get(), status_of(p.status));
                    }
                    let first_time = self.names.insert(id, guild.name.clone()).is_none();
                    self.guilds.insert(id, g);
                    if first_time {
                        out.push(self.guild_list());
                    }
                    if self.current == Some(id) {
                        // Reconnected after an outage: refresh everything.
                        let (e, a) = self.select(id);
                        out.extend(e);
                        return (out, a);
                    }
                    let (e, a) = self.maybe_select();
                    out.extend(e);
                    return (out, a);
                }
            }
            Gw::GuildDelete(del) => {
                let id = del.id.get();
                if !del.unavailable.unwrap_or(false) {
                    self.guilds.remove(&id);
                    self.names.remove(&id);
                    self.in_ready.remove(&id);
                    out.push(self.guild_list());
                    if self.current == Some(id) {
                        self.current = None;
                        out.push(Event::Snapshot { members: vec![] });
                        let (e, a) = self.maybe_select();
                        if e.is_empty() {
                            out.push(Event::State {
                                state: LinkState::Disconnected {
                                    reason: Some("The bot was removed from the server.".into()),
                                },
                            });
                        }
                        out.extend(e);
                        return (out, a);
                    }
                }
            }
            Gw::GuildUpdate(update) => {
                let id = update.id.get();
                if let Some(g) = self.guilds.get_mut(&id) {
                    g.name = update.name.clone();
                    self.names.insert(id, update.name.clone());
                    out.push(self.guild_list());
                    if self.current == Some(id) {
                        out.push(Event::State {
                            state: LinkState::Connected {
                                guild_name: update.name.clone(),
                                guild_id: id.to_string(),
                            },
                        });
                    }
                }
            }
            Gw::MemberChunk(chunk) => {
                let gid = chunk.guild_id.get();
                if let Some(g) = self.guilds.get_mut(&gid) {
                    let mut changes = Vec::new();
                    for m in &chunk.members {
                        changes.extend(g.upsert(m.user.id.get(), member_person(m)));
                    }
                    for p in &chunk.presences {
                        changes.extend(g.set_presence(p.user.id().get(), status_of(p.status)));
                    }
                    if self.current == Some(gid) {
                        out.extend(changes);
                    }
                }
            }
            Gw::MemberAdd(add) => out.extend(self.on_member(
                add.guild_id.get(),
                add.user.id.get(),
                member_person(&add.member),
            )),
            Gw::MemberUpdate(update) => {
                let p = person(
                    &update.user,
                    update.nick.as_deref(),
                    update.avatar.map(|h| h.to_string()),
                );
                out.extend(self.on_member(update.guild_id.get(), update.user.id.get(), p));
            }
            Gw::MemberRemove(remove) => {
                let gid = remove.guild_id.get();
                let removed = self
                    .guilds
                    .get_mut(&gid)
                    .and_then(|g| g.remove(remove.user.id.get()));
                if self.current == Some(gid) {
                    out.extend(removed);
                }
            }
            Gw::PresenceUpdate(update) => out.extend(self.on_presence(&update.0)),
            Gw::ChannelCreate(c) => self.on_channel(&c.0),
            Gw::ThreadCreate(c) => self.on_channel(&c.0),
            Gw::ChannelUpdate(c) => self.on_channel(&c.0),
            Gw::ThreadUpdate(c) => self.on_channel(&c.0),
            Gw::ChannelDelete(c) => {
                if let Some(g) = c.guild_id.and_then(|gid| self.guilds.get_mut(&gid.get())) {
                    g.remove_channel(c.id.get());
                }
            }
            Gw::RoleCreate(r) => self.on_role(r.guild_id.get(), r.role.id.get(), &r.role.name),
            Gw::RoleUpdate(r) => self.on_role(r.guild_id.get(), r.role.id.get(), &r.role.name),
            Gw::MessageCreate(msg) => {
                let gid = msg.guild_id.map(|g| g.get());
                if gid.is_some() && gid == self.current {
                    if let Some(g) = gid.and_then(|g| self.guilds.get(&g)) {
                        out.extend(g.message(&Incoming {
                            id: msg.id.get(),
                            author: msg.author.id.get(),
                            channel: msg.channel_id.get(),
                            raw: &msg.content,
                            attachments: msg.attachments.len(),
                            stickers: msg.sticker_items.len(),
                            at: msg.timestamp.as_micros() / 1000,
                        }));
                    }
                }
            }
            _ => {}
        }
        (out, vec![])
    }

    fn on_member(&mut self, gid: u64, uid: u64, p: Person) -> Option<Event> {
        let change = self.guilds.get_mut(&gid)?.upsert(uid, p);
        if self.current == Some(gid) {
            change
        } else {
            None
        }
    }

    fn on_presence(&mut self, p: &Presence) -> Option<Event> {
        let gid = p.guild_id.get();
        let change = self
            .guilds
            .get_mut(&gid)?
            .set_presence(p.user.id().get(), status_of(p.status));
        if self.current == Some(gid) {
            change
        } else {
            None
        }
    }

    fn on_channel(&mut self, c: &twilight_model::channel::Channel) {
        if let (Some(gid), Some(name)) = (c.guild_id, &c.name) {
            if let Some(g) = self.guilds.get_mut(&gid.get()) {
                g.set_channel(c.id.get(), name.clone());
            }
        }
    }

    fn on_role(&mut self, gid: u64, rid: u64, name: &str) {
        if let Some(g) = self.guilds.get_mut(&gid) {
            g.set_role(rid, name);
        }
    }
}

/// Runs the connection until it is stopped or Discord refuses it for good.
/// Everything the house should know goes through `emit`; `on_select` is
/// told when the shown server changes, so the choice can be saved.
pub async fn run(
    token: String,
    wanted: Option<u64>,
    mut commands: mpsc::UnboundedReceiver<Command>,
    emit: impl Fn(Event),
    on_select: impl Fn(u64),
) {
    emit(Event::State {
        state: LinkState::Connecting,
    });
    let mut shard = Shard::new(ShardId::ONE, token, intents());
    let mut session = Session::new(wanted);
    let wanted_events = EventTypeFlags::READY
        | EventTypeFlags::GUILD_CREATE
        | EventTypeFlags::GUILD_DELETE
        | EventTypeFlags::GUILD_UPDATE
        | EventTypeFlags::MEMBER_ADD
        | EventTypeFlags::MEMBER_UPDATE
        | EventTypeFlags::MEMBER_REMOVE
        | EventTypeFlags::MEMBER_CHUNK
        | EventTypeFlags::PRESENCE_UPDATE
        | EventTypeFlags::CHANNEL_CREATE
        | EventTypeFlags::CHANNEL_UPDATE
        | EventTypeFlags::CHANNEL_DELETE
        | EventTypeFlags::THREAD_CREATE
        | EventTypeFlags::THREAD_UPDATE
        | EventTypeFlags::ROLE_CREATE
        | EventTypeFlags::ROLE_UPDATE
        | EventTypeFlags::MESSAGE_CREATE;
    // Gateway close events always come through, whatever is asked for.

    loop {
        tokio::select! {
            cmd = commands.recv() => match cmd {
                Some(Command::SelectGuild(id)) => {
                    let (events, actions) = session.select(id);
                    if !events.is_empty() {
                        on_select(id);
                    }
                    events.into_iter().for_each(&emit);
                    perform(&shard, actions);
                }
                Some(Command::Stop) | None => {
                    shard.close(CloseFrame::NORMAL);
                    emit(Event::State { state: LinkState::Disconnected { reason: None } });
                    return;
                }
            },
            item = shard.next_event(wanted_events) => match item {
                Some(Ok(Gw::GatewayClose(frame))) => {
                    let code = frame.as_ref().map(|f| f.code);
                    if let Some(code) = code.filter(|c| matches!(c, 4004 | 4010 | 4011 | 4012 | 4013 | 4014)) {
                        emit(Event::State { state: LinkState::Disconnected { reason: Some(close_reason(code)) } });
                        return;
                    }
                    // Anything else is a hiccup; the shard reconnects by itself.
                    emit(Event::State { state: LinkState::Connecting });
                }
                Some(Ok(event)) => {
                    let before = session.current();
                    let (events, actions) = session.handle(&event);
                    if let Some(id) = session.current().filter(|id| Some(*id) != before) {
                        on_select(id);
                    }
                    events.into_iter().for_each(&emit);
                    perform(&shard, actions);
                }
                Some(Err(error)) => tracing::warn!(?error, "gateway message could not be read"),
                None => {
                    emit(Event::State { state: LinkState::Disconnected { reason: Some("The connection to Discord closed.".into()) } });
                    return;
                }
            },
        }
    }
}

fn perform(shard: &Shard, actions: Vec<Action>) {
    for action in actions {
        match action {
            Action::RequestMembers(id) => {
                let request = RequestGuildMembers::builder(twilight_model::id::Id::new(id))
                    .presences(true)
                    .query("", None);
                shard.command(&request);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_saved_server_when_the_bot_is_still_there() {
        let ready: HashSet<u64> = [1, 2].into();
        let mut arrived = BTreeMap::new();
        arrived.insert(1, "A".to_string());
        // Waits for the saved server instead of jumping to another one.
        assert_eq!(choose_guild(&ready, &arrived, Some(2)), None);
        arrived.insert(2, "B".to_string());
        assert_eq!(choose_guild(&ready, &arrived, Some(2)), Some(2));
        // A saved server the bot left falls back to the first.
        assert_eq!(choose_guild(&ready, &arrived, Some(9)), Some(1));
        assert_eq!(choose_guild(&ready, &arrived, None), Some(1));
        assert_eq!(choose_guild(&ready, &BTreeMap::new(), None), None);
    }

    #[test]
    fn invisible_counts_as_offline() {
        assert_eq!(status_of(GwStatus::Invisible), Status::Offline);
        assert_eq!(status_of(GwStatus::DoNotDisturb), Status::Dnd);
    }

    #[test]
    fn fatal_closes_say_what_to_do() {
        assert!(close_reason(4004).contains("token"));
        assert!(close_reason(4014).contains("Message Content"));
        assert!(close_reason(4999).contains("4999"));
    }

    #[test]
    fn a_bot_in_no_server_says_so() {
        let ready: twilight_model::gateway::payload::incoming::Ready = serde_json::from_value(serde_json::json!({
            "application": {"id": "1", "flags": 0},
            "guilds": [],
            "resume_gateway_url": "wss://x",
            "session_id": "s",
            "user": {"id": "1", "username": "bot", "discriminator": "0", "avatar": null, "bot": true, "mfa_enabled": false, "verified": true, "flags": 0, "global_name": null},
            "v": 10
        }))
        .unwrap();
        let mut s = Session::new(None);
        let (events, _) = s.handle(&Gw::Ready(ready));
        assert!(matches!(
            &events[..],
            [Event::State {
                state: LinkState::Disconnected { reason: Some(_) }
            }]
        ));
    }
}
