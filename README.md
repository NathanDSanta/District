# District

Your Discord server, living together in a cosy house.

District runs next to the normal Discord app. Everyone in your server gets
their own anime-style character, picked at random and kept. They wander the
house on their own: they sit on the sofa, read in the library, play at the
arcade, cook, garden and dance. When someone writes in the server, their words
pop up above their head, and a soft circle under their feet shows if they are
online, idle or busy.

![The house in the afternoon](docs/screenshots/house-day.png)

| | |
| --- | --- |
| ![Living room close-up](docs/screenshots/living-room.png) | ![Sunset](docs/screenshots/house-sunset.png) |
| ![Night](docs/screenshots/night.png) | ![People list](docs/screenshots/people.png) |

## What is in the house

- **Nine furnished rooms**: bedroom, bathroom, library, studio, game room,
  kitchen, dining room, living room and a sunroom, plus a garden with trees,
  flower beds, hedges, a pond and a bench. There is a Christmas tree in December.
- **Characters** in the Genshin and Star Rail style: 11 VRoid models with
  6 outfit and 6 hair colourways each, with walking, sitting, talking, dancing,
  kneeling and more. Each person keeps the same character; you can re-roll anyone.
- **Speech bubbles** with mentions, emoji, spoilers and links cleaned up.
- **Status circles**: green online, amber idle, red do not disturb, grey offline.
- **Day and night** that follow your clock, with lamps that come on in the evening.
- Walls in front of the camera lower themselves so you can see into every room.

## Get it

Download the latest release from the
[Releases page](https://github.com/NathanDSanta/District/releases/latest):

- **Linux** (CachyOS, Manjaro, any distribution): the `.AppImage` runs anywhere.
  Make it executable (`chmod +x District_*.AppImage`) and open it. There are
  also `.deb` and `.rpm` packages.
- **Windows**: run the `-setup.exe` installer. It installs for your user only.

There is also an [online demo](https://nathandsanta.github.io/District/) with
pretend people, to see the house without setting anything up.

## Connect your server

District reads your server through a small bot that you own. It only reads:
it never sends messages, and the token never leaves your computer.

1. Open the [Discord developer portal](https://discord.com/developers/applications)
   and create an application (any name, for example "District").
2. Under **Bot**, turn on the three **Privileged Gateway Intents**:
   Presence, Server Members and Message Content. Then press **Reset Token** and
   copy the token.
3. In District, open **Settings**, then **Discord**, and paste the token.
   An **add the bot to your server** link appears: open it, pick your server,
   and confirm. The bot only asks to view channels and read message history.
4. Press **Connect**. Your people move in.

If the bot is in more than one server, pick which one lives in the house in
Settings. To remove the token, use **Forget bot token** in the Danger zone.

The token is saved in your user settings folder (`~/.config/io.github.nathandsanta.district/`
on Linux, `%APPDATA%\io.github.nathandsanta.district\` on Windows) in a file
only your user can read.

## Build it yourself

You need [Node.js](https://nodejs.org) 22 and [Rust](https://rustup.rs). On
Linux, also the WebKitGTK development packages:

```sh
# Arch, CachyOS, Manjaro
sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg
# Debian, Ubuntu
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then:

```sh
npm ci
npm run dev          # the house in a browser, with demo people
npm run tauri dev    # the desktop app
npm run tauri build  # installers, in target/release/bundle
```

Checks that CI runs:

```sh
npm run check && npm test
cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace
```

## How it is made

- `src/lib/world`: the house plan, materials, furniture placement and garden.
- `src/lib/characters`: loading VRoid characters, colourways, and retargeting
  the animation library onto them.
- `src/lib/nav` and `src/lib/people`: path finding, what each person decides
  to do, bubbles and name tags.
- `src/lib/discord`: the event shapes and the demo server.
- `crates/district-core`: the Rust side of Discord (connection, members,
  statuses, message clean-up, saved settings).
- `src-tauri`: the desktop window and the commands the page calls.

Built with [three.js](https://threejs.org), [three-vrm](https://github.com/pixiv/three-vrm),
[Svelte](https://svelte.dev), [Tauri](https://tauri.app) and [Twilight](https://twilight.rs).

## Credits

Characters by the VRoid Project (pixiv), animations by Quaternius, furniture by
Kay Lousberg (KayKit) and Kenney. All of them allow sharing and changes. The
full list, with licences, is in [CREDITS.md](CREDITS.md).

## Contributing

Work happens on `develop` through pull requests; `main` only holds released
versions. Commits follow [Conventional Commits](https://www.conventionalcommits.org),
versions follow [SemVer](https://semver.org), and changes are noted in
[CHANGELOG.md](CHANGELOG.md).

## Licence

The code is under the [MIT licence](LICENSE). Assets keep their own licences,
listed in [CREDITS.md](CREDITS.md).
