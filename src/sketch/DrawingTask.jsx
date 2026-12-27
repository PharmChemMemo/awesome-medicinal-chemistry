import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  CornersIn,
  CornersOut,
  Eye,
  Question,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import { useCanvas } from './useCanvas';
import { assess } from './chemistry';
import { Snapshot, Structure } from './Structure';
import { CanvasStatus, History, IconButton, Palette, Toolbar } from './Tools';
import { RatingButtons } from '../ReviewCards';
import './sketch.css';

function WorkSurface({ api, isSalt }) {
  const { g, view, handlers, draft, box, selected, hover } = api;
  const cursor = api.panning || api.tool === 'pan' ? 'grab' : api.tool === 'select' ? 'default' : 'crosshair';
  const step = 22 * view.k * (view.k < 0.55 ? 2 : 1);
  return (
    <div
      className="sk-field"
      style={{ backgroundSize: step + 'px ' + step + 'px', backgroundPosition: view.x + 'px ' + view.y + 'px' }}
    >
      <svg
        className="sk-canvas"
        aria-label="分子结构画布"
        role="application"
        tabIndex={0}
        style={{ cursor }}
        {...handlers}
      >
        <svg x="50%" y="50%" overflow="visible">
          <g transform={'translate(' + view.x + ',' + view.y + ') scale(' + view.k + ')'}>
            <Structure g={draft || g} preview={!!draft} hover={hover} selected={selected} />
            {box && <rect {...box} fill="#565cf51c" stroke="#5355eb" strokeDasharray="5 3" />}
          </g>
        </svg>
      </svg>
      {!g.atoms.length && !draft && (
        <div className="sk-empty">
          <svg viewBox="0 0 114 76" fill="none" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <g stroke="#adb6ee">
              <path d="M18 36L37 24L57 36V58L37 69L18 58Z M23 39L37 31 M51 39V55 M23 55L37 63 M57 36L76 24L95 35 M73 22V7 M79 22V7" />
            </g>
            <circle cx="76" cy="7" r="5" fill="#f3e7f3" stroke="#dba5c6" />
            <circle cx="95" cy="35" r="5" fill="#e7eeff" stroke="#98a9ec" />
            <path d="M88 52L106 59L99 62L96 70Z" fill="#e3e7ff" stroke="#919be6" strokeLinejoin="round" />
          </svg>
          <strong>点击或拖动开始绘制</strong>
          <span>{isSalt ? '按配比画全离子并标明电荷，结晶水可省略' : '选择环模板快速搭建骨架'}</span>
        </div>
      )}
      <CanvasStatus api={api} />
    </div>
  );
}

