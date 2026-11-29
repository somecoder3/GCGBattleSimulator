<script lang="ts">
  // "Varianten" of the deck builder: every card of the deck that has variants, the standard card on the left,
  // its variants on the right. "+" on a variant turns a standard copy into it, "−" turns it back; on the
  // standard card they add or remove a copy.
  import { printOf, variantsOf, withArt } from "../../../data/arts";
  import { cardImageUrl } from "../../../data/cards";
  import type { CardDef } from "../../../data/types";
  import { modal } from "../../lib/modal";
  import CardImage from "../CardImage.svelte";

  let {
    cards,
    max,
    total,
    count,
    onchange,
    onswap,
    ondetail,
    onclose,
  }: {
    cards: readonly CardDef[];
    /** Copies of a card allowed, all printings together. */
    max: number;
    /** Copies of a card, all printings together. */
    total: (no: string) => number;
    /** Copies of one printing. */
    count: (id: string) => number;
    /** Adds or removes a copy of a printing. */
    onchange: (id: string, delta: 1 | -1) => void;
    /** Turns a standard copy into the variant or back. */
    onswap: (id: string, delta: 1 | -1) => void;
    ondetail: (card: CardDef) => void;
    onclose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  $effect(() => {
    if (dialog.open) return;
    dialog.showModal();
    dialog.focus({ preventScroll: true });
  });
</script>

{#snippet print(
  card: CardDef,
  label: string,
  canRemove: boolean,
  canAdd: boolean,
  step: (delta: 1 | -1) => void,
)}
  {@const n = count(printOf(card))}
  <div class="print" class:in={n > 0}>
    <button class="img" onclick={() => ondetail(card)} aria-label="{printOf(card)} ansehen">
      <CardImage {card} src={cardImageUrl(card, "small")} />
    </button>
    <small class="label">{label}</small>
    <div class="step" role="group" aria-label="{card.name} ({label}): Anzahl im Deck">
      <button onclick={() => step(-1)} disabled={!canRemove} aria-label="Eine weniger">−</button>
      <span class="count" aria-live="polite">{n}</span>
      <button onclick={() => step(1)} disabled={!canAdd} aria-label="Eine mehr">+</button>
    </div>
  </div>
{/snippet}

<dialog
  bind:this={dialog}
  use:modal
  tabindex="-1"
  {onclose}
  onclick={(e) => e.target === dialog && dialog.close()}
  aria-labelledby="variants-title"
>
  <header>
    <div>
      <h2 id="variants-title">Varianten</h2>
      <p>+ bei einer Variante tauscht eine Standardkarte um, − tauscht sie zurück.</p>
    </div>
    <button class="close" onclick={() => dialog.close()} aria-label="Schließen">✕</button>
  </header>
  <div class="list">
    <div class="heads" aria-hidden="true"><span>Standard</span><span>Varianten</span></div>
    {#each cards as card (card.no)}
      {@const standard = count(card.no)}
      {@const all = total(card.no)}
      <section aria-label={card.name}>
        <h3>{card.name} <small>{card.no} · {all} im Deck</small></h3>
        <div class="cols">
          {@render print(
            withArt(card, 0),
            card.printings[0]?.rarity ?? "",
            standard > 0,
            all < max,
            (delta) => onchange(card.no, delta),
          )}
          <div class="variants">
            {#each variantsOf(card) as p (p.id)}
              {@const variant = withArt(card, p.alt)}
              {@const n = count(printOf(variant))}
              {@render print(variant, `ALT${p.alt} · ${p.rarity}`, n > 0, standard > 0 && n < max, (delta) =>
                onswap(printOf(variant), delta),
              )}
            {/each}
          </div>
        </div>
      </section>
    {/each}
  </div>
</dialog>

<style>
  dialog {
    --w: 112px;
    width: min(860px, calc(100vw - 32px));
    height: min(860px, calc(100dvh - 32px));
    max-height: none;
    padding: 0;
    overflow: hidden;
    outline: 0;
    border: 1px solid var(--line);
    border-radius: 16px;
    background: var(--bg-raised);
    color: var(--text);
    box-shadow: var(--shadow);
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
    animation: pop 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.15);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 65%);
    backdrop-filter: blur(3px);
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(0.96) translateY(10px);
    }
  }
  header {
    flex: none;
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px 12px;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    margin: 0;
    font-size: 18px;
  }
  p {
    margin: 2px 0 0;
    color: var(--text-dim);
    font-size: 13px;
  }
  .close {
    flex: none;
    width: 40px;
    height: 40px;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: var(--bg-sunken);
  }
  .list {
    flex: 1;
    min-height: 0;
    padding: 0 18px 18px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .heads,
  .cols {
    display: grid;
    grid-template-columns: var(--w) minmax(0, 1fr);
    gap: 28px;
  }
  .heads {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: 10px 0 8px;
    background: var(--bg-raised);
    color: var(--text-dim);
    font-size: 13px;
    font-weight: 600;
  }
  section {
    padding: 10px 0 16px;
    border-top: 1px solid var(--line);
  }
  h3 {
    margin: 0 0 8px;
    font-size: 14px;
  }
  h3 small {
    color: var(--text-dim);
    font-weight: 400;
  }
  .variants {
    display: grid;
    grid-template-columns: repeat(auto-fill, var(--w));
    gap: 14px 12px;
  }
  .print {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .img {
    padding: 0;
    border: 0;
    border-radius: var(--radius-card);
    background: none;
  }
  .print:not(.in) .img {
    opacity: 0.55;
  }
  .print.in .img {
    outline: 2px solid rgb(79 195 255 / 70%);
    outline-offset: 1px;
  }
  .label {
    color: var(--text-dim);
    font-size: 12px;
    text-align: center;
  }
  .step {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg-sunken);
  }
  .step button {
    min-height: 36px;
    border: 0;
    background: none;
    font-size: 18px;
    line-height: 1;
  }
  .step button:hover:not(:disabled) {
    background: rgb(79 195 255 / 14%);
  }
  .step button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .count {
    min-width: 20px;
    text-align: center;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  @media (max-width: 700px) {
    dialog {
      --w: 96px;
      width: calc(100vw - 16px);
      height: calc(100dvh - 16px);
    }
    header {
      padding: 12px 12px 10px;
    }
    .list {
      padding: 0 12px 12px;
    }
    .heads,
    .cols {
      gap: 14px;
    }
    .variants {
      grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
      gap: 12px 8px;
    }
  }
</style>
