<script lang="ts">
  import { collections } from "../../lib/collections.svelte";

  let { id, name, text = false }: { id: string; name: string; text?: boolean } = $props();
  const on = $derived(collections.isWatched(id));
</script>

<button
  class:on
  aria-pressed={on}
  aria-label="„{name}“ beobachten"
  title={on ? "Wird an den Karten angezeigt" : "Anzahl an den Karten anzeigen"}
  onclick={() => collections.watch(id, !on)}
>
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" fill={on ? "currentColor" : "none"} />
    {#if !on}<path d="M4 20 20 4" />{/if}
  </svg>
  {#if text}<span>{on ? "Beobachtet" : "Beobachten"}</span>{/if}
</button>

<style>
  button {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 40px;
    min-height: 38px;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-sunken);
    color: var(--text-dim);
  }
  button.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  svg {
    width: 20px;
    height: 20px;
  }
</style>
