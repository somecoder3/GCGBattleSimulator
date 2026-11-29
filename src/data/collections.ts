// Collections: lists of printings with a number of copies ("owned", "wanted" …), with name, colour and the
// remembered variant filter. Shared by the app and the sync server, without I/O.
//
// Every value carries the time of its last change, and two versions of a collection are merged value by
// value (the later change wins). So cards entered on the phone and on the PC both stay, whatever the order
// in which the devices sync. `merge` is commutative and idempotent.

import { parsePrint, printId, type VariantMode } from "./arts";
import type { CardDef } from "./types";

/** A value and the time (ms) of its last change. */
export type Stamped<T> = [value: T, at: number];
export type StampedMap = Record<string, Stamped<number>>;

export interface Collection {
  id: string;
  name: Stamped<string>;
  /** "#rrggbb" */
  color: Stamped<string>;
  /** Only its owner can see it. */
  private: Stamped<boolean>;
  /** Variant filter of the collection. */
  variants: Stamped<VariantMode>;
  /** Copies by printing (GD06-002, GD06-002-ALT1); 0 = taken out again. */
  cards: StampedMap;
  /** Final: a deleted collection stays as a marker without cards, so other devices delete it too. */
  deleted?: boolean;
}

export const MAX_COUNT = 999;
export const COLLECTION_LIMITS = { name: 120, cards: 10_000, perUser: 100, watches: 2000 };
export const VARIANT_MODES: readonly VariantMode[] = ["none", "with", "only"];

/** The time for a new value: never before the one it replaces, even if a device's clock is wrong. */
export const stamp = (before?: Stamped<unknown>, now = Date.now()) => Math.max(now, (before?.[1] ?? 0) + 1);

/** The later value; at the same time the one that sorts last, so that both sides choose the same. */
function later<T extends string | number | boolean>(a: Stamped<T>, b: Stamped<T>): Stamped<T> {
  if (a[1] !== b[1]) return a[1] > b[1] ? a : b;
  return a[0] >= b[0] ? a : b;
}

export function mergeMap(a: StampedMap, b: StampedMap): StampedMap {
  const result = { ...a };
  for (const [key, value] of Object.entries(b)) {
    const other = result[key];
    result[key] = other ? later(other, value) : value;
  }
  return result;
}

export function merge(a: Collection, b: Collection): Collection {
  const deleted = a.deleted || b.deleted;
  return {
    id: a.id,
    name: later(a.name, b.name),
    color: later(a.color, b.color),
    private: later(a.private, b.private),
    variants: later(a.variants, b.variants),
    cards: deleted ? {} : mergeMap(a.cards, b.cards),
    ...(deleted ? { deleted: true } : {}),
  };
}

/** The entries of `map` that `base` doesn't have in this or a later version. */
export function newer(map: StampedMap, base: StampedMap): StampedMap {
  return Object.fromEntries(
    Object.entries(map).filter(([key, value]) => {
      const b = base[key];
      if (!b) return true;
      const best = later(b, value);
      return best[0] !== b[0] || best[1] !== b[1];
    }),
  );
}

/** What `base` (the server's version) lacks: an upload with only the changed cards, or undefined if nothing. */
export function changes(c: Collection, base: Collection | undefined): Collection | undefined {
  if (!base) return c;
  if (base.deleted) return undefined;
  const cards = newer(c.cards, base.cards);
  const fields = (["name", "color", "private", "variants"] as const).some((k) => c[k][1] > base[k][1]);
  return fields || c.deleted || Object.keys(cards).length ? { ...c, cards } : undefined;
}

export const copies = (c: Collection, print: string) => c.cards[print]?.[0] ?? 0;

const totals = new WeakMap<Collection, Map<string, number>>();

/** Copies of a card, all printings together (collections are never changed in place, so this is kept). */
export function copiesOfCard(c: Collection, no: string): number {
  let m = totals.get(c);
  if (!m) {
    m = new Map();
    for (const [id, [n]] of Object.entries(c.cards)) {
      const key = parsePrint(id).no;
      m.set(key, (m.get(key) ?? 0) + n);
    }
    totals.set(c, m);
  }
  return m.get(no) ?? 0;
}

