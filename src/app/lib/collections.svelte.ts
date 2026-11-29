// The collections of the app: own ones (kept in the browser first, so they work offline), those of the other
// signed-in users (read only, a cached copy of the server's) and which of them are watched. Changes are
// merged value by value (src/data/collections.ts); src/app/lib/sync.ts calls `sync` with the server's API.
//
// For every own collection the last version known to be on the server is kept as its `base`; what differs
// from it is uploaded.

// Maps are replaced, never changed in place ($state.raw).
/* eslint-disable svelte/prefer-svelte-reactivity */

import type { VariantMode } from "../../data/arts";
import {
  changes,
  merge,
  mergeMap,
  newer,
  setCopies,
  stamp,
  type Collection,
  type Stamped,
  type StampedMap,
} from "../../data/collections";
import type { CollectionsAnswer, SyncCollection } from "../../sync/types";
import { collectionStorage, type CollectionStorage, type OwnRecord } from "./collectiondb";

/** Colours that are easy to tell apart, as suggestions (any colour can be chosen). */
export const COLLECTION_COLORS = [
  "#4fc3ff",
  "#3fbf6f",
  "#f5c451",
  "#ff8a3d",
  "#ff5d6c",
  "#f472b6",
  "#a66bff",
  "#5b7cfa",
  "#2dd4bf",
  "#a3e635",
  "#c69c6d",
  "#cbd5e1",
];

/** Black or white, whichever is readable on the colour. */
export function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? "#0b0f17" : "#ffffff";
}

/** A collection as the app shows it. */
export interface ShownCollection {
  c: Collection;
  mine: boolean;
  /** Owner of another user's collection. */
  ownerName?: string;
}

export const titleOf = (s: ShownCollection) => (s.mine ? s.c.name[0] : `${s.c.name[0]} (${s.ownerName})`);

interface Synced {
  /** Account and revision of the last sync. */
  user: string;
  rev: number;
}

export type CollectionApi = <T>(path: string, init?: RequestInit) => Promise<T>;

const byName = (a: ShownCollection, b: ShownCollection) =>
  (a.ownerName ?? "").localeCompare(b.ownerName ?? "") || a.c.name[0].localeCompare(b.c.name[0]);

export class Collections {
  private ownRecords = $state.raw<ReadonlyMap<string, OwnRecord>>(new Map());
  private sharedRecords = $state.raw<ReadonlyMap<string, SyncCollection>>(new Map());
  private watches = $state.raw<StampedMap>({});
  /** Storage failed (private window …): everything lasts until the page is closed. */
  storageError = $state<string | null>(null);

  readonly own: ShownCollection[] = $derived(
    [...this.ownRecords.values()]
      .filter((r) => !r.c.deleted)
      .map((r) => ({ c: r.c, mine: true }))
      .sort(byName),
  );
  readonly shared: ShownCollection[] = $derived(
    [...this.sharedRecords.values()].map((c) => ({ c, mine: false, ownerName: c.ownerName })).sort(byName),
  );
  /** Shown at the cards: own ones first. */
  readonly watched: ShownCollection[] = $derived(
    [...this.own, ...this.shared].filter((s) => this.isWatched(s.c.id)),
  );

  private bases = new Map<string, Collection>();
  private synced: Synced | undefined;
  /** Called after every change made here (sync.ts sends it soon). */
  onchange: () => void = () => undefined;

  constructor(private readonly storage: CollectionStorage) {}

  // Writes go one after the other, in the order of the changes.
  private writing: Promise<unknown> = Promise.resolve();
  private write(fn: () => Promise<unknown>): Promise<unknown> {
    this.writing = this.writing.then(fn).then(
      () => undefined,
      (e: unknown) => {
        this.storageError = e instanceof Error ? e.message : String(e);
      },
    );
    return this.writing;
  }

