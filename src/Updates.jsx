import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, Download, Spinner } from '@phosphor-icons/react';
import { AUTO, automatic, backup, mirror } from './studyStorage';

const native = window.mygo?.call ? window.mygo : null;
const day = 86400000;
const checkedKey = 'drug_cards_update_check';
const webEntry = document.querySelector('script[type="module"][src]')?.getAttribute('src');

async function checkWeb() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch('/version.json', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw Error();
    const { entry } = await response.json();
    if (!webEntry || !/^assets\/index-[\w-]+\.js$/.test(entry)) throw Error();
    return webEntry === '/' + entry ? '' : 'web';
  } finally { clearTimeout(timer); }
}

export function useUpdates(records, storageError) {
  const [enabled, setEnabled] = useState(() => { try { return automatic(localStorage); } catch { return false; } });
  const [version, setVersion] = useState('');
  const [available, setAvailable] = useState('');
  const [phase, setPhase] = useState('idle');
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState('');
  const [backupError, setBackupError] = useState(false);
  const request = useRef(0);
  const busy = useRef(false);
  const [progress, disabled, major, realistic, breaks] = records;

  // This effect follows the legacy persistence effects in App.
  useEffect(() => {
    try {
      localStorage.setItem(AUTO, String(enabled));
      if (storageError) return;
      mirror()?.then(() => setBackupError(false), () => setBackupError(true));
    } catch { setBackupError(true); }
  }, [progress, disabled, major, realistic, breaks, enabled, storageError]);

  useEffect(() => {
    if (native) native.call('Updates.Version').then(setVersion).catch(() => {});
  }, []);

  const check = useCallback(async (manual = true) => {
    if (busy.current) return;
    const now = Date.now();
    const id = ++request.current;
    busy.current = true;
    setError('');
    setPhase('checking');
    try {
      const next = native ? await native.call('Updates.Check') : await checkWeb();
      if (id !== request.current) return;
      setAvailable(next);
      setPhase(next ? 'ready' : 'current');
      try { localStorage.setItem(checkedKey, JSON.stringify({ at: now, next, current: native ? version : webEntry })); } catch { /* optional cache */ }
    } catch {
      if (id !== request.current) return;
      setPhase('idle');
      if (manual) setError('暂时无法检查更新，请稍后重试。');
    } finally {
      if (id === request.current) busy.current = false;
    }
  }, [version]);

  useEffect(() => {
    if (!enabled || (native && !version)) return;
    const run = () => {
      if (document.hidden || busy.current) return;
      try {
        const last = JSON.parse(localStorage.getItem(checkedKey));
        const age = Date.now() - last.at;
        if (age >= 0 && age < day && last.current === (native ? version : webEntry)) {
          if (last.next && typeof last.next === 'string') setAvailable(last.next);
          return;
        }
      } catch { /* first launch */ }
      check(false);
    };
    const timer = setTimeout(run, 500);
    const interval = setInterval(run, day);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', run);
    };
  }, [enabled, version, check]);

  function changeEnabled(value) {
    if (!value && phase === 'checking') {
      request.current++;
      busy.current = false;
      setPhase('idle');
    }
    setEnabled(value);
  }

  async function install() {
    if (busy.current || !available) return;
    busy.current = true;
    setPhase('installing');
    setPercent(0);
    setError('');
    let timer;
    try {
      if (storageError) throw Error('backup');
      const data = await backup();
      if (!native) {
        location.reload();
        return;
      }
      timer = setInterval(() => {
        native.call('Updates.Percent').then(setPercent).catch(() => {});
      }, 400);
      await native.call('Updates.Install', available, data);
      setPhase('installer');
    } catch (e) {
      const msg = String(e);
      setError(/backup|QuotaExceeded/.test(msg) ? '未能备份，已停止更新。请先导出学习记录。'
        : /签名|Identity/.test(msg) ? '签名或版本不匹配，无法覆盖安装。请勿卸载原应用。'
        : /允许|Permission/.test(msg) ? '请在系统设置中允许安装更新，然后重试。'
        : /replace|storage/.test(msg) ? '应用目录不可写，请确认权限及可用空间后重试。'
        : '更新未完成，请重新检查更新后再试。学习记录已保留。');
      setPhase('ready');
    } finally {
      clearInterval(timer);
      busy.current = false;
    }
  }
  return { enabled, changeEnabled, check, version, available, phase, percent, install, error, backupError };
}

export function UpdatePanel({ updates: u }) {
  const checking = u.phase === 'checking';
  const installing = u.phase === 'installing';
  return (
    <section className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 id="auto-update" className="font-bold text-slate-800">自动检查更新</h3>
          <p className="mt-1 text-sm text-slate-500">每天检查一次，确认后再更新</p>
        </div>
        <label className="relative inline-flex cursor-pointer">
          <input type="checkbox" aria-labelledby="auto-update" className="peer sr-only" checked={u.enabled}
            disabled={installing} onChange={e => u.changeEnabled(e.target.checked)} />
          <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-indigo-600 peer-focus-visible:ring-4 peer-focus-visible:ring-indigo-200" />
          <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
        </label>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-indigo-100 pt-3 text-sm">
        <span className="text-slate-600" aria-live="polite">
          {native ? (u.version ? '当前版本 v' + u.version : '应用版本') : '网页版'}
          {u.phase === 'current' && ' · 已是最新'}
        </span>
        <button onClick={() => u.check()} disabled={checking || installing}
          className="inline-flex items-center gap-1 font-bold text-indigo-700 disabled:opacity-60">
          <ArrowCounterClockwise className={checking ? 'animate-spin' : ''} />
          {checking ? '检查中…' : '立即检查'}
        </button>
      </div>
      {u.available && <div className="mt-3">
        <p className="text-sm text-slate-600">{native ? '发现新版本 v' + u.available : '网页有新版本'}，更新前会自动备份学习进度和设置。</p>
        <button disabled={installing || checking} onClick={u.install}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 p-3 text-sm font-bold text-white disabled:opacity-70">
          {installing ? <Spinner className="animate-spin" /> : <Download weight="bold" />}
          {installing ? (u.percent === 100 ? '正在校验并安装…' : '正在更新 ' + u.percent + '%') : native ? '下载并更新' : '备份并刷新'}
        </button>
        {u.phase === 'installer' && <p role="status" className="mt-2 text-sm">已交给系统安装，请按系统提示确认。</p>}
      </div>}
      {(u.error || u.backupError) && <p role="alert" className="mt-2 text-sm text-rose-700">{u.error || '本地备份失败，请先导出记录。'}</p>}
    </section>
  );
}
