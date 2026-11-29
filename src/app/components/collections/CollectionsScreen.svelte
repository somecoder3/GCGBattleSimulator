<script lang="ts">
  // Collections: own ones and those of the other signed-in users, to open, watch, make new ones.
  import type { CardPool } from "../../../data/cards";
  import { collectionSize } from "../../../data/collections";
  import { COLLECTION_COLORS, collections, type ShownCollection } from "../../lib/collections.svelte";
  import CollectionDialog from "./CollectionDialog.svelte";
  import CollectionEditor from "./CollectionEditor.svelte";
  import WatchButton from "./WatchButton.svelte";

  let { pool, open, onopen }: { pool: CardPool; open?: string; onopen: (id: string | undefined) => void } =
    $props();

  let creating = $state(false);

  const opened = $derived(open ? collections.get(open) : undefined);
  const groups = $derived.by(() => {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- only used while computing
    const owners = new Map<string, ShownCollection[]>();
    for (const s of collections.shared)
      owners.set(s.ownerName ?? "", [...(owners.get(s.ownerName ?? "") ?? []), s]);
    return [
      { label: "Meine Collections", list: collections.own },
      ...[...owners].map(([name, list]) => ({ label: `Collections von ${name}`, list })),
    ];
  });
  /** A colour not used yet. */
  const nextColor = $derived(
    COLLECTION_COLORS.find((c) => !collections.own.some((s) => s.c.color[0] === c)) ?? COLLECTION_COLORS[0]!,
  );
</script>

{#if opened}
  {#key opened.c.id}
    <CollectionEditor {pool} shown={opened} onclose={() => onopen(undefined)} {onopen} />
  {/key}
{:else}
  <section>
    <header>
      <p>
        Karten zählen, die du hast, suchst oder tauschst. Beobachtete Collections (Auge) zeigen ihre Anzahl an
        den Karten, auch im Deckbau.
      </p>
      <button class="btn primary" onclick={() => (creating = true)}>＋ Neue Collection</button>
    </header>
    {#if collections.storageError}
      <p class="warn" role="alert">Speichern im Browser nicht möglich: {collections.storageError}</p>
    {/if}
    {#each groups as g (g.label)}
      <h2>{g.label}</h2>
      <ul>
        {#each g.list as s (s.c.id)}
          {@const size = collectionSize(s.c)}
          <li style:--tone={s.c.color[0]}>
            <button class="open" onclick={() => onopen(s.c.id)}>
              <strong>{s.c.name[0]}</strong>
              <small
                >{size.copies}
                {size.copies === 1 ? "Karte" : "Karten"} · {size.prints} verschiedene{s.c.private[0]
                  ? " · 🔒 privat"
                  : ""}</small
              >
            </button>
            <WatchButton id={s.c.id} name={s.c.name[0]} />
          </li>
        {:else}
          <li class="empty">Noch keine Collection.</li>
        {/each}
      </ul>
    {/each}
  </section>
{/if}

{#if creating}
  <CollectionDialog
    title="Neue Collection"
    start={{ name: "", color: nextColor, private: false }}
    button="Anlegen"
    onsave={(v) => onopen(collections.create(v.name, v.color, v.private))}
    onclose={() => (creating = false)}
  />
{/if}

<style>
  section {
    max-width: 1000px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  p {
    flex: 1 1 320px;
    margin: 0;
    color: var(--text-dim);
    font-size: 14px;
  }
  .warn {
    margin-top: 12px;
    color: #ffd166;
  }
  .btn {
    min-height: 40px;
    padding: 6px 16px;
    border: 0;
    border-radius: 10px;
    background: var(--accent-strong);
    color: #fff;
    font-weight: 600;
  }
  h2 {
    margin: 24px 0 10px;
    font-size: 16px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
    gap: 10px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding-right: 10px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-left: 6px solid var(--tone, var(--line));
    border-radius: 12px;
    background: linear-gradient(100deg, color-mix(in srgb, var(--tone) 14%, transparent), transparent 60%)
      var(--bg-raised);
  }
  .empty {
    padding: 14px;
    background: none;
    color: var(--text-dim);
  }
  .open {
    flex: 1;
    min-width: 0;
    padding: 14px;
    border: 0;
    background: none;
    text-align: left;
  }
  .open strong {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .open small {
    color: var(--text-dim);
  }
</style>
