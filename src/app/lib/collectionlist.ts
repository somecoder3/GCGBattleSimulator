// Pasted lists (GCGDB formats, e.g. from the Scanner app or ExBurst) to copies per printing, and back.

// GCGDB's list formats (plain JS module, no types).
import { formatList, parseList, resolveNames } from "../../../gcgdb/js/lists.js";
import { parsePrint, printId } from "../../data/arts";
import type { CardPool } from "../../data/cards";
import type { Collection } from "../../data/collections";

export const COLLECTION_FORMATS = [
  { id: "simple", label: "Einfach (2x GD06-004)" },
  { id: "exburst", label: "ExBurst CSV (Owned)" },
  { id: "limitless", label: "Limitless (2 Name GD06-004)" },
  { id: "names", label: "Nur Namen (2x Name)" },
] as const;

/** Copies per known printing; lines and cards that are not recognised are in `unknown`. */
export function readList(
  text: string,
  pool: CardPool,
): { counts: Record<string, number>; unknown: string[] } {
  const parsed = parseList(text) as {
    entries: { id: string; count: number }[];
    names: { name: string; count: number; line: number }[];
    errors: { line: number; text: string }[];
  };
  const byName = resolveNames(parsed.names, {
    cards: pool.cards.map((c) => ({ cardNo: c.no, name: c.name })),
  }) as { entries: { id: string; count: number }[]; unknown: { name: string }[] };
  const counts: Record<string, number> = {};
  const unknown = [...byName.unknown.map((u) => u.name), ...parsed.errors.map((e) => e.text.trim())];
  for (const e of [...parsed.entries, ...byName.entries]) {
    const card = pool.get(e.id);
    // Some cards have no standard printing (EX Base …): their number stands for the first one.
    const alt = parsePrint(e.id).alt || (card?.printings[0]?.alt ?? 0);
    if (!card?.printings.some((p) => p.alt === alt)) {
      unknown.push(e.id);
      continue;
    }
    const id = printId(card.no, alt);
    counts[id] = (counts[id] ?? 0) + e.count;
  }
  return { counts, unknown };
}

export function writeList(c: Collection, pool: CardPool, format: string): string {
  const entries = Object.entries(c.cards).flatMap(([id, [count]]) =>
    count ? [{ id, count, name: pool.get(id)?.name ?? "" }] : [],
  );
  return formatList(entries, format) as string;
}
