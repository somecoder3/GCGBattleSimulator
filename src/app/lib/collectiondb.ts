// Storage of the collections in the browser. A database of its own (not another version of the one in
// db.ts): raising that version would be blocked by tabs that still run an older app.

import { merge, type Collection } from "../../data/collections";
import type { SyncCollection } from "../../sync/types";

export interface OwnRecord {
  c: Collection;
  /** Account it belongs to once it was synced. */
  owner?: string;
}

export interface CollectionStorage {
  load(): Promise<{
    own: OwnRecord[];
    bases: Collection[];
    shared: SyncCollection[];
    kv: Record<string, unknown>;
  }>;
  /** Merged with the stored version (another tab may have changed it). */
  putOwn(r: OwnRecord): Promise<void>;
  /** Removes an own collection and its base. */
  dropOwn(id: string): Promise<void>;
  putBase(c: Collection): Promise<void>;
  dropBase(id: string): Promise<void>;
  setShared(list: SyncCollection[]): Promise<void>;
  putKv(key: string, value: unknown): Promise<void>;
}

/** For tests, and where there is no IndexedDB. */
export function memoryStorage(): CollectionStorage {
  const own = new Map<string, OwnRecord>();
  const bases = new Map<string, Collection>();
  let shared: SyncCollection[] = [];
  const kv: Record<string, unknown> = {};
  return {
    load: async () => ({ own: [...own.values()], bases: [...bases.values()], shared, kv: { ...kv } }),
    putOwn: async (r) => void own.set(r.c.id, r),
    dropOwn: async (id) => {
      own.delete(id);
      bases.delete(id);
    },
    putBase: async (c) => void bases.set(c.id, c),
    dropBase: async (id) => void bases.delete(id),
    setShared: async (list) => void (shared = list),
    putKv: async (key, value) => void (kv[key] = value),
  };
}

const STORES = ["own", "bases", "shared", "kv"] as const;
type Name = (typeof STORES)[number];

function browserStorage(): CollectionStorage {
  let opening: Promise<IDBDatabase> | undefined;
  const open = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("gcg-battle-simulator-collections", 1);
      request.onupgradeneeded = () => {
        for (const s of STORES) request.result.createObjectStore(s);
      };
      request.onsuccess = () => {
        // Never blocks a later version in another tab.
        request.result.onversionchange = () => {
          request.result.close();
          opening = undefined;
        };
        resolve(request.result);
      };
      request.onerror = () => reject(request.error ?? new Error("IndexedDB not available"));
    }));

  /** One transaction over `names`; done when it is complete. */
  async function tx(names: Name[], mode: IDBTransactionMode, fn: (s: (n: Name) => IDBObjectStore) => void) {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(names, mode);
      t.oncomplete = () => resolve();
      t.onerror = t.onabort = () => reject(t.error ?? new Error("IndexedDB request failed"));
      fn((n) => t.objectStore(n));
    });
  }

  return {
    async load() {
      const result = {
        own: [] as OwnRecord[],
        bases: [] as Collection[],
        shared: [] as SyncCollection[],
        kv: {} as Record<string, unknown>,
      };
      await tx([...STORES], "readonly", (s) => {
        s("own").getAll().onsuccess = (e) => (result.own = (e.target as IDBRequest<OwnRecord[]>).result);
        s("bases").getAll().onsuccess = (e) => (result.bases = (e.target as IDBRequest<Collection[]>).result);
        s("shared").getAll().onsuccess = (e) =>
          (result.shared = (e.target as IDBRequest<SyncCollection[]>).result);
        for (const key of ["watches", "synced"])
          s("kv").get(key).onsuccess = (e) => (result.kv[key] = (e.target as IDBRequest<unknown>).result);
      });
      return result;
    },
    putOwn: (r) =>
      tx(["own"], "readwrite", (s) => {
        const own = s("own");
        own.get(r.c.id).onsuccess = (e) => {
          const before = (e.target as IDBRequest<OwnRecord | undefined>).result;
          own.put(before ? { ...r, c: merge(before.c, r.c) } : r, r.c.id);
        };
      }),
    dropOwn: (id) =>
      tx(["own", "bases"], "readwrite", (s) => {
        s("own").delete(id);
        s("bases").delete(id);
      }),
    putBase: (c) => tx(["bases"], "readwrite", (s) => void s("bases").put(c, c.id)),
    dropBase: (id) => tx(["bases"], "readwrite", (s) => void s("bases").delete(id)),
    setShared: (list) =>
      tx(["shared"], "readwrite", (s) => {
        s("shared").clear();
        for (const c of list) s("shared").put(c, c.id);
      }),
    putKv: (key, value) => tx(["kv"], "readwrite", (s) => void s("kv").put(value, key)),
  };
}

export const collectionStorage = (): CollectionStorage =>
  typeof indexedDB === "undefined" ? memoryStorage() : browserStorage();
