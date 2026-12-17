<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { IconName } from "./icons";
  let { icon, label, active = false, onclick }: { icon: IconName; label: string; active?: boolean; onclick: () => void } = $props();
</script>

<button class="icon-button" class:active aria-label={label} aria-pressed={active} {onclick}>
  <Icon name={icon} />
  <span class="tip">{label}</span>
</button>
