//! Turns Discord message text into plain words for a speech bubble.
//!
//! Mentions like `<@123>` become `@Ann`, custom emoji become `:name:`,
//! markdown marks are dropped, spoilers stay hidden and links are shortened
//! to their site, so a bubble never shows raw codes.

/// Looks up names for ids found in message text.
pub trait Names {
    fn user(&self, id: u64) -> Option<String>;
    fn channel(&self, id: u64) -> Option<String>;
    fn role(&self, id: u64) -> Option<String>;
}

pub fn to_plain(text: &str, names: &dyn Names) -> String {
    let text = replace_tokens(text, names);
    let text = hide_spoilers(&text);
    // Markdown goes first: it also joins lines, so links are whole words after.
    let text = strip_markdown(&text);
    let text = shorten_links(&text);
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Replaces `<...>` tokens: user, role and channel mentions, emoji, timestamps.
fn replace_tokens(text: &str, names: &dyn Names) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find('<') {
        out.push_str(&rest[..start]);
        let after = &rest[start..];
        match after.find('>') {
            Some(end) => {
                let inner = &after[1..end];
                match token(inner, names) {
                    Some(replacement) => out.push_str(&replacement),
                    None => out.push_str(&after[..=end]),
                }
                rest = &after[end + 1..];
            }
            None => {
                out.push_str(after);
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

fn token(inner: &str, names: &dyn Names) -> Option<String> {
    let id = |s: &str| s.parse::<u64>().ok();
    if let Some(rest) = inner.strip_prefix("@&") {
        return Some(format!(
            "@{}",
            names.role(id(rest)?).unwrap_or_else(|| "role".into())
        ));
    }
    if let Some(rest) = inner.strip_prefix('@') {
        let rest = rest.strip_prefix('!').unwrap_or(rest);
        return Some(format!(
            "@{}",
            names.user(id(rest)?).unwrap_or_else(|| "someone".into())
        ));
    }
    if let Some(rest) = inner.strip_prefix('#') {
        return Some(format!(
            "#{}",
            names.channel(id(rest)?).unwrap_or_else(|| "channel".into())
        ));
    }
    // Custom emoji: <:name:id> or <a:name:id> (animated).
    let emoji = inner.strip_prefix("a:").or_else(|| inner.strip_prefix(':'));
    if let Some(rest) = emoji {
        let (name, num) = rest.split_once(':')?;
        id(num)?;
        return Some(format!(":{name}:"));
    }
    // Timestamps: <t:1700000000> or <t:1700000000:R>. The exact time matters
    // little in a bubble, so say "a time" rather than guess a format.
    if let Some(rest) = inner.strip_prefix("t:") {
        let num = rest.split(':').next()?;
        num.parse::<i64>().ok()?;
        return Some("(a time)".into());
    }
    // Links wrapped to hide their preview: <https://...>.
    if inner.starts_with("http://") || inner.starts_with("https://") {
        return Some(inner.to_string());
    }
    // Slash command mentions: </name:id>.
    if let Some(rest) = inner.strip_prefix('/') {
        let (name, num) = rest.rsplit_once(':')?;
        id(num)?;
        return Some(format!("/{name}"));
    }
    None
}

fn hide_spoilers(text: &str) -> String {
    let mut out = String::new();
    let mut parts = text.split("||");
    if let Some(first) = parts.next() {
        out.push_str(first);
    }
    let rest: Vec<&str> = parts.collect();
    // Pairs of `||` wrap a spoiler; an unmatched one is kept as written.
    let mut i = 0;
    while i < rest.len() {
        if i + 1 < rest.len() {
            out.push_str("(spoiler)");
            out.push_str(rest[i + 1]);
            i += 2;
        } else {
            out.push_str("||");
            out.push_str(rest[i]);
            i += 1;
        }
    }
    out
}

fn shorten_links(text: &str) -> String {
    text.split_whitespace()
        .map(|word| {
            let lower = word.to_ascii_lowercase();
            let body = lower
                .strip_prefix("https://")
                .or_else(|| lower.strip_prefix("http://"));
            match body {
                Some(b) => {
                    let host = b.split(['/', '?', '#']).next().unwrap_or(b);
                    let host = host.strip_prefix("www.").unwrap_or(host);
                    if host.is_empty() {
                        word.to_string()
                    } else {
                        format!("({host} link)")
                    }
                }
                None => word.to_string(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// Drops markdown marks but keeps the words: bold, italics, strike, code,
/// headings, quotes and list bullets at line starts.
fn strip_markdown(text: &str) -> String {
    let lines: Vec<String> = text
        .lines()
        .map(|line| {
            let t = line.trim_start();
            let t = t.trim_start_matches('#').trim_start();
            let t = t
                .strip_prefix(">>> ")
                .or_else(|| t.strip_prefix("> "))
                .unwrap_or(t);
            let t = t
                .strip_prefix("- ")
                .or_else(|| t.strip_prefix("* "))
                .unwrap_or(t);
            t.to_string()
        })
        .collect();
    let joined = lines.join(" ");
    let mut out = joined
        .replace("```", "")
        .replace("**", "")
        .replace("__", "")
        .replace("~~", "");
    out = out.replace('`', "");
    // Single * or _ around words are italics; keep the rest (like 2*3) as is.
    strip_pairs(&out, '*').pipe(|s| strip_pairs(&s, '_'))
}

fn strip_pairs(text: &str, mark: char) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        let opens = c == mark
            && (i == 0 || chars[i - 1].is_whitespace())
            && chars.get(i + 1).is_some_and(|n| !n.is_whitespace());
        if opens {
            if let Some(len) = chars[i + 1..].iter().position(|&x| x == mark) {
                let close = i + 1 + len;
                let ends_word = chars.get(close + 1).is_none_or(|n| !n.is_alphanumeric());
                if len > 0 && ends_word && !chars[close - 1].is_whitespace() {
                    out.extend(&chars[i + 1..close]);
                    i = close + 1;
                    continue;
                }
            }
        }
        out.push(c);
        i += 1;
    }
    out
}

trait Pipe: Sized {
    fn pipe<T>(self, f: impl FnOnce(Self) -> T) -> T {
        f(self)
    }
}
impl Pipe for String {}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixed;
    impl Names for Fixed {
        fn user(&self, id: u64) -> Option<String> {
            (id == 1).then(|| "Ann".into())
        }
        fn channel(&self, id: u64) -> Option<String> {
            (id == 2).then(|| "general".into())
        }
        fn role(&self, id: u64) -> Option<String> {
            (id == 3).then(|| "Mods".into())
        }
    }

    fn plain(s: &str) -> String {
        to_plain(s, &Fixed)
    }

    #[test]
    fn mentions_become_names() {
        assert_eq!(plain("hi <@1> and <@!1>"), "hi @Ann and @Ann");
        assert_eq!(plain("see <#2>, ping <@&3>"), "see #general, ping @Mods");
        assert_eq!(plain("who is <@99>?"), "who is @someone?");
    }

    #[test]
    fn emoji_and_commands_read_well() {
        assert_eq!(plain("nice <:pog:123> <a:dance:456>"), "nice :pog: :dance:");
        assert_eq!(
            plain("use </roll:789> at <t:1700000000:R>"),
            "use /roll at (a time)"
        );
    }

    #[test]
    fn leaves_other_angle_brackets_alone() {
        assert_eq!(plain("3 < 4 and 5 > 2"), "3 < 4 and 5 > 2");
        assert_eq!(plain("<not a token>"), "<not a token>");
        assert_eq!(plain("open <"), "open <");
    }

    #[test]
    fn markdown_marks_are_dropped() {
        assert_eq!(
            plain("**bold** and *italic* and __under__ ~~gone~~"),
            "bold and italic and under gone"
        );
        assert_eq!(plain("`code` here\n```\nblock\n```"), "code here block");
        assert_eq!(plain("# Title\n> quoted\n- item"), "Title quoted item");
        assert_eq!(plain("2*3*4 snake_case_name"), "2*3*4 snake_case_name");
    }

    #[test]
    fn spoilers_stay_hidden() {
        assert_eq!(
            plain("the end is ||he wins|| wow"),
            "the end is (spoiler) wow"
        );
        assert_eq!(plain("a || b"), "a || b");
    }

    #[test]
    fn links_are_shortened() {
        assert_eq!(
            plain("look https://www.youtube.com/watch?v=x"),
            "look (youtube.com link)"
        );
        assert_eq!(plain("http://example.org"), "(example.org link)");
        assert_eq!(
            plain("hidden <https://a.dev/x>\nhttps://b.io"),
            "hidden (a.dev link) (b.io link)"
        );
    }

    #[test]
    fn whitespace_is_collapsed() {
        assert_eq!(plain("  a \n\n b\t c "), "a b c");
    }
}
