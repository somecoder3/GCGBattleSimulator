// Collections: merging, counts, lists, the server's rules, and two devices that sync with it.

import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memoryStorage } from "../../src/app/lib/collectiondb";
import { readList, writeList } from "../../src/app/lib/collectionlist";
import { Collections, type CollectionApi } from "../../src/app/lib/collections.svelte";
import { withArt } from "../../src/data/arts";
import { CardPool } from "../../src/data/cards";
import {
  changes,
  collectionProblem,
  copies,
  countLabel,
  importCopies,
  merge,
  setCopies,
  type Collection,
} from "../../src/data/collections";
import type { RawCardsDoc } from "../../src/data/types";
import { createSyncHandler } from "../../src/sync/api";
import { SyncStore } from "../../src/sync/store";

const pool = new CardPool(JSON.parse(readFileSync("gcgdb/data/cards.json", "utf8")) as RawCardsDoc);
const base = (cards: Collection["cards"] = {}): Collection => ({
  id: "c-1",
  name: ["Sammlung", 1],
  color: ["#4fc3ff", 1],
  private: [false, 1],
  variants: ["none", 1],
  cards,
});

describe("collection data", () => {
  it("merges value by value, in any order", () => {
    const a = { ...base({ "ST01-001": [2, 10], "ST01-002": [1, 30] }), name: ["A", 5] as [string, number] };
    const b = base({ "ST01-001": [3, 20], "ST01-003": [4, 1], "ST01-002": [0, 20] });
    const m = merge(a, b);
    expect(m).toEqual(merge(b, a));
    expect(m.name[0]).toBe("A");
    expect(m.cards).toEqual({ "ST01-001": [3, 20], "ST01-002": [1, 30], "ST01-003": [4, 1] });
    expect(merge(m, m)).toEqual(m);
    expect(merge(m, { ...base(), deleted: true })).toMatchObject({ deleted: true, cards: {} });
  });

  it("uploads only what the server lacks", () => {
    const server = base({ "ST01-001": [2, 10] });
    expect(changes(server, server)).toBeUndefined();
    expect(changes(base({ "ST01-001": [1, 5] }), server)).toBeUndefined();
    const mine = setCopies(server, { "ST01-002": 1 });
    expect(Object.keys(changes(mine, server)!.cards)).toEqual(["ST01-002"]);
  });

  it("shows standard copies and all printings: 2(3)", () => {
    const card = pool.get("GD06-002")!;
    const alt = withArt(card, 1);
    const c = base({ "GD06-002": [2, 1], "GD06-002-ALT1": [1, 1] });
    expect(countLabel(c, card, "none")).toBe("2(3)");
    expect(countLabel(c, withArt(card, 0), "with")).toBe("2");
    expect(countLabel(c, alt, "with")).toBe("1");
    expect(countLabel(c, alt, "only")).toBe("1");
    expect(countLabel(base({ "GD06-002-ALT1": [1, 1] }), card, "none")).toBe("0(1)");
    expect(countLabel(base({ "GD06-002": [2, 1] }), card, "none")).toBe("2");
    expect(countLabel(base({ "GD06-002": [0, 1] }), card, "none")).toBeUndefined();
    // A card without a standard printing counts its first one.
    expect(countLabel(base({ "R-001-ALT4": [5, 1] }), pool.get("R-001")!, "none")).toBe("5");
  });

  it("imports and exports lists", () => {
    const csv = "Card No,Owned,Wanted,Trading,Tags\nGD06-002,2,0,0,\nGD06-002-ALT1,1,0,0,\nGD06-004,0,3,0,\n";
    expect(readList(csv, pool)).toEqual({ counts: { "GD06-002": 2, "GD06-002-ALT1": 1 }, unknown: [] });
    const r = readList("3x R-001\n1 GD06-002-ALT99\nfoo", pool);
    expect(r.counts).toEqual({ "R-001-ALT4": 3 });
    expect(r.unknown).toHaveLength(2);
    let c = importCopies(base({ "GD06-002": [2, 1], "ST01-001": [1, 1] }), { "GD06-002": 1 }, "add");
    expect([copies(c, "GD06-002"), copies(c, "ST01-001")]).toEqual([3, 1]);
    expect(readList(writeList(c, pool, "exburst"), pool).counts).toEqual({ "GD06-002": 3, "ST01-001": 1 });
    c = importCopies(c, { "GD06-002": 5000 }, "replace");
    expect([copies(c, "GD06-002"), copies(c, "ST01-001")]).toEqual([999, 0]);
  });

  it("checks uploads", () => {
    expect(collectionProblem(base({ "ST01-001": [1, 1] }))).toBeUndefined();
    expect(collectionProblem({ ...base(), color: ["red", 1] })).toBeDefined();
    expect(collectionProblem({ ...base(), name: [" ", 1] })).toBeDefined();
    expect(collectionProblem(base({ "<b>": [1, 1] }))).toBeDefined();
    expect(collectionProblem(base({ "ST01-001": [-1, 1] }))).toBeDefined();
    expect(collectionProblem(base({ "ST01-001": [1000, 1] }))).toBeDefined();
  });
});

