import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTO, automatic, backup, mirror, prepareStorage, restore, snapshot } from '../src/studyStorage.js';

function storage() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    clear: () => items.clear(),
  };
}
const records = {
  drug_cards_major: 'non-med',
  drug_cards_realistic: 'true',
  enable_breaks: 'false',
  [AUTO]: 'false',
  drug_cards_progress: JSON.stringify({ 'fam-Oxazepam': { status: 'mastered', lastReviewed: 1720 } }),
  drug_cards_disabled: '["test-id"]',
};

test('old installs default on, opt-out and previous study history survive', async () => {
  const old = storage();
  assert.equal(automatic(old), true);
  restore(old, JSON.stringify(records));
  assert.equal(automatic(old), false);
  old.setItem('unrelated', 'not part of the backup');
  assert.deepEqual(JSON.parse(snapshot(old)), records);
  const fresh = storage();
  fresh.setItem('drug_cards_major', 'med');
  fresh.setItem('drug_cards_progress', '{');
  restore(fresh, snapshot(old));
  assert.deepEqual(JSON.parse(snapshot(fresh)), { ...records, drug_cards_major: 'med' });
  assert.equal(fresh.getItem('unrelated'), null);
});

test('writes remain ordered and a fresh WebView restores before mounting', async () => {
  Object.defineProperty(globalThis, "localStorage", { value: storage(), configurable: true });
  const writes = [];
  globalThis.window = { mygo: { call: async (method, value) => {
    if (method === 'Updates.Load') return writes.at(-1);
    assert.equal(method, 'Updates.Save');
    writes.push(value);
  } } };
  restore(localStorage, JSON.stringify(records));
  mirror();
  localStorage.setItem('enable_breaks', 'true');
  mirror();
  const saved = await backup();
  assert.equal(writes.length, 2);
  assert.equal(saved, writes[1]);
  localStorage.clear();
  await prepareStorage();
  assert.equal(snapshot(localStorage), saved);
  assert.equal(await backup(), saved);
  localStorage.setItem('drug_cards_progress', 'not JSON');
  await assert.rejects(backup(), /backup/);
  assert.equal(localStorage.getItem('drug_cards_before_update'), saved);
});
