<script lang="ts">
  // One collection: all cards with the number of copies, changed right at the card and saved at once. Another
  // user's collection can only be viewed, watched and copied.
  import { untrack } from "svelte";
  import { expandVariants, printOf } from "../../../data/arts";
  import { cardImageUrl, type CardPool } from "../../../data/cards";
  import { collectionSize, copies, copiesOfCard, importCopies, shownPrint } from "../../../data/collections";
  import type { CardDef } from "../../../data/types";
  import { cardMatcher, emptyFilter, sortCards, type CardFilter, type Ordering } from "../../lib/cardfilter";
  import { COLLECTION_FORMATS, writeList } from "../../lib/collectionlist";
  import {
    collections,
    foreignVariants,
    setForeignVariants,
    type ShownCollection,
  } from "../../lib/collections.svelte";
  import CardDetail from "../CardDetail.svelte";
  import CardFilters from "../CardFilters.svelte";
  import CardImage from "../CardImage.svelte";
  import CollectionDialog from "./CollectionDialog.svelte";
  import CollectionImport from "./CollectionImport.svelte";
  import CountStep from "./CountStep.svelte";
  import WatchBadges from "./WatchBadges.svelte";
  import WatchButton from "./WatchButton.svelte";

  let {
    pool,
    shown,
    onclose,
    onopen,
  }: {
    pool: CardPool;
    shown: ShownCollection;
    onclose: () => void;
    onopen: (id: string) => void;
  } = $props();

  const SHOW_STEP = 120;
  const FORMAT_KEY = "gcg-battle-simulator.collection-export";
  const SHOW = [
    ["all", "Alle"],
    ["in", "Enthaltene"],
    ["out", "Fehlende"],
  ] as const;

  const c = $derived(shown.c);
  const size = $derived(collectionSize(c));

  // svelte-ignore state_referenced_locally
  let filter = $state<CardFilter>({
    ...emptyFilter(),
    variants: shown.mine ? shown.c.variants[0] : foreignVariants(shown.c),
  });
  let ordering = $state<Ordering>({ key: "no", desc: false });
  // svelte-ignore state_referenced_locally
  let show = $state<"all" | "in" | "out">(shown.mine ? "all" : "in");
  let limit = $state(SHOW_STEP);
  let detail = $state<CardDef>();
  let dialog = $state<"edit" | "import" | null>(null);
  let message = $state<string>();
  /** Counts up when the list must be put together anew although no filter changed (import). */
  let revision = $state(0);
  let format = $state<string>(readFormat());

  function readFormat(): string {
    try {
      const f = localStorage.getItem(FORMAT_KEY);
      if (f && COLLECTION_FORMATS.some((x) => x.id === f)) return f;
    } catch {
      // Storage may be unavailable (private window).
    }
    return "simple";
  }

  const variants = $derived(filter.variants ?? "none");
  const cards = $derived(expandVariants(pool.cards, variants));
  const results = $derived.by(() => {
    void revision;
    const match = cardMatcher(filter);
    // Counting a card must not move or remove it under the finger: contained or missing is looked up once.
    const now = untrack(() => c);
    const contains = (card: CardDef) =>
      (variants === "none" ? copiesOfCard(now, card.no) : copies(now, shownPrint(card))) > 0;
    return sortCards(
      cards.filter((card) => match(card) && (show === "all" || contains(card) === (show === "in"))),
      ordering,
    );
  });
  $effect(() => {
    void [filter.query, filter.selection, filter.variants, ordering, show];
    limit = SHOW_STEP;
  });

  function setVariants() {
    if (shown.mine) collections.setInfo(c.id, { variants });
    else setForeignVariants(c.id, variants);
  }

  async function copyList() {
    try {
      localStorage.setItem(FORMAT_KEY, format);
    } catch {
      // Not remembered then.
    }
    try {
      await navigator.clipboard.writeText(writeList(c, pool, format));
      message = "Liste kopiert.";
    } catch (e) {
      message = `Kopieren fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function importList(counts: Record<string, number>, mode: "add" | "replace", unknown: string[]) {
    collections.update(c.id, (x) => importCopies(x, counts, mode));
    const n = Object.values(counts).reduce((a, b) => a + b, 0);
    message =
      `${n} Karten ${mode === "add" ? "hinzugefügt" : "eingetragen"}.` +
      (unknown.length
        ? ` Nicht erkannt (${unknown.length}): ${unknown.slice(0, 8).join("; ")}${unknown.length > 8 ? " …" : ""}`
        : "");
    revision++;
  }
</script>

<section style:--tone={c.color[0]}>
  <header>
    <button class="back" onclick={onclose}><span aria-hidden="true">←</span> Collections</button>
    <div class="title">
      <h2>{c.name[0]}</h2>
      <small
        >{shown.mine ? "" : `von ${shown.ownerName} · `}{size.copies}
        {size.copies === 1 ? "Karte" : "Karten"} · {size.prints} verschiedene{c.private[0]
          ? " · 🔒 privat"
          : ""}</small
      >
    </div>
    <div class="actions">
      <WatchButton id={c.id} name={c.name[0]} text />
      {#if shown.mine}
        <button class="btn" onclick={() => (dialog = "edit")}>Bearbeiten</button>
        <button class="btn" onclick={() => (dialog = "import")}>Importieren</button>
      {:else}
        <button
          class="btn"
          onclick={() =>
            onopen(collections.create(`${c.name[0]} (Kopie)`.slice(0, 120), c.color[0], false, c))}
          >Als eigene kopieren</button
        >
      {/if}
      <span class="export">
        <select bind:value={format} aria-label="Format der Liste">
          {#each COLLECTION_FORMATS as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
        </select>
        <button class="btn" onclick={copyList}>Liste kopieren</button>
      </span>
    </div>
  </header>
  {#if message}<p class="hint" role="status">{message}</p>{/if}

  <CardFilters
    {cards}
    bind:filter
    bind:ordering
    count={results.length}
    id="collection"
    keepVariants
    onvariants={setVariants}
  />
  <div class="show" role="group" aria-label="Karten">
    {#each SHOW as [key, label] (key)}
      <button
        aria-pressed={show === key}
        onclick={() => {
          show = key;
          revision++;
        }}>{label}</button
      >
    {/each}
  </div>

  <ul class="grid">
    {#each results.slice(0, limit) as card (printOf(card))}
      {@const print = shownPrint(card)}
      {@const n = copies(c, print)}
      {@const total = variants === "none" ? copiesOfCard(c, card.no) : n}
      <li class:in={total > 0}>
        <button class="img" onclick={() => (detail = card)} aria-label="{print} {card.name} ansehen">
          <CardImage {card} src={cardImageUrl(card, "small")} />
          <WatchBadges {card} {variants} except={c.id} />
        </button>
        {#if shown.mine}
          <CountStep {n} {total} label={card.name} onset={(v) => collections.setCount(c.id, print, v)} />
        {:else}
          <span class="n">{n}{total !== n ? ` (${total})` : ""}</span>
        {/if}
      </li>
    {:else}
      <li class="none">
        {show === "in" && !size.copies ? "Diese Collection ist noch leer." : "Keine Treffer."}
      </li>
    {/each}
  </ul>
  {#if results.length > limit}
    <button class="more" onclick={() => (limit += SHOW_STEP)}
      >Weitere anzeigen ({results.length - limit})</button
    >
  {/if}
</section>

{#if detail}
  <CardDetail card={detail} {pool} collection={c.id} onclose={() => (detail = undefined)} />
{/if}

{#if dialog === "edit"}
  <CollectionDialog
    title="Collection bearbeiten"
    start={{ name: c.name[0], color: c.color[0], private: c.private[0] }}
    button="Speichern"
    onsave={(v) => collections.setInfo(c.id, v)}
    ondelete={() => {
      // Closing takes `shown` away: the id first.
      const { id } = c;
      onclose();
      collections.remove(id);
    }}
    onclose={() => (dialog = null)}
  />
{:else if dialog === "import"}
  <CollectionImport {pool} onimport={importList} onclose={() => (dialog = null)} />
{/if}

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 14px;
    margin-bottom: 14px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-left: 6px solid var(--tone);
    border-radius: 12px;
    background: linear-gradient(100deg, color-mix(in srgb, var(--tone) 14%, transparent), transparent 60%)
      var(--bg-raised);
  }
  .title {
    flex: 1 1 200px;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 19px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  small,
  .hint {
    color: var(--text-dim);
  }
  .hint {
    margin: 0 0 12px;
    font-size: 14px;
  }
  .actions,
  .export {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }
  .btn,
  .back,
  select {
    min-height: 38px;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-sunken);
    font-size: 14px;
    min-width: 0;
  }
  .back {
    border-radius: 999px;
    color: var(--text-dim);
  }
  .show {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
  }
  .show button {
    min-height: 34px;
    padding: 2px 14px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--bg-raised);
    color: var(--text-dim);
    font-size: 14px;
  }
  .show button[aria-pressed="true"] {
    border-color: var(--accent);
    color: var(--text);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 14px 12px;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }
  li:not(.in) .img {
    opacity: 0.5;
  }
  li:not(.in) .img:hover {
    opacity: 0.85;
  }
  .in .img {
    outline: 2px solid var(--tone);
    outline-offset: 1px;
    border-radius: var(--radius-card);
  }
  .img {
    position: relative;
    padding: 0;
    border: 0;
    background: none;
  }
  .n {
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  li:not(.in) .n,
  .none {
    color: var(--text-dim);
    font-weight: 400;
  }
  .none {
    grid-column: 1 / -1;
  }
  .more {
    width: 100%;
    min-height: 40px;
    margin-top: 14px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-raised);
  }
  @media (max-width: 600px) {
    header {
      gap: 8px 10px;
      padding: 10px;
    }
    .title {
      flex-basis: 130px;
    }
    .actions {
      flex: 1 1 100%;
      gap: 6px;
    }
    .actions > :global(button) {
      flex: 1 1 auto;
      padding-inline: 8px;
      font-size: 14px;
    }
    .export {
      flex: 1 1 100%;
      flex-wrap: nowrap;
      gap: 6px;
    }
    .export select {
      flex: 1;
    }
    .export .btn {
      flex: none;
    }
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
      gap: 12px 8px;
    }
  }
</style>