function Comparison({ card, graph, image, points }) {
  return (
    <div className="sk-answer">
      <div className="sk-compare">
        <figure>
          <figcaption>你的结构</figcaption>
          <div>
            <Snapshot graph={graph} />
          </div>
        </figure>
        <figure>
          <figcaption>参考结构</figcaption>
          <div>
            <img src={image || card.image} alt="参考结构" />
          </div>
        </figure>
      </div>
      {points && (
        <details>
          <summary>
            <BookOpen size={18} />
            考点要求
          </summary>
          {points.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </details>
      )}
    </div>
  );
}

function Feedback({ status, api }) {
  if (status) {
    const { result, hint } = status;
    const success = result === 'correct',
      note = result === 'note';
    const Icon = success ? CheckCircle : WarningCircle;
    return (
      <div role="status" className={'sk-note ' + (success ? 'sk-ok' : note ? '' : 'sk-bad')}>
        {!note && <Icon weight="fill" size={20} />}
        <div>
          <strong>{{ correct: '回答正确！', incorrect: '结构不匹配', error: '请对照自评' }[result]}</strong>
          {hint && <span>{hint}</span>}
        </div>
      </div>
    );
  }
  return (
    <div className="sk-count" aria-live="polite">
      <span>{api.g.atoms.length} 个原子</span>
      <i />
      <span>{api.g.bonds.length} 个键</span>
    </div>
  );
}

export default function DrawingTask({
  card,
  mode = 'classic',
  image,
  points,
  initial,
  onChange,
  onRate,
  record,
  counter,
  busy,
  done,
  onDone,
  onNext,
  onPrev,
  last,
}) {
  const [panel, setPanel] = useState(null);
  const [status, setStatus] = useState(null);
  const [full, setFull] = useState(false);
  const [reveal, setReveal] = useState(false);
  const timer = useRef(null);
  const classic = mode === 'classic',
    exam = mode === 'exam',
    review = mode === 'review';
  const locked = busy || (classic && status?.result === 'correct');
  const api = useCanvas({
    initial,
    enabled: !locked && !panel && !reveal,
    onEdit: (graph) => {
      setStatus(null);
      onChange?.(graph);
    },
    message: (hint) => setStatus({ result: 'note', hint }),
    close: () => setFull(false),
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [full]);
  useEffect(() => {
    if (!reveal) return;
    function keys(e) {
      if (e.repeat || e.target.closest?.('select,input,textarea,summary')) return;
      if (e.key === 'Escape') setReveal(false);
      if (!classic || busy) return;
      if (e.key === 'ArrowLeft') onRate('unknown');
      if (e.key === 'ArrowRight') onRate('known');
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [reveal, classic, onRate, busy]);

  function check() {
    if (locked || timer.current) return;
    const next = assess(api.g, card.smiles);
    setStatus(next);
    if (review && !['empty', 'invalid'].includes(next.result)) setReveal(true);
    if (classic && next.result === 'correct') {
      timer.current = setTimeout(() => onRate('known'), 1100);
    }
  }
  function compare() {
    if (api.g.atoms.length) setStatus(assess(api.g, card.smiles));
    else setStatus({ result: 'note', hint: '请对照参考结构自评' });
    setReveal(true);
  }
  return (
    <section
      className={'sk-task sk-' + mode + (full ? ' sk-full' : '') + (reveal ? ' sk-reveal' : '')}
      data-card={card.id}
      aria-label="结构默写"
    >
      <header className="sk-heading">
        <div className="sk-drug">
          <div>
            <h2>{card.cn}</h2>
            <span>{card.en}</span>
          </div>
          <p>
            {card.chapter}
            {counter && (
              <>
                <i />
                {counter}
              </>
            )}
          </p>
        </div>
        <div className="sk-actions">
          {!reveal && (
            <>
              <History api={api} openGroups={() => setPanel('groups')} />
              <i />
              <IconButton name="绘图指南" onClick={() => setPanel('help')}>
                <Question size={21} />
              </IconButton>
            </>
          )}
          <IconButton name={full ? '退出全屏' : '全屏绘制'} onClick={() => setFull(!full)}>
            {full ? <CornersIn size={21} /> : <CornersOut size={21} />}
          </IconButton>
          {!reveal && (
            <span className="sk-mode">{exam ? '可在纸上作答' : counter?.replace('Card ', '') || '画结构'}</span>
          )}
        </div>
      </header>
      {reveal ? (
        <Comparison card={card} graph={api.g} image={image} points={points} />
      ) : (
        <div className="sk-desk" inert={locked ? '' : undefined}>
          <Toolbar api={api} open={() => setPanel('tools')} />
          <WorkSurface
            api={api}
            isSalt={card.smiles?.includes('.') && card.smiles.includes('+') && !card.smiles.includes('[Pt')}
          />
        </div>
      )}
      <footer className="sk-footer">
        <Feedback status={status} api={api} />
        <div className="sk-answers">
          {reveal && (
            <button
              className="sk-secondary"
              onClick={() => {
                setReveal(false);
                setStatus(null);
              }}
            >
              <ArrowLeft />
              返回画布
            </button>
          )}
          {exam ? (
            <>
              {!reveal && (
                <button className="sk-secondary" onClick={compare}>
                  <Eye />
                  查看答案
                </button>
              )}
              <button className={done ? 'sk-complete' : 'sk-secondary'} onClick={onDone}>
                <Check />
                {done ? '已完成' : '标记已完成'}
              </button>
            </>
          ) : reveal ? (
            classic ? (
              <>
                <button className="sk-secondary" disabled={busy} onClick={() => onRate('unknown')}>
                  <XCircle />
                  忘记了
                </button>
                <button className="sk-primary" disabled={busy} onClick={() => onRate('known')}>
                  <CheckCircle />
                  记住了
                </button>
              </>
            ) : (
              <RatingButtons record={record} onRate={onRate} />
            )
          ) : (
            <>
              <button className="sk-secondary" disabled={locked} onClick={compare}>
                <Eye />
                {review ? '对照自评' : '跳过，看答案'}
              </button>
              <button className="sk-primary" disabled={locked} onClick={check}>
                <Check weight="bold" />
                {locked ? '回答正确' : '提交验证'}
              </button>
            </>
          )}
        </div>
        {exam && (
          <div className="sk-navigation">
            <button className="sk-secondary" onClick={onPrev}>
              <CaretLeft />
              上一题
            </button>
            <button className="sk-primary" onClick={onNext}>
              {last ? '完成考试' : '下一题'}
              <CaretRight />
            </button>
          </div>
        )}
      </footer>
      {panel && <Palette api={api} panel={panel} onClose={() => setPanel(null)} />}
    </section>
  );
}
