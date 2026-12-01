import { IDBFactory } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { Saves } from './saves.js';

it('saves, lists, and backs up when a new build first overwrites a slot', async () => {
  const f = new IDBFactory();
  const a = await Saves.open('1.0', f);
  await a.save('slot1', new Uint8Array([1, 2, 3]), 4);
  expect(Array.from((await a.load('slot1')) ?? [])).toEqual([1, 2, 3]);
  a.close();
  const b = await Saves.open('1.1', f);
  await b.save('slot1', new Uint8Array([9]), 5);
  expect(Array.from((await b.load('slot1~backup')) ?? [])).toEqual([1, 2, 3]);
  expect(Array.from((await b.load('slot1')) ?? [])).toEqual([9]);
  expect((await b.list()).map((s) => s.slot).sort()).toEqual(['slot1', 'slot1~backup']);
});
