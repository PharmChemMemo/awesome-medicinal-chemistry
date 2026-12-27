import { imageOptions } from './imageOptions.js';

export const AUTO = 'drug_cards_auto_update';
const SNAPSHOT = 'drug_cards_before_update';
const checks = {
  drug_cards_major: v => v === 'med' || v === 'non-med',
  drug_cards_realistic: v => !!imageOptions(JSON.parse(v)),
  enable_breaks: isFlag,
  [AUTO]: isFlag,
  drug_cards_progress: v => validProgress(JSON.parse(v)),
  drug_cards_disabled: v => validDisabled(JSON.parse(v)),
};

function isFlag(v) { return v === 'true' || v === 'false'; }
function isObject(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function valid(key, value) {
  try { return typeof value === 'string' && checks[key](value); } catch { return false; }
}

export function automatic(storage) {
  return storage.getItem(AUTO) !== 'false';
}

export function snapshot(storage) {
  const entries = Object.keys(checks).map(key => [key, storage.getItem(key)]);
  if (!entries.every(([key, value]) => valid(key, value))) throw Error('backup');
  return JSON.stringify(Object.fromEntries(entries));
}

// Restore before React initializes its defaults. Existing valid values always win.
export function restore(storage, raw) {
  if (!raw) return;
  const data = JSON.parse(raw);
  if (!isObject(data)) return;
  for (const key of Object.keys(checks)) {
    const old = storage.getItem(key);
    if (!valid(key, old) && valid(key, data[key])) {
      const value = key === 'drug_cards_progress' && old
        ? JSON.stringify({ ...JSON.parse(data[key]), ...salvage(old) }) : data[key];
      saveStored(storage, key, value);
    }
  }
}

let pending = Promise.resolve();
let loadFailed = false;

export async function prepareStorage() {
  if (window.mygo?.call) {
    try { restore(localStorage, await window.mygo.call('Updates.Load')); }
    catch { loadFailed = true; }
  }
  for (const key of [PREVIOUS, SNAPSHOT]) {
    try { restore(localStorage, localStorage.getItem(key)); } catch { /* try the other copy */ }
  }
}

// Serialize native writes so an older, slower write cannot replace a newer one.
export function mirror() {
  if (!window.mygo?.call) return;
  if (loadFailed) throw Error('backup');
  const data = snapshot(localStorage);
  pending = pending.catch(() => {}).then(() => window.mygo.call('Updates.Save', data));
  return pending;
}

export async function backup() {
  if (loadFailed) throw Error('backup');
  await pending.catch(() => {});
  const data = snapshot(localStorage);
  localStorage.setItem(SNAPSHOT, data);
  if (localStorage.getItem(SNAPSHOT) !== data) throw Error('backup');
  return data;
}

const PREVIOUS = 'drug_cards_previous';
export const BEFORE_IMPORT = 'drug_cards_before_import';
const statuses = ['known', 'unknown', 'mastered', 'learning'];
const integer = (v, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const timestamp = v => integer(v, 8640000000000000);
function validMemory(record) {
  const { fsrs, history, nextReviewAt, intervalDays } = record;
  if (fsrs === undefined) return history === undefined && (intervalDays === undefined || integer(intervalDays, 3650));
  const stability = v => Number.isFinite(v) && v >= 0.0001 && v <= 36500;
  return isObject(fsrs) && stability(fsrs.stability) && stability(fsrs.stabilityFast) &&
    Number.isFinite(fsrs.difficulty) && fsrs.difficulty >= 1 && fsrs.difficulty <= 10 &&
    integer(fsrs.state, 3) && fsrs.state > 0 && fsrs.scheduleStatus === ['new', 'learning', 'review', 'learning'][fsrs.state] &&
    integer(fsrs.learningStep) && integer(fsrs.reps) && integer(fsrs.lapses, fsrs.reps) &&
    timestamp(fsrs.lastReviewAt) && timestamp(nextReviewAt) &&
    Number.isFinite(intervalDays) && intervalDays >= 0 && intervalDays <= 3650 &&
    Array.isArray(history) && history.length > 0 && history.length === fsrs.reps &&
    history.every(item => Array.isArray(item) && item.length === 2 && timestamp(item[0]) && integer(item[1], 4) && item[1] > 0);
}
function validRecord(r) {
  if (typeof r === 'string') return statuses.includes(r);
  if (!isObject(r) || (r.status == null && r.learningStage == null)) return false;
  return (r.status === undefined || statuses.includes(r.status)) &&
    (r.learningStage === undefined || integer(r.learningStage, 3)) &&
    (r.reviewTempStage == null || r.reviewTempStage === 'check' || integer(r.reviewTempStage, 2)) &&
    (r.lastReviewed === undefined || timestamp(r.lastReviewed)) &&
    (r.nextReviewAt === undefined || timestamp(r.nextReviewAt)) &&
    (r.correctStreak === undefined || integer(r.correctStreak, 1000000)) &&
    validMemory(r) &&
    (r.easeFactor === undefined || (Number.isFinite(r.easeFactor) && r.easeFactor >= 1.3));
}
function validProgress(data) {
  return isObject(data) && Object.entries(data).every(([id, record]) =>
    !!id && !Object.hasOwn(Object.prototype, id) && validRecord(record));
}
function validDisabled(data) {
  return Array.isArray(data) && data.every(id => typeof id === 'string' && id.length > 0);
}

// One damaged entry must not invalidate unrelated cards in either major.
function salvage(raw) {
  try {
    const entries = JSON.parse(raw);
    if (isObject(entries)) {
      return Object.fromEntries(Object.entries(entries).filter(([id, r]) =>
        id && !Object.hasOwn(Object.prototype, id) && validRecord(r)));
    }
  } catch { /* the original bytes are kept by saveStored */ }
  return {};
}

export function readStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (valid(key, raw)) return key === 'drug_cards_major' ? raw : JSON.parse(raw);
    if (raw && key === 'drug_cards_progress') return salvage(raw);
  } catch { /* unavailable or damaged storage */ }
  return fallback;
}