  /** Reads what is stored in the browser (again: another tab may have changed it). */
  async load(): Promise<void> {
    await this.writing;
    const before = this.ownRecords;
    try {
      const s = await this.storage.load();
      const own = new Map(s.own.map((r) => [r.c.id, r]));
      for (const [id, r] of this.ownRecords) {
        const stored = own.get(id);
        if (stored) own.set(id, { ...stored, ...r, c: merge(stored.c, r.c) });
        // Not stored: just made, or storing doesn't work; otherwise another tab deleted it.
        else if (!before.has(id) || this.storageError) own.set(id, r);
      }
      this.ownRecords = own;
      this.sharedRecords = new Map(s.shared.map((c) => [c.id, c]));
      this.bases = new Map(s.bases.map((c) => [c.id, c]));
      this.watches = mergeMap((s.kv.watches as StampedMap | undefined) ?? {}, this.watches);
      this.synced = s.kv.synced as Synced | undefined;
    } catch (e) {
      this.storageError = e instanceof Error ? e.message : String(e);
    }
  }

  get(id: string): ShownCollection | undefined {
    return this.own.find((s) => s.c.id === id) ?? this.shared.find((s) => s.c.id === id);
  }

  private setOwn(r: OwnRecord): Promise<unknown> {
    this.ownRecords = new Map(this.ownRecords).set(r.c.id, r);
    return this.write(() => this.storage.putOwn(r));
  }

  private dropOwn(id: string): Promise<unknown> {
    const next = new Map(this.ownRecords);
    next.delete(id);
    this.ownRecords = next;
    this.bases.delete(id);
    return this.write(() => this.storage.dropOwn(id));
  }

  // --- Changes -----------------------------------------------------------------------------------------------

  create(name: string, color: string, isPrivate: boolean, from?: Collection): string {
    const now = Date.now();
    const c: Collection = {
      id: `c-${now.toString(36)}${Math.random().toString(36).slice(2, 10)}`,
      name: [name, now],
      color: [color, now],
      private: [isPrivate, now],
      variants: [from?.variants[0] ?? "none", now],
      cards: Object.fromEntries(
        Object.entries(from?.cards ?? {}).flatMap(([id, [n]]) =>
          n ? [[id, [n, now] as Stamped<number>]] : [],
        ),
      ),
    };
    void this.setOwn({ c });
    this.onchange();
    return c.id;
  }

  private change(id: string, fn: (c: Collection) => Collection): void {
    const r = this.ownRecords.get(id);
    if (!r || r.c.deleted) return;
    const c = fn(r.c);
    if (c === r.c) return;
    void this.setOwn({ ...r, c });
    this.onchange();
  }

  update(id: string, fn: (c: Collection) => Collection): void {
    this.change(id, fn);
  }

  setCount(id: string, print: string, n: number): void {
    this.change(id, (c) => setCopies(c, { [print]: n }));
  }

  setInfo(id: string, info: { name?: string; color?: string; private?: boolean; variants?: VariantMode }) {
    this.change(id, (c) => {
      const next = { ...c };
      if (info.name !== undefined && info.name !== c.name[0]) next.name = [info.name, stamp(c.name)];
      if (info.color !== undefined && info.color !== c.color[0]) next.color = [info.color, stamp(c.color)];
      if (info.private !== undefined && info.private !== c.private[0])
        next.private = [info.private, stamp(c.private)];
      if (info.variants !== undefined && info.variants !== c.variants[0])
        next.variants = [info.variants, stamp(c.variants)];
      return next;
    });
  }

  remove(id: string): void {
    const r = this.ownRecords.get(id);
    if (!r) return;
    // Never on the server: just gone. Otherwise a marker until the server knows.
    if (!r.owner && !this.bases.has(id)) void this.dropOwn(id);
    else this.change(id, (c) => ({ ...c, deleted: true, cards: {} }));
  }

  isWatched(id: string): boolean {
    return this.watches[id]?.[0] === 1;
  }

  watch(id: string, on: boolean): void {
    this.setWatches({ ...this.watches, [id]: [on ? 1 : 0, stamp(this.watches[id])] });
    this.onchange();
  }

  private setWatches(w: StampedMap) {
    this.watches = w;
    void this.write(() => this.storage.putKv("watches", w));
  }

  // --- Cloud sync --------------------------------------------------------------------------------------------

