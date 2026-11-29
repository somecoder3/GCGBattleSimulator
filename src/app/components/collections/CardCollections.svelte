<script lang="ts">
  // Card detail: copies of the shown printing in the watched collections and the open one; own ones can be
  // changed here.
  import { printId } from "../../../data/arts";
  import { copies, copiesOfCard } from "../../../data/collections";
  import type { CardDef } from "../../../data/types";
  import { collections, titleOf } from "../../lib/collections.svelte";
  import CountStep from "./CountStep.svelte";

  let { card, alt, current }: { card: CardDef; alt: number; current?: string } = $props();

  const list = $derived.by(() => {
    const open = current ? collections.get(current) : undefined;
    return [...(open ? [open] : []), ...collections.watched.filter((s) => s.c.id !== current)];
  });
  const print = $derived(printId(card.no, alt));
</script>

{#if list.length}
  <section aria-label="Collections">
    {#each list as s (s.c.id)}
      {@const n = copies(s.c, print)}
      {@const total = copiesOfCard(s.c, card.no)}
      <div class="row">
        <i style:background={s.c.color[0]}></i>
        <span class="name">{titleOf(s)}{alt ? ` · ALT${alt}` : ""}</span>
        {#if total !== n}<small>alle Drucke: {total}</small>{/if}
        {#if s.mine}
          <CountStep {n} label={titleOf(s)} onset={(v) => collections.setCount(s.c.id, print, v)} />
        {:else}
          <strong>{n}</strong>
        {/if}
      </div>
    {/each}
  </section>
{/if}

<style>
  section {
    display: grid;
    gap: 6px;
    margin-top: 12px;
    font-size: 14px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  i {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 4px;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  small {
    color: var(--text-dim);
  }
  strong {
    min-width: 36px;
    text-align: center;
  }
  .row :global(.step) {
    width: 128px;
  }
</style>