export function saveStored(storage, key, raw) {
  const old = storage.getItem(key);
  if (old === raw) return;
  if (!valid(key, raw)) throw Error('invalid record');
  if (old != null && !valid(key, old)) {
    storage.setItem(key + '_damaged', old);
  } else if (old && key === 'drug_cards_progress' && old !== '{}') {
    storage.setItem(PREVIOUS, JSON.stringify({ [key]: old }));
  }
  storage.setItem(key, raw);
}

export function validateImport(data) {
  if (!isObject(data) || !['progress', 'disabledDrugs', 'preferences'].some(key => key in data)) throw Error('empty');
  if ('progress' in data && !validProgress(data.progress)) throw Error('progress');
  if ('disabledDrugs' in data && !validDisabled(data.disabledDrugs)) throw Error('disabled');
  if ('preferences' in data) {
    const prefs = data.preferences;
    if (!isObject(prefs) || ('currentMajor' in prefs && !checks.drug_cards_major(prefs.currentMajor)) ||
      ('imageOptions' in prefs && (!isObject(prefs.imageOptions) || !imageOptions(prefs.imageOptions))) ||
      ['autoUpdate', 'realisticMode', 'enableBreaks'].some(k => k in prefs && typeof prefs[k] !== 'boolean')) {
      throw Error('preferences');
    }
  }
}

// Merge across both majors, retaining newer answers and unknown legacy IDs.
export function mergeProgress(current, incoming) {
  const merged = { ...current };
  for (const [id, entry] of Object.entries(incoming)) {
    if (!merged[id] || (entry.lastReviewed ?? 0) > (merged[id].lastReviewed ?? 0)) merged[id] = entry;
  }
  return merged;
}

// If any write fails, restore the prior values and leave the import checkpoint intact.
export function applyImport(storage, data) {
  validateImport(data);
  const before = snapshot(storage);
  const prefs = data.preferences ?? {};
  const updates = {
    drug_cards_progress: data.progress,
    drug_cards_disabled: data.disabledDrugs,
    drug_cards_major: prefs.currentMajor,
    drug_cards_realistic: prefs.imageOptions ?? prefs.realisticMode,
    enable_breaks: prefs.enableBreaks,
    [AUTO]: prefs.autoUpdate,
  };
  storage.setItem(BEFORE_IMPORT, before);
  if (storage.getItem(BEFORE_IMPORT) !== before) throw Error('backup');
  try {
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;
      saveStored(storage, key, typeof value === 'string' ? value : JSON.stringify(value));
    }
  } catch (err) {
    for (const [key, value] of Object.entries(JSON.parse(before))) storage.setItem(key, value);
    throw err;
  }
}

export function beforeImport(storage) {
  const saved = JSON.parse(storage.getItem(BEFORE_IMPORT));
  if (!saved || !Object.keys(checks).every(key => valid(key, saved[key]))) return null;
  return {
    progress: JSON.parse(saved.drug_cards_progress),
    disabledDrugs: JSON.parse(saved.drug_cards_disabled),
    preferences: {
      currentMajor: saved.drug_cards_major, autoUpdate: saved[AUTO] === 'true',
      enableBreaks: saved.enable_breaks === 'true', imageOptions: imageOptions(JSON.parse(saved.drug_cards_realistic)),
    },
  };
}