  /** Syncs with the server as user `me`. */
  async sync(me: string, api: CollectionApi): Promise<void> {
    // Another account's collections from an earlier sign-in on this device: they are on the server.
    if (this.synced && this.synced.user !== me) {
      this.setWatches({});
    }
    for (const [id, r] of this.ownRecords) if (r.owner && r.owner !== me) await this.dropOwn(id);

    const since = this.synced?.user === me ? this.synced.rev : 0;
    const answer = await api<CollectionsAnswer>(`collections?since=${since}`);

    const shared = new Map(answer.full ? [] : this.sharedRecords);
    const onServer = new Set<string>();
    for (const c of answer.collections) {
      onServer.add(c.id);
      if (c.owner === me) await this.fromServer(me, c);
      else if (c.deleted) shared.delete(c.id);
      else shared.set(c.id, c);
    }
    if (answer.full)
      for (const id of [...this.bases.keys()])
        if (!onServer.has(id)) {
          this.bases.delete(id);
          await this.write(() => this.storage.dropBase(id));
        }
    if (answer.full || answer.collections.some((c) => c.owner !== me)) {
      this.sharedRecords = shared;
      await this.write(() => this.storage.setShared([...shared.values()]));
    }

    for (const id of [...this.ownRecords.keys()]) {
      const r = this.ownRecords.get(id);
      if (!r) continue;
      const upload = changes(r.c, this.bases.get(id));
      if (!upload) continue;
      if (!r.owner) await this.setOwn({ ...r, owner: me });
      const saved = await api<SyncCollection>(`collections/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify(upload),
      });
      await this.fromServer(me, saved);
    }

    let onServerWatches = answer.watches;
    const mine = mergeMap(onServerWatches, this.watches);
    const upload = newer(mine, onServerWatches);
    if (Object.keys(upload).length)
      onServerWatches = await api<StampedMap>("watches", { method: "PUT", body: JSON.stringify(upload) });
    if (Object.keys(newer(onServerWatches, this.watches)).length)
      this.setWatches(mergeMap(this.watches, onServerWatches));

    // Own uploads come back once with the next sync (others may have written in between).
    this.synced = { user: me, rev: answer.rev };
    const synced = this.synced;
    await this.write(() => this.storage.putKv("synced", synced));
  }

  /** The server's version of an own collection, merged with what was changed here meanwhile. */
  private async fromServer(me: string, s: SyncCollection): Promise<void> {
    const { owner: _o, ownerName: _n, ...c } = s;
    const local = this.ownRecords.get(c.id);
    if (c.deleted) {
      if (local) await this.dropOwn(c.id);
      return;
    }
    this.bases.set(c.id, c);
    await this.write(() => this.storage.putBase(c));
    if (local && local.owner === me && !changes(c, local.c)) return;
    await this.setOwn({ c: local ? merge(local.c, c) : c, owner: me });
  }

  /** After signing out: the other users' collections are no longer shown. */
  async signedOut(): Promise<void> {
    this.sharedRecords = new Map();
    this.synced = this.synced && { ...this.synced, rev: 0 };
    const synced = this.synced;
    await this.write(async () => {
      await this.storage.setShared([]);
      if (synced) await this.storage.putKv("synced", synced);
    });
  }
}

export const collections = new Collections(collectionStorage());

// --- Where the Cards tab is, and settings of this device ------------------------------------------------------

const VIEW_KEY = "gcg-battle-simulator.cards-view";
const FOREIGN_KEY = "gcg-battle-simulator.collection-variants";

function read<T>(key: string): T | undefined {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? undefined;
  } catch {
    return undefined;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered then.
  }
}

export interface CardsView {
  tab: "cards" | "collections";
  /** Opened collection. */
  open?: string;
}
export const readView = (): CardsView => read<CardsView>(VIEW_KEY) ?? { tab: "cards" };
export const saveView = (v: CardsView) => store(VIEW_KEY, v);

/** Variant filter of another user's collection: as its owner has it until it is changed on this device. */
export const foreignVariants = (c: Collection): VariantMode =>
  read<Record<string, VariantMode>>(FOREIGN_KEY)?.[c.id] ?? c.variants[0];
export const setForeignVariants = (id: string, mode: VariantMode) =>
  store(FOREIGN_KEY, { ...read<Record<string, VariantMode>>(FOREIGN_KEY), [id]: mode });
