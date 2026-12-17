<script lang="ts">
  import { onMount } from "svelte";
  import { HouseApp } from "./lib/app";
  import { DemoServer } from "./lib/discord/demo";
  import { inTauri, link, listenDiscord } from "./lib/discord/link";
  import type { DiscordEvent, LinkState, Member } from "./lib/discord/types";
  import IconButton from "./ui/IconButton.svelte";
  import Members from "./ui/Members.svelte";
  import Settings from "./ui/Settings.svelte";
  import { HOURS, loadPrefs, savePrefs, type Prefs } from "./ui/prefs";

  const desktop = inTauri();
  let host: HTMLDivElement;
  let app: HouseApp | null = null;
  let demo: DemoServer | null = null;

  let loading = $state("Opening the door");
  let failed = $state<string | null>(null);
  let prefs = $state<Prefs>(loadPrefs());
  let linkState = $state<LinkState>({ kind: "demo" });
  let guilds = $state<{ id: string; name: string }[]>([]);
  let hasToken = $state(false);
  let error = $state<string | null>(null);
  let members = $state<Member[]>([]);
  let following = $state<string | null>(null);
  let showMembers = $state(false);
  let showSettings = $state(false);
  let log = $state<{ id: number; name: string; text: string }[]>([]);
  let logId = 0;

  let title = $derived(linkState.kind === "connected" ? linkState.guildName : linkState.kind === "demo" ? "Demo house" : "District");

  function startDemo() {
    if (demo || !app) return;
    demo = new DemoServer((e) => app?.handle(e));
    demo.start();
  }

  function stopDemo() {
    demo?.stop();
    demo = null;
  }

  function onDiscord(e: DiscordEvent) {
    if (!app) return;
    if (e.type === "state") {
      const was = linkState.kind;
      linkState = e.state;
      if (e.state.kind === "connected" || e.state.kind === "connecting") {
        error = null;
        if (demo) {
          stopDemo();
          app.handle({ type: "snapshot", members: [] });
        }
      } else if (e.state.kind === "disconnected" && was !== "demo") {
        if (e.state.reason) error = e.state.reason;
        app.handle({ type: "snapshot", members: [] });
        startDemo();
      }
      return;
    }
    if (e.type === "guilds") {
      guilds = e.guilds;
      return;
    }
    app.handle(e);
  }

  function applyPrefs(p: Prefs) {
    if (!app) return;
    app.setQuality(p.quality);
    app.cutaway = p.cutaway;
    app.setHour(p.time === "auto" ? null : HOURS[p.time]);
    app.people.options = { ...app.people.options, showOffline: p.showOffline, showBots: p.showBots };
    app.people.refresh();
    savePrefs(p);
  }

  $effect(() => {
    // Track every field so any change is applied and saved.
    const snapshot = { ...prefs };
    applyPrefs(snapshot);
  });

  async function connect(token: string | null) {
    error = null;
    try {
      await link.connect(token, null);
      hasToken = true;
    } catch (e) {
      error = String(e);
    }
  }

  async function disconnect() {
    await link.disconnect().catch((e) => (error = String(e)));
  }

  async function forget() {
    await link.forget().catch((e) => (error = String(e)));
    hasToken = false;
  }

  function follow(id: string | null) {
    following = id;
    app?.follow(id);
  }

  function resetLooks() {
    for (const m of members) app?.people.rerollLook(m.id);
  }

  /**
   * Hooks used by the screenshot script in CI and docs: ?cam=x,y,z,tx,ty,tz
   * places the camera, and window.__ready turns true once the demo house is
   * full. Harmless in normal use.
   */
  function exposeForScreenshots(a: HouseApp, params: URLSearchParams) {
    const w = window as unknown as { __app?: HouseApp; __ready?: boolean };
    w.__app = a;
    const cam = params.get("cam")?.split(",").map(Number);
    if (cam?.length === 6 && cam.every(Number.isFinite)) {
      a.stage.camera.position.set(cam[0], cam[1], cam[2]);
      a.stage.controls.target.set(cam[3], cam[4], cam[5]);
    }
    const wait = window.setInterval(() => {
      if (a.members().filter((m) => m.status !== "offline").length >= 8 && [...a.people.residents()].length >= 8) {
        window.clearInterval(wait);
        w.__ready = true;
      }
    }, 250);
  }

  onMount(() => {
    let unlisten: (() => void) | null = null;
    let timer = 0;
    (async () => {
      try {
        app = new HouseApp(host, "./assets/");
        const params = new URLSearchParams(location.search);
        if (params.has("hour")) app.setHour(Number(params.get("hour")));
        await app.load((t) => (loading = t));
        app.people.onSay = (m, text) => {
          if (!prefs.chatLog) return;
          log = [...log.slice(-2), { id: ++logId, name: m.name, text }];
        };
        applyPrefs(prefs);
        if (params.has("hour")) app.setHour(Number(params.get("hour")));
        loading = "";
        exposeForScreenshots(app, params);
        timer = window.setInterval(() => {
          if (app) members = app.members();
        }, 1000);
        if (desktop) {
          unlisten = await listenDiscord(onDiscord);
          const cfg = await link.config();
          hasToken = cfg.hasToken;
          if (cfg.hasToken && cfg.autoConnect) await connect(null);
          else startDemo();
        } else {
          startDemo();
        }
      } catch (e) {
        console.error(e);
        failed = e instanceof Error ? e.message : String(e);
      }
    })();
    return () => {
      unlisten?.();
      stopDemo();
      window.clearInterval(timer);
    };
  });
</script>

<div class="viewport" bind:this={host}></div>

{#if loading || failed}
  <div class="loading" class:failed>
    <div class="spinner"></div>
    <p>{failed ? `Something went wrong: ${failed}` : loading}</p>
  </div>
{:else}
  <header class="hud top">
    <div class="title">
      <span class="pill" data-kind={linkState.kind}><span class="dot"></span>{linkState.kind === "connected" ? "Live" : linkState.kind === "connecting" ? "Connecting" : linkState.kind === "demo" ? "Demo" : "Offline"}</span>
      <h1>{title}</h1>
      <span class="sub">{members.filter((m) => m.status !== "offline").length} at home</span>
    </div>
  </header>

  {#if prefs.chatLog && log.length}
    <ol class="hud chatlog" aria-label="Recent messages">
      {#each log as l (l.id)}
        <li><b>{l.name}</b> {l.text}</li>
      {/each}
    </ol>
  {/if}

  <nav class="hud toolbar" aria-label="View">
    <IconButton icon="people" label="People" active={showMembers} onclick={() => (showMembers = !showMembers)} />
    <IconButton icon="walls" label="Lower walls" active={prefs.cutaway} onclick={() => (prefs.cutaway = !prefs.cutaway)} />
    <IconButton icon="home" label="Whole house" onclick={() => { follow(null); app?.stage.resetView(); }} />
    <IconButton icon="settings" label="Settings" onclick={() => (showSettings = true)} />
  </nav>

  {#if showMembers}
    <Members {members} {following} onfollow={follow} onreroll={(id) => app?.people.rerollLook(id)} onclose={() => (showMembers = false)} />
  {/if}

  {#if showSettings}
    <Settings
      bind:prefs
      {linkState}
      {guilds}
      {hasToken}
      {desktop}
      {error}
      onconnect={connect}
      ondisconnect={disconnect}
      onforget={forget}
      onguild={(id) => link.selectGuild(id).catch((e) => (error = String(e)))}
      onresetlooks={resetLooks}
      onclose={() => (showSettings = false)}
      onopen={(url) => link.openUrl(url)}
    />
  {/if}
{/if}
