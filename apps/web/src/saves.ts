// Save slots in IndexedDB (never localStorage). Each slot keeps the latest data, and a backup copy that is
// written before a different game build first overwrites it, so an update can never destroy a save.
export interface SlotMeta { slot: string; build: string; savedAt: number; day: number }
interface Row { slot: string; build: string; savedAt: number; day: number; data: Uint8Array }

const DB = 'frontline', STORE = 'saves';

function open(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = factory.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'slot' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function req<T>(r: IDBRequest<T>): Promise<T> { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export class Saves {
  private constructor(private db: IDBDatabase, private build: string) {}
  static async open(build: string, factory?: IDBFactory): Promise<Saves> { return new Saves(await open(factory), build); }

  private store(mode: IDBTransactionMode): IDBObjectStore { return this.db.transaction(STORE, mode).objectStore(STORE); }
  async get(slot: string): Promise<Row | undefined> { return req<Row | undefined>(this.store('readonly').get(slot)); }

  async save(slot: string, data: Uint8Array, day: number): Promise<void> {
    const old = await this.get(slot);
    // first write by a different build: keep the previous save as slot~backup
    if (old && old.build !== this.build) await req(this.store('readwrite').put({ ...old, slot: slot + '~backup' }));
    await req(this.store('readwrite').put({ slot, build: this.build, savedAt: Date.now(), day, data } satisfies Row));
  }
  async load(slot: string): Promise<Uint8Array | undefined> { return (await this.get(slot))?.data; }
  async list(): Promise<SlotMeta[]> {
    const rows = await req<Row[]>(this.store('readonly').getAll());
    return rows.map(({ slot, build, savedAt, day }) => ({ slot, build, savedAt, day }));
  }
  async remove(slot: string): Promise<void> { await req(this.store('readwrite').delete(slot)); }
  close(): void { this.db.close(); }
}
