// Variants of cards in a deck (src/data/arts.ts).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardMatcher, sortCards } from "../../src/app/lib/cardfilter";
import {
  changePrint,
  expandVariants,
  gameArts,
  parsePrint,
  printCount,
  printOf,
  readArts,
  swapPrint,
  variantsOf,
  withArt,
  type ArtCounts,
} from "../../src/data/arts";
import { CardPool, cardImageUrl } from "../../src/data/cards";
import { STARTER_DECKS } from "../../src/data/decks";
import type { RawCardsDoc } from "../../src/data/types";
import { CardLib } from "../../src/engine/cardlib";
import { MAX_COPIES, validateDeck } from "../../src/engine/deck";
import { Engine } from "../../src/engine/engine";
import type { DeckList } from "../../src/engine/types";
import { gameHash } from "../../src/sim/gamehash";
import type { SimJob } from "../../src/sim/runner";
import { deckProblem } from "../../src/sync/types";

const pool = new CardPool(
  JSON.parse(readFileSync(new URL("../../gcgdb/data/cards.json", import.meta.url), "utf8")) as RawCardsDoc,
);
const A = "GD01-118";
const A1 = "GD01-118-ALT1";
const A2 = "GD01-118-ALT2";

describe("variants in a deck", () => {
  it("reads both id notations", () => {
    expect(parsePrint(A)).toEqual({ no: A, alt: 0 });
    expect(parsePrint(A1)).toEqual({ no: A, alt: 1 });
    expect(parsePrint("gd01-118_p2")).toEqual({ no: A, alt: 2 });
  });

  it("swaps standard copies and variants without changing the number of copies", () => {
    let d: ArtCounts = { counts: { [A]: 2 }, arts: {} };
    expect(swapPrint(d, A1, -1)).toBe(d); // none to turn back
    d = swapPrint(d, A1, 1);
    d = swapPrint(d, A2, 1);
    expect([printCount(d, A), printCount(d, A1), printCount(d, A2), d.counts[A]]).toEqual([0, 1, 1, 2]);
    expect(swapPrint(d, A1, 1)).toBe(d); // no standard copy left
    d = swapPrint(d, A2, -1);
    expect([printCount(d, A), printCount(d, A2), d.counts[A]]).toEqual([1, 0, 2]);
    expect(d.arts).toEqual({ [A1]: 1 });
  });

  it("adds and removes exactly the printing, at most four copies together", () => {
    let d: ArtCounts = { counts: {}, arts: {} };
    for (let i = 0; i < 3; i++) d = changePrint(d, A1, 1, MAX_COPIES);
    d = changePrint(d, A, 1, MAX_COPIES);
    expect([d.counts[A], printCount(d, A), printCount(d, A1)]).toEqual([4, 1, 3]);
    for (const id of [A, A1, A2]) expect(changePrint(d, id, 1, MAX_COPIES)).toBe(d);
    d = changePrint(d, A, -1, MAX_COPIES);
    expect(changePrint(d, A, -1, MAX_COPIES)).toBe(d); // only variants left
    for (let i = 0; i < 3; i++) d = changePrint(d, A1, -1, MAX_COPIES);
    expect(d).toEqual({ counts: {}, arts: {} });
  });

  it("drops variants that don't exist or exceed the copies when reading a deck", () => {
    const deck: DeckList = { main: [A, A], resources: [], arts: { [A1]: 3, "GD01-118-ALT99": 1 } };
    expect(readArts(deck, { [A]: 2 }, (id) => !id.endsWith("99"))).toEqual({ [A1]: 2 });
  });
});

describe("variant filter", () => {
  const cards = pool.cards.filter((c) => c.no === A || c.no === "ST01-001");
  it("lists cards only, every printing, or only variants", () => {
    expect(expandVariants(cards, "none")).toBe(cards);
    const all = cards.flatMap((c) => c.printings.map((p) => p.id));
    const base = cards.map((c) => c.no);
    expect(expandVariants(cards, "with").map(printOf).sort()).toEqual([...all].sort());
    expect(expandVariants(cards, "only").map(printOf).sort()).toEqual(
      all.filter((id) => !base.includes(id)).sort(),
    );
  });
  it("uses the printing's own rarity, image and order", () => {
    const list = expandVariants([pool.get(A)!], "with");
    const plus = list.filter(cardMatcher({ query: "", selection: { rarity: ["U+"] } }));
    expect(plus.map(printOf)).toEqual(
      variantsOf(pool.get(A)!).flatMap((p) => (p.rarity === "U+" ? p.id : [])),
    );
    expect(cardImageUrl(plus[0]!)).toBe("cards/small/GD01-118_p1.webp");
    expect(sortCards([...list].reverse(), { key: "no", desc: false }).map(printOf)).toEqual(
      list.map(printOf),
    );
    expect(withArt(pool.get(A)!, 1)).toBe(withArt(pool.get(A)!, 1));
  });
});

describe("variants and the rules", () => {
  const lib = new CardLib(pool.cards);
  const plain = STARTER_DECKS[0]!.deck;
  const no = plain.main.find(
    (n) => pool.get(n)!.printings.length > 1 && plain.main.filter((x) => x === n).length > 1,
  )!;
  const alt = variantsOf(pool.get(no)!)[0]!;
  const styled: DeckList = { ...plain, arts: { [alt.id]: 2 } };

  it("plays, checks and hashes a deck with variants like the same deck without", () => {
    expect(validateDeck(lib, styled)).toEqual([]);
    const engine = new Engine(lib);
    expect(engine.newGame([styled, styled], { seed: 5 })).toEqual(
      engine.newGame([plain, plain], { seed: 5 }),
    );
    const job = (deck: DeckList): SimJob => ({
      decks: [
        { id: "a", name: "a", deck },
        { id: "b", name: "b", deck: plain },
      ],
      ai: ["random", "random"],
      games: 1,
      seed: 1,
    });
    expect(gameHash(job(styled), 0)).toBe(gameHash(job(plain), 0));
  });

  it("shows the variants on as many cards of the game", () => {
    for (const decks of [
      [styled, plain],
      [plain, styled],
    ] as [DeckList, DeckList][]) {
      const { state } = new Engine(lib).newGame(decks, { seed: 5 });
      const arts = gameArts(decks);
      expect(arts.size).toBe(2);
      const owner = decks[0] === styled ? 0 : 1;
      for (const [id, a] of arts) {
        expect([state.cards[id]!.no, state.cards[id]!.owner, a]).toEqual([no, owner, alt.alt]);
      }
    }
  });

  it("is accepted by the sync server only in the right form", () => {
    const upload = (arts: unknown) => ({
      id: "u-1",
      name: "x",
      updatedAt: "2026-11-29T10:00:00Z",
      deck: { ...plain, arts },
    });
    expect(deckProblem(upload(undefined))).toBeUndefined();
    expect(deckProblem(upload({ [alt.id]: 2 }))).toBeUndefined();
    for (const bad of [[], "x", null, { "<b>": 1 }, { [no]: 1 }, { [alt.id]: 0 }, { [alt.id]: 1.5 }])
      expect(deckProblem(upload(bad))).toBe("Ungültige Varianten.");
  });
});
