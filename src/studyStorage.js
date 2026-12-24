export const AUTO = 'drug_cards_auto_update';
const SNAPSHOT = 'drug_cards_before_update';
const checks = {
  drug_cards_major: v => v === 'med' || v === 'non-med',
  drug_cards_realistic: isFlag,
  enable_breaks: isFlag,
  [AUTO]: isFlag,
  drug_cards_progress: v => isObject(JSON.parse(v)),
  drug_cards_disabled: v => Array.isArray(JSON.parse(v)),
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
    if (!valid(key, storage.getItem(key)) && valid(key, data[key])) {
      storage.setItem(key, data[key]);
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
  try { restore(localStorage, localStorage.getItem(SNAPSHOT)); } catch { /* retain live records */ }
}

// Serialize native writes so an older, slower write cannot replace a newer one.
export function mirror() {
  if (!window.mygo?.call || loadFailed) return;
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
