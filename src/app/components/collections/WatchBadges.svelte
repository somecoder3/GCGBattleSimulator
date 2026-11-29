<script lang="ts">
  // The counts of a card in the watched collections: small labels in the colour of each collection, in the
  // corner of a card image (its parent is positioned) or in a row ("inline").
  import type { VariantMode } from "../../../data/arts";
  import { countLabel } from "../../../data/collections";
  import type { CardDef } from "../../../data/types";
  import { collections, inkOn, titleOf } from "../../lib/collections.svelte";

  let {
    card,
    variants,
    inline = false,
    except,
  }: {
    card: CardDef;
    /** Variant filter of the list: with variants hidden "2(3)" counts all printings too. */
    variants: VariantMode;
    inline?: boolean;
    /** Collection not shown (the one that is open). */
    except?: string;
  } = $props();

  const badges = $derived(
    collections.watched.flatMap((s) => {
      const label = s.c.id === except ? undefined : countLabel(s.c, card, variants);
      return label ? [{ s, label }] : [];
    }),
  );
</script>

{#if badges.length}
  <span class="badges" class:inline>
    {#each badges as { s, label } (s.c.id)}
      <span
        class="badge"
        style:--tone={s.c.color[0]}
        style:--ink={inkOn(s.c.color[0])}
        title="{titleOf(s)}: {label.replace(/\((\d+)\)/, ' (alle Drucke: $1)')}"
      >
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <rect x="1" y="1.5" width="6" height="8" rx="1.2" fill="none" stroke="currentColor" />
          <rect x="4.5" y="3" width="6" height="8" rx="1.2" fill="currentColor" />
        </svg>
        <span class="sr">{titleOf(s)}: </span>{label}
      </span>
    {/each}
  </span>
{/if}

<style>
  .badges {
    position: absolute;
    z-index: 1;
    top: 3px;
    right: 3px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    max-height: calc(100% - 6px);
    overflow: hidden;
  }
  .badges.inline {
    position: static;
    flex: none;
    flex-direction: row;
    max-height: none;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px 1px 4px;
    border: 1px solid rgb(0 0 0 / 55%);
    border-radius: 999px;
    background: var(--tone);
    color: var(--ink);
    box-shadow: 0 1px 4px rgb(0 0 0 / 50%);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  svg {
    width: 11px;
    height: 11px;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