/**
 * The count shown at a card, or undefined if there is nothing to show. With variants hidden a standard card
 * stands for all its printings: "2(3)" = 2 standard copies, 3 with the variants. Otherwise (or for a variant)
 * the copies of exactly this printing.
 */
export function countLabel(c: Collection, card: CardDef, mode: VariantMode): string | undefined {
  const n = copies(c, shownPrint(card));
  const total = mode === "none" && !card.art ? copiesOfCard(c, card.no) : n;
  if (!total) return undefined;
  return total === n ? String(n) : `${n}(${total})`;
}

/** The printing a list shows for this entry: without a variant the first one (EX Base … have no ALT0). */
export const shownPrint = (card: CardDef) => printId(card.no, card.art ?? card.printings[0]?.alt ?? 0);

export function collectionSize(c: Collection): { copies: number; prints: number } {
  let sum = 0;
  let prints = 0;
  for (const [n] of Object.values(c.cards)) {
    sum += n;
    if (n) prints++;
  }
  return { copies: sum, prints };
}

const clamp = (n: number) => Math.max(0, Math.min(MAX_COUNT, Math.trunc(n) || 0));

/** Sets the number of copies of some printings. */
export function setCopies(c: Collection, counts: Record<string, number>): Collection {
  const cards = { ...c.cards };
  let changed = false;
  for (const [print, n] of Object.entries(counts)) {
    if (copies(c, print) === clamp(n)) continue;
    cards[print] = [clamp(n), stamp(cards[print])];
    changed = true;
  }
  return changed ? { ...c, cards } : c;
}

/** Import: adds the copies, or makes the collection exactly this list. */
export function importCopies(
  c: Collection,
  list: Record<string, number>,
  mode: "add" | "replace",
): Collection {
  const counts: Record<string, number> = {};
  if (mode === "replace") for (const id of Object.keys(c.cards)) counts[id] = 0;
  for (const [id, n] of Object.entries(list)) counts[id] = mode === "add" ? copies(c, id) + n : n;
  return setCopies(c, counts);
}

// --- Checks (the server's, for uploads) ------------------------------------------------------------------

const PRINT = /^[A-Z0-9]{1,8}-[A-Z0-9]{1,8}(-ALT\d{1,3})?$/;
const ID = /^[\w:.-]{1,80}$/;
const COLOR = /^#[0-9a-f]{6}$/;
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const stamped = (x: unknown, ok: (v: unknown) => boolean) =>
  Array.isArray(x) && x.length === 2 && ok(x[0]) && Number.isSafeInteger(x[1]) && (x[1] as number) >= 0;

export function collectionProblem(x: unknown): string | undefined {
  if (!object(x)) return "Keine Collection.";
  if (typeof x.id !== "string" || !ID.test(x.id) || x.id === "__proto__") return "Ungültige Id.";
  const name = (v: unknown) => typeof v === "string" && !!v.trim() && v.length <= COLLECTION_LIMITS.name;
  if (!stamped(x.name, name)) return "Ungültiger Name.";
  if (!stamped(x.color, (v) => typeof v === "string" && COLOR.test(v))) return "Ungültige Farbe.";
  if (!stamped(x.private, (v) => typeof v === "boolean")) return "Ungültige Sichtbarkeit.";
  if (!stamped(x.variants, (v) => VARIANT_MODES.includes(v as VariantMode))) return "Ungültiger Filter.";
  if (x.deleted !== undefined && typeof x.deleted !== "boolean") return "Ungültig.";
  if (!object(x.cards)) return "Keine Karten.";
  const cards = Object.entries(x.cards);
  if (cards.length > COLLECTION_LIMITS.cards) return "Zu viele Karten.";
  const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_COUNT;
  if (!cards.every(([id, v]) => PRINT.test(id) && stamped(v, count))) return "Ungültige Karte.";
  return undefined;
}

export function watchesProblem(x: unknown): string | undefined {
  if (!object(x)) return "Keine Liste.";
  const entries = Object.entries(x);
  if (entries.length > COLLECTION_LIMITS.watches) return "Zu viele Einträge.";
  return entries.every(([id, v]) => ID.test(id) && stamped(v, (n) => n === 0 || n === 1))
    ? undefined
    : "Ungültiger Eintrag.";
}