describe("collection sync", () => {
  let server: Server;
  let store: SyncStore;
  let origin: string;
  const users = {
    dad: { id: "111", email: "dad@example.com", name: "Papa" },
    son: { id: "222", email: "son@example.com", name: "Sohn" },
  };
  let api: Record<"dad" | "son", CollectionApi>;

  beforeAll(async () => {
    server = createServer((req, res) =>
      createSyncHandler({
        store,
        clientId: "x",
        allowed: new Set(["dad@example.com", "son@example.com"]),
        keys: () => Promise.resolve(undefined),
      })(req, res),
    );
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`;
  });
  afterAll(() => {
    server.close();
  });
  beforeEach(() => {
    store = new SyncStore(":memory:");
    const client = (who: "dad" | "son"): CollectionApi => {
      const token = store.signIn(users[who]);
      return async <T>(path: string, init: RequestInit = {}) => {
        const res = await fetch(origin + path, { ...init, headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as T;
      };
    };
    api = { dad: client("dad"), son: client("son") };
  });
  const device = () => new Collections(memoryStorage());
  const sync = (d: Collections, who: "dad" | "son") => d.sync(users[who].id, api[who]);

  it("keeps the cards entered on both devices", async () => {
    const phone = device();
    const pc = device();
    const id = phone.create("Sammlung", "#4fc3ff", false);
    phone.setCount(id, "ST01-001", 2);
    await sync(phone, "dad");
    await sync(pc, "dad");
    expect(pc.own.map((s) => s.c.name[0])).toEqual(["Sammlung"]);
    phone.setCount(id, "ST01-002", 1);
    pc.setCount(id, "ST01-003", 4);
    pc.setInfo(id, { name: "Ordner", variants: "with" });
    await sync(pc, "dad");
    await sync(phone, "dad");
    await sync(pc, "dad");
    for (const d of [phone, pc]) {
      const c = d.get(id)!.c;
      expect(c.name[0]).toBe("Ordner");
      expect(c.variants[0]).toBe("with");
      expect(["ST01-001", "ST01-002", "ST01-003"].map((p) => copies(c, p))).toEqual([2, 1, 4]);
    }
  });

  it("keeps a change made while a sync is running", async () => {
    const d = device();
    const id = d.create("Sammlung", "#4fc3ff", false);
    const slow: CollectionApi = async (path, init) => {
      const r = await api.dad(path, init);
      if (init?.method === "PUT" && path.startsWith("collections/")) d.setCount(id, "ST01-001", 3);
      return r as never;
    };
    await d.sync(users.dad.id, slow);
    expect(copies(d.get(id)!.c, "ST01-001")).toBe(3);
    await sync(d, "dad");
    expect(copies(store.collections(users.dad, 0).collections[0]!, "ST01-001")).toBe(3);
  });

  it("shows others' collections read only, private ones not at all", async () => {
    const dad = device();
    const son = device();
    const open = dad.create("Offen", "#4fc3ff", false);
    const secret = dad.create("Geheim", "#ff5d6c", true);
    await sync(dad, "dad");
    await sync(son, "son");
    expect(son.own).toEqual([]);
    expect(son.shared.map((s) => [s.c.name[0], s.ownerName])).toEqual([["Offen", "Papa"]]);
    expect(JSON.stringify(await api.son("collections?since=0"))).not.toContain("Geheim");
    expect(JSON.stringify(await api.son("collections?since=1"))).not.toContain("Geheim");
    // Watching it, also on another device; changing it is refused by the server.
    son.watch(open, true);
    await sync(son, "son");
    const other = device();
    await sync(other, "son");
    expect(other.watched.map((s) => s.c.id)).toEqual([open]);
    for (const id of [open, secret])
      await expect(
        api.son(`collections/${id}`, { method: "PUT", body: JSON.stringify({ ...base(), id }) }),
      ).rejects.toThrow("403");
    // Made private, it disappears; public again, it is back (and still watched).
    dad.setInfo(open, { private: true });
    await sync(dad, "dad");
    await sync(son, "son");
    expect(son.shared).toEqual([]);
    expect(son.watched).toEqual([]);
    dad.setInfo(open, { private: false });
    await sync(dad, "dad");
    await sync(son, "son");
    expect(son.watched.map((s) => s.c.id)).toEqual([open]);
    // A copy belongs to the one who made it.
    const copy = son.create("Kopie", "#3fbf6f", false, son.get(open)!.c);
    await sync(son, "son");
    expect(son.own.map((s) => s.c.id)).toEqual([copy]);
    await son.signedOut();
    expect(son.shared).toEqual([]);
    await sync(son, "son");
    expect(son.shared).toHaveLength(1);
  });

  it("deletes on every device, and keeps unsynced ones out of it", async () => {
    const phone = device();
    const pc = device();
    const id = phone.create("Weg", "#4fc3ff", false);
    await sync(phone, "dad");
    await sync(pc, "dad");
    pc.setCount(id, "ST01-001", 1);
    phone.remove(id);
    expect(phone.own).toEqual([]);
    await sync(phone, "dad");
    await sync(pc, "dad");
    await sync(phone, "dad");
    expect([pc.own, phone.own]).toEqual([[], []]);
    const local = phone.create("Nur hier", "#4fc3ff", false);
    phone.remove(local);
    await sync(phone, "dad");
    expect(store.collections(users.dad, 0).collections.map((c) => c.id)).toEqual([id]);
  });

  it("uploads again when the server lost its data, and separates accounts", async () => {
    const d = device();
    d.create("Sammlung", "#4fc3ff", false);
    await sync(d, "dad");
    store.db.exec("DELETE FROM collections");
    await sync(d, "dad");
    expect(store.collections(users.dad, 0).collections).toHaveLength(1);
    await d.signedOut();
    await sync(d, "son");
    expect(d.own).toEqual([]);
    expect(d.shared.map((s) => s.ownerName)).toEqual(["Papa"]);
  });

  it("keeps everything in the browser's storage", async () => {
    const storage = memoryStorage();
    const before = new Collections(storage);
    const id = before.create("Sammlung", "#4fc3ff", false);
    before.setCount(id, "ST01-001", 2);
    before.watch(id, true);
    await sync(before, "dad");
    const after = new Collections(storage);
    await after.load();
    expect(after.watched.map((s) => copies(s.c, "ST01-001"))).toEqual([2]);
    await sync(after, "dad");
    expect(after.own).toHaveLength(1);
  });
});
