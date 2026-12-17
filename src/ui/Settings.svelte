<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { Prefs } from "./prefs";
  import type { LinkState } from "../lib/discord/types";

  let {
    prefs = $bindable(),
    linkState,
    guilds,
    hasToken,
    desktop,
    error,
    onconnect,
    ondisconnect,
    onforget,
    onguild,
    onresetlooks,
    onclose,
    onopen,
  }: {
    prefs: Prefs;
    linkState: LinkState;
    guilds: { id: string; name: string }[];
    hasToken: boolean;
    desktop: boolean;
    error: string | null;
    onconnect: (token: string | null) => void;
    ondisconnect: () => void;
    onforget: () => void;
    onguild: (id: string) => void;
    onresetlooks: () => void;
    onclose: () => void;
    onopen: (url: string) => void;
  } = $props();

  type Tab = "discord" | "graphics" | "house" | "about";
  let tab = $state<Tab>("discord");
  let token = $state("");
  let confirmForget = $state(false);
  let confirmReset = $state(false);

  /** A bot token starts with the bot's id in base64, which is also its application id. */
  function appIdFrom(t: string): string | null {
    const first = t.trim().split(".")[0];
    if (!first) return null;
    try {
      const id = atob(first.replace(/-/g, "+").replace(/_/g, "/"));
      return /^\d{15,22}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }
  let appId = $derived(appIdFrom(token));
  // View channels + read message history: all the bot needs.
  let invite = $derived(appId ? `https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot&permissions=66560` : null);

  const TABS: { id: Tab; label: string }[] = [
    { id: "discord", label: "Discord" },
    { id: "graphics", label: "Graphics" },
    { id: "house", label: "House" },
    { id: "about", label: "About" },
  ];
</script>

<div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="panel settings" role="dialog" aria-modal="true" aria-label="Settings">
    <nav>
      <h2>Settings</h2>
      {#each TABS as t}
        <button class:active={tab === t.id} onclick={() => (tab = t.id)}>{t.label}</button>
      {/each}
    </nav>
    <section>
      <button class="plain close" aria-label="Close settings" onclick={onclose}><Icon name="close" /></button>

      {#if tab === "discord"}
        <h3>Discord</h3>
        {#if !desktop}
          <p class="note">This is the online demo with pretend people. Download the desktop app to see your own server.</p>
          <button class="primary" onclick={() => onopen("https://github.com/NathanDSanta/District/releases/latest")}>Get the app</button>
        {:else}
          <div class="status-line" data-kind={linkState.kind}>
            <span class="dot"></span>
            {#if linkState.kind === "connected"}Connected to <b>{linkState.guildName}</b>
            {:else if linkState.kind === "connecting"}Connecting…
            {:else if linkState.kind === "demo"}Showing the demo house
            {:else}Not connected{#if linkState.reason}: {linkState.reason}{/if}{/if}
          </div>
          {#if error}<p class="error">{error}</p>{/if}

          {#if linkState.kind === "connected" || linkState.kind === "connecting"}
            {#if guilds.length > 1}
              <label class="field">
                <span>Server</span>
                <select value={linkState.kind === "connected" ? linkState.guildId : ""} onchange={(e) => onguild((e.target as HTMLSelectElement).value)}>
                  {#each guilds as g}<option value={g.id}>{g.name}</option>{/each}
                </select>
                <small>Which server's people live in the house.</small>
              </label>
            {/if}
            <button onclick={ondisconnect}>Disconnect</button>
          {:else if hasToken}
            <button class="primary" onclick={() => onconnect(null)}>Connect</button>
          {:else}
            <ol class="steps">
              <li>Open the <button class="link" onclick={() => onopen("https://discord.com/developers/applications")}>Discord developer portal</button> and create an application.</li>
              <li>In <b>Bot</b>, turn on <b>Presence</b>, <b>Server Members</b> and <b>Message Content</b> intents, then copy the token.</li>
              <li>Paste it here. It stays on this computer only.</li>
            </ol>
            <label class="field">
              <span>Bot token</span>
              <input type="password" bind:value={token} placeholder="Paste the bot token" autocomplete="off" spellcheck="false" />
            </label>
            {#if invite}
              <p class="note">Then <button class="link" onclick={() => onopen(invite!)}>add the bot to your server</button> (it only needs to read).</p>
            {/if}
            <button class="primary" disabled={!token.trim()} onclick={() => onconnect(token.trim())}>Connect</button>
          {/if}

          {#if hasToken}
            <div class="danger">
              <h4>Danger zone</h4>
              {#if confirmForget}
                <p>Delete the saved bot token from this computer?</p>
                <button class="danger-btn" onclick={() => { confirmForget = false; onforget(); }}>Delete token</button>
                <button onclick={() => (confirmForget = false)}>Keep it</button>
              {:else}
                <button class="danger-btn" onclick={() => (confirmForget = true)}>Forget bot token</button>
              {/if}
            </div>
          {/if}
        {/if}
      {:else if tab === "graphics"}
        <h3>Graphics</h3>
        <label class="field">
          <span>Quality</span>
          <select bind:value={prefs.quality}>
            <option value="high">High</option>
            <option value="balanced">Balanced</option>
            <option value="low">Low</option>
          </select>
          <small>Lower it on laptops or while playing games.</small>
        </label>
        <label class="field">
          <span>Time of day</span>
          <select bind:value={prefs.time}>
            <option value="auto">Follow my clock</option>
            <option value="day">Always day</option>
            <option value="sunset">Always sunset</option>
            <option value="night">Always night</option>
          </select>
          <small>Lamps come on and the sky changes as it gets late.</small>
        </label>
        <label class="check"><input type="checkbox" bind:checked={prefs.cutaway} /> <span>Lower walls in front of the camera<small>See into every room from outside.</small></span></label>
      {:else if tab === "house"}
        <h3>House</h3>
        <label class="check"><input type="checkbox" bind:checked={prefs.showOffline} /> <span>Show offline people<small>They rest somewhere cosy with a grey circle.</small></span></label>
        <label class="check"><input type="checkbox" bind:checked={prefs.showBots} /> <span>Show bots<small>Bots get characters too.</small></span></label>
        <label class="check"><input type="checkbox" bind:checked={prefs.chatLog} /> <span>Show recent messages<small>A small log in the corner, next to the speech bubbles.</small></span></label>
        <div class="danger">
          <h4>Danger zone</h4>
          {#if confirmReset}
            <p>Give everyone a new random character?</p>
            <button class="danger-btn" onclick={() => { confirmReset = false; onresetlooks(); }}>Shuffle everyone</button>
            <button onclick={() => (confirmReset = false)}>Cancel</button>
          {:else}
            <button class="danger-btn" onclick={() => (confirmReset = true)}>Shuffle all characters</button>
          {/if}
        </div>
      {:else}
        <h3>About</h3>
        <p>District shows the people of your Discord server living together in a cosy house. It reads your server through a bot you own and never sends anything.</p>
        <p class="note">Characters by the VRoid Project, animations by Quaternius, furniture by Kay Lousberg and Kenney. All free to share; see the credits file for details.</p>
        <button onclick={() => onopen("https://github.com/NathanDSanta/District")}>Project page</button>
      {/if}
    </section>
  </div>
</div>
