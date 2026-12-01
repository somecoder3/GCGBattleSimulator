import { describe, expect, it } from "vitest";
import { STARTER_DECKS } from "../../src/data/decks";
import { deckHash, deckUrl, listText, parseDeckHash } from "../../src/app/lib/decklink";

const deck = {
  id: "u-abc",
  name: "Zeon (schnell) & „böse“ 100 % 🤖",
  counts: { "GD05-066": 4, "GD06-002": 3 },
  arts: { "GD06-002-ALT1": 1, "GD06-002-ALT2": 1 },
};

describe("deck links", () => {
  it("come back as the same deck, with variants and odd names", () => {
    expect(parseDeckHash(deckHash(deck))).toEqual(deck);
  });

  it("only use characters messengers keep in a link", () => {
    const url = deckUrl(deck);
    expect(url).toMatch(/^https:\/\/[\w./-]+#deck\?[\w.%=&-]+$/);
    expect(url).toMatch(/\w$/);
  });

  it("carry every starter deck and stay short", () => {
    for (const { deck: list, name } of STARTER_DECKS) {
      const counts: Record<string, number> = {};
      for (const no of list.main) counts[no] = (counts[no] ?? 0) + 1;
      const url = deckUrl({ name, counts, arts: {} });
      expect(parseDeckHash(url.slice(url.indexOf("#")))?.counts).toEqual(counts);
      expect(url.length).toBeLessThan(500);
    }
  });

  it("have the same list text whatever the order of the cards", () => {
    const other = { counts: { "GD06-002": 3, "GD05-066": 4 }, arts: deck.arts };
    expect(listText(other)).toBe(listText(deck));
  });

  it("cut a long name at whole characters", () => {
    const link = parseDeckHash(deckHash({ ...deck, name: "🤖".repeat(200) }));
    expect(link?.name).toBe("🤖".repeat(120));
  });

  it("are refused when damaged", () => {
    const bad = ["", "n=x&c=", "n=x&c=4GD05-066.", "n=x&c=0GD05-066", "n=x&c=999GD05-066", "c=4<b>"];
    for (const b of bad) expect(parseDeckHash(`#deck?${b}`), b).toBeUndefined();
    expect(parseDeckHash("#decks")).toBeUndefined();
    expect(parseDeckHash("#deck?n=%E0%A4&c=1GD05-066")?.counts).toEqual({ "GD05-066": 1 });
  });
});
