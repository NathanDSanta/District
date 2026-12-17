<script lang="ts">
  import Icon from "./Icon.svelte";
  import { STATUS_LABEL, type Member, type Status } from "../lib/discord/types";

  let {
    members,
    following,
    onfollow,
    onreroll,
    onclose,
  }: {
    members: Member[];
    following: string | null;
    onfollow: (id: string | null) => void;
    onreroll: (id: string) => void;
    onclose: () => void;
  } = $props();

  const ORDER: Record<Status, number> = { online: 0, idle: 1, dnd: 2, offline: 3 };
  let sorted = $derived(
    [...members].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name)),
  );
</script>

<aside class="panel members" aria-label="People">
  <header>
    <h2>People <span class="count">{members.filter((m) => m.status !== "offline").length} here</span></h2>
    <button class="plain" aria-label="Close" onclick={onclose}><Icon name="close" size={18} /></button>
  </header>
  <ul>
    {#each sorted as m (m.id)}
      <li class:following={following === m.id} class:offline={m.status === "offline"}>
        <button class="row" onclick={() => onfollow(following === m.id ? null : m.id)} title={following === m.id ? "Stop following" : "Follow with the camera"}>
          <span class="avatar">
            {#if m.avatarUrl}<img src={m.avatarUrl} alt="" />{:else}{m.name.slice(0, 1).toUpperCase()}{/if}
            <span class="dot" data-status={m.status}></span>
          </span>
          <span class="who">
            <span class="nm">{m.name}</span>
            <span class="st">{STATUS_LABEL[m.status]}</span>
          </span>
          {#if following === m.id}<Icon name="eye" size={16} />{/if}
        </button>
        <button class="plain reroll" title="Give a new random character" aria-label="New character for {m.name}" onclick={() => onreroll(m.id)}>
          <Icon name="dice" size={16} />
        </button>
      </li>
    {/each}
  </ul>
</aside>
