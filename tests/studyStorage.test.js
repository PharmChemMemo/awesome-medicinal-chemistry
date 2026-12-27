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

import { applyImport, beforeImport, mergeProgress, saveStored, validateImport } from '../src/studyStorage.js';

test('invalid imports are rejected before writing, and merges retain newer progress', () => {
  const db = storage();
  restore(db, JSON.stringify(records));
  for (const data of [{}, {progress:[]}, {progress:{abc:null}}, {progress:{x:{status:'mastered',nextReviewAt:'never'}}},
    {preferences:{realisticMode:'false'}}, {disabledDrugs:[42]}]) {
    assert.throws(() => applyImport(db,data));
    assert.equal(snapshot(db),JSON.stringify(records));
  }
  const old = JSON.parse(records.drug_cards_progress);
  const progress = mergeProgress(old, {'fam-Oxazepam':{status:'unknown',lastReviewed:1}, new:{learningStage:1}});
  assert.equal(progress['fam-Oxazepam'].status,'mastered');
  validateImport({progress});
  applyImport(db, {progress});
  assert.deepEqual(beforeImport(db).progress,old);
  assert.equal(JSON.parse(db.getItem('drug_cards_progress')).new.learningStage,1);
});

test('partial storage failure rolls back the import and keeps the previous progress', () => {
  const db = storage();
  restore(db, JSON.stringify(records));
  const set = db.setItem;
  db.setItem = (k, v) => { if (v === '["new"]') throw Error('quota'); set(k,v); };
  assert.throws(() => applyImport(db,{progress:{x:'known'}, disabledDrugs:['new']}), /quota/);
  assert.equal(snapshot(db),JSON.stringify(records));
  saveStored(db, 'drug_cards_progress', '{"other":"unknown"}');
  assert.equal(JSON.parse(db.getItem('drug_cards_previous')).drug_cards_progress, records.drug_cards_progress);
});

test('recovery salvages valid card records and keeps the damaged original', () => {
  const db = storage();
  const raw = JSON.stringify({A: {status:'mastered', lastReviewed:42},B:null});
  db.setItem('drug_cards_progress',raw);
  restore(db, JSON.stringify({drug_cards_progress:'{"A":"unknown","B":"known"}'}));
  assert.equal(db.getItem('drug_cards_progress_damaged'),raw);
  assert.deepEqual(JSON.parse(db.getItem('drug_cards_progress')),{A:{status:'mastered',lastReviewed:42},B:'known'});
});

test('split display preferences survive backup, legacy import and undo', () => {
  const db = storage();
  restore(db, JSON.stringify(records));
  const options = { monochrome: false, randomRotation: true };
  applyImport(db, { preferences: { imageOptions: options } });
  assert.deepEqual(beforeImport(db).preferences.imageOptions, { monochrome: true, randomRotation: true });
  const copy = storage();
  restore(copy, snapshot(db));
  assert.deepEqual(JSON.parse(copy.getItem('drug_cards_realistic')), options);
  applyImport(copy, { preferences: { realisticMode: false } });
  assert.equal(copy.getItem('drug_cards_realistic'), 'false');
  applyImport(copy, beforeImport(copy));
  assert.deepEqual(JSON.parse(copy.getItem('drug_cards_realistic')), options);
  for (const bad of [null, {}, { monochrome: true, randomRotation: 1 }]) {
    assert.throws(() => applyImport(copy, { preferences: { imageOptions: bad } }), /preferences/);
  }
});
