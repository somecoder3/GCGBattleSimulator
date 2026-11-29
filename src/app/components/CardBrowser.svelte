<script lang="ts">
  import type { CardPool } from "../../data/cards";
  import { expandVariants, printOf } from "../../data/arts";
  import type { CardDef } from "../../data/types";
  import { cardMatcher, emptyFilter, sortCards, type CardFilter, type Ordering } from "../lib/cardfilter";
  import CardDetail from "./CardDetail.svelte";
  import CardFilters from "./CardFilters.svelte";
  import CardTile from "./CardTile.svelte";
  import CollectionsScreen from "./collections/CollectionsScreen.svelte";
  import { readView, saveView } from "../lib/collections.svelte";
  import { syncAvailable } from "../lib/sync";

  let { pool }: { pool: CardPool } = $props();

  // "Alle Karten | Collections" (not in the lab: collections belong to the PWA's account).
  let view = $state(readView());
  function show(next: typeof view) {
    view = next;
    saveView(next);
    scrollTo({ top: 0, behavior: "instant" });
  }
  const inCollections = $derived(syncAvailable && view.tab === "collections");

  let filter = $state<CardFilter>(emptyFilter());
  let ordering = $state<Ordering>({ key: "no", desc: false });
  let selected = $state<CardDef>();

  const cards = $derived(expandVariants(pool.cards, filter.variants ?? "none"));
  const filtered = $derived(sortCards(cards.filter(cardMatcher(filter)), ordering));
</script>

{#if syncAvailable}
  <div class="tabs" role="group" aria-label="Ansicht">
    <button aria-pressed={!inCollections} onclick={() => show({ ...view, tab: "cards" })}>Alle Karten</button>
    <button aria-pressed={inCollections} onclick={() => show({ ...view, tab: "collections" })}
      >Collections</button
    >
  </div>
{/if}

{#if inCollections}
  <CollectionsScreen {pool} open={view.open} onopen={(open) => show({ tab: "collections", open })} />
{:else}
  <CardFilters {cards} bind:filter bind:ordering count={filtered.length} id="cards" />

  <ul class="grid">
    {#each filtered as card (printOf(card))}
      <li><CardTile {card} variants={filter.variants ?? "none"} onselect={() => (selected = card)} /></li>
    {/each}
  </ul>
{/if}

{#if selected}
  <CardDetail card={selected} {pool} onclose={() => (selected = undefined)} />
{/if}

<style>
  .tabs {
    display: inline-flex;
    gap: 4px;
    margin-bottom: 12px;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--bg-sunken);
  }
  .tabs button {
    min-height: 34px;
    padding: 4px 16px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--text-dim);
    font-size: 14px;
  }
  .tabs button[aria-pressed="true"] {
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: 0 0 0 1px var(--line);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 14px;
  }
  @media (max-width: 600px) {
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
      gap: 8px;
    }
  }
</style>
