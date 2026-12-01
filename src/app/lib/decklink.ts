// Direct links to a deck: https://…/#deck?id=u-abc&n=Name&c=4GD05-066.1GD06-002-ALT1
// The list is in the link itself, so it opens for everyone, signed in or not. The id (own, other users',
// starter and test decks) lets the app open the deck itself if it has it, in its current state. Everything is
// behind the "#": it never reaches a server, and an open app follows the link without reloading.

import { parsePrint, printCount, type ArtCounts } from "../../data/arts";
import { LIMITS } from "../../sync/types";

/** Links always lead to the published app, also from the lab and the dev server. */
export const APP_URL = "https://somecoder3.github.io/GCGBattleSimulator/";
const PREFIX = "#deck?";

export interface DeckLink extends ArtCounts {
  name: string;
  id?: string;
}

export const isDeckLink = (hash: string) => hash.startsWith(PREFIX);

/** The list as text, the same for the same cards: "4GD05-066.1GD06-002-ALT1". */
export function listText(d: ArtCounts): string {
  return [...Object.keys(d.counts), ...Object.keys(d.arts)]
    .sort()
    .map((id) => ({ id, n: printCount(d, id) }))
    .filter((p) => p.n > 0)
    .map((p) => `${p.n}${p.id}`)
    .join(".");
}

// Messengers end a link at brackets or quotes: those are encoded too.
const encode = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

// Whole characters only: half an emoji could not be encoded.
const cut = (name: string) => [...name.trim()].slice(0, LIMITS.nameLength).join("");

/** The part of the link from "#" on. The cards come last, so a link never ends in a punctuation mark. */
export const deckHash = (d: DeckLink) =>
  `${PREFIX}${d.id ? `id=${encode(d.id)}&` : ""}n=${encode(cut(d.name))}&c=${listText(d)}`;

export const deckUrl = (d: DeckLink) => APP_URL + deckHash(d);

/** The deck of a link, undefined if it is damaged (links come from anywhere). */
export function parseDeckHash(hash: string): DeckLink | undefined {
  if (!isDeckLink(hash)) return undefined;
  const params = new URLSearchParams(hash.slice(PREFIX.length));
  const counts: Record<string, number> = {};
  const arts: Record<string, number> = {};
  let total = 0;
  for (const part of (params.get("c") ?? "").split(".")) {
    const m = /^(\d{1,3})([A-Z][A-Z0-9]{0,7}-[A-Z0-9]{1,8}(?:-ALT\d{1,3})?)$/.exec(part);
    const n = Number(m?.[1]);
    if (!m || n < 1 || (total += n) > LIMITS.cards) return undefined;
    const { no, alt } = parsePrint(m[2]!);
    counts[no] = (counts[no] ?? 0) + n;
    if (alt) arts[m[2]!] = (arts[m[2]!] ?? 0) + n;
  }
  const id = params.get("id");
  return {
    name: cut(params.get("n") ?? "") || "Geteiltes Deck",
    counts,
    arts,
    ...(id && id.length <= LIMITS.idLength ? { id } : {}),
  };
}
