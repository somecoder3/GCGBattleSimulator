// Variants (alternative printings) in a deck. A printing has the id of GCGDB: "GD06-002" is the standard
// printing, "GD06-002-ALT1" a variant. In the game all printings are the same card (2-1-1), so a deck list
// keeps plain card numbers and only notes beside them how many copies are variants (`DeckList.arts`). Rules,
// AI, simulator and deck checks never look at it.

import type { DeckList } from "../engine/types";
import type { CardDef } from "./types";

/** Copies per card number (all printings together) and, of these, copies per variant. */
export interface ArtCounts {
  counts: Record<string, number>;
  arts: Record<string, number>;
}

/** "GD06-002-ALT1" → card number and alt (0 = standard). Also reads the official "GD06-002_p1". */
export function parsePrint(id: string): { no: string; alt: number } {
  const m = /^(.+?)(?:-ALT|_P)(\d+)$/.exec(id.trim().toUpperCase());
  return m ? { no: m[1]!, alt: Number(m[2]) } : { no: id.trim().toUpperCase(), alt: 0 };
}

export const printId = (no: string, alt: number) => (alt ? `${no}-ALT${alt}` : no);
export const printOf = (card: CardDef) => printId(card.no, card.art ?? 0);

/** Copies of the card that are variants. */
export function variantCount(d: ArtCounts, no: string): number {
  let n = 0;
  for (const [id, k] of Object.entries(d.arts)) if (parsePrint(id).no === no) n += k;
  return n;
}

/** Copies of one printing. */
export function printCount(d: ArtCounts, id: string): number {
  const { no, alt } = parsePrint(id);
  return alt ? (d.arts[id] ?? 0) : Math.max(0, (d.counts[no] ?? 0) - variantCount(d, no));
}

const put = (map: Record<string, number>, key: string, n: number) => {
  const { [key]: _, ...rest } = map;
  // Keeps the place of an existing entry (the order of the list decides the cards' ids in a game).
  return n > 0 ? { ...map, [key]: n } : rest;
};

/** One copy more or less of exactly this printing; unchanged if there is none to take or no room (`max`). */
export function changePrint(d: ArtCounts, id: string, delta: 1 | -1, max: number): ArtCounts {
  const { no, alt } = parsePrint(id);
  const total = d.counts[no] ?? 0;
  if (delta > 0 ? total >= max : printCount(d, id) <= 0) return d;
  return {
    counts: put(d.counts, no, total + delta),
    arts: alt ? put(d.arts, id, (d.arts[id] ?? 0) + delta) : d.arts,
  };
}

/** Turns a standard copy into the variant (+1) or back (-1); the number of copies stays the same. */
export function swapPrint(d: ArtCounts, id: string, delta: 1 | -1): ArtCounts {
  const { no, alt } = parsePrint(id);
  if (!alt || printCount(d, delta > 0 ? no : id) <= 0) return d;
  return { counts: d.counts, arts: put(d.arts, id, (d.arts[id] ?? 0) + delta) };
}

/** The variants of a saved deck, without those that don't exist (any more) or exceed the copies. */
export function readArts(
  deck: DeckList,
  counts: Record<string, number>,
  exists: (id: string) => boolean,
): Record<string, number> {
  let d: ArtCounts = { counts, arts: {} };
  for (const [id, n] of Object.entries(deck.arts ?? {})) {
    if (exists(id)) for (let i = 0; i < n; i++) d = swapPrint(d, id, 1);
  }
  return d.arts;
}

/**
 * Which card of a game shows which printing: card id → alt. `Engine.newGame` numbers the cards in the order of
 * the lists (first deck, its resources, second deck), so the first copies of a card are the variants. Only for
 * display; the board asks for it only when it may show the card.
 */
export function gameArts(decks: readonly [DeckList, DeckList]): Map<number, number> {
  const result = new Map<number, number>();
  let id = 0;
  for (const deck of decks) {
    const left = new Map<string, number[]>();
    for (const [print, n] of Object.entries(deck.arts ?? {})) {
      const { no, alt } = parsePrint(print);
      left.set(no, [...(left.get(no) ?? []), ...Array<number>(n).fill(alt)]);
    }
    for (const no of deck.main) {
      const alt = left.get(no)?.shift();
      if (alt) result.set(id, alt);
      id++;
    }
    id += deck.resources.length;
  }
  return result;
}

const skins = new WeakMap<CardDef, Map<number, CardDef>>();

/** The card shown as one of its printings (the same object every time; the card itself if unknown). */
export function withArt(card: CardDef, alt: number | undefined): CardDef {
  if (alt === undefined || card.art === alt || !card.printings.some((p) => p.alt === alt)) return card;
  let m = skins.get(card);
  if (!m) skins.set(card, (m = new Map()));
  let c = m.get(alt);
  if (!c) m.set(alt, (c = { ...card, art: alt }));
  return c;
}

/** The variants of a card (every printing but the standard one). */
export const variantsOf = (card: CardDef) => card.printings.slice(1);

export type VariantMode = "none" | "with" | "only";

/** The cards of a list by the variant filter: cards only, every printing on its own, or only variants. */
export function expandVariants(cards: readonly CardDef[], mode: VariantMode): readonly CardDef[] {
  if (mode === "none") return cards;
  return cards.flatMap((c) => (mode === "only" ? variantsOf(c) : c.printings).map((p) => withArt(c, p.alt)));
}
