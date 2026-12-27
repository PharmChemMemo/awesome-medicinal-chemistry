import { useRef, useState } from 'react';
import {
  BookOpen, Books, Brain, Cards, CaretDoubleLeft, CaretDoubleRight,
  CaretRight, ChartBar, Download, Exam, Gear, GithubLogo, GraduationCap,
  House, List, MagnifyingGlass, Notebook, Play, X, CalendarCheck, TextAa, PencilLine,
} from '@phosphor-icons/react';
import { ImageMenu } from './ImageSettings';
import { due, learned, reviewKey, startOfDay } from './review';
import butterfly from '../docs/butterfly.svg';
import './workspace.css';

// Pick a representative from the enabled drugs in each chapter of the current major.
const examples = new Set([
  '地西泮', '氟西汀', '左旋多巴', '盐酸吗啡', '阿司匹林', '硝酸毛果芸香碱',
  '氯雷他定', '奥美拉唑', '盐酸二甲双胍', '二甲双胍', '肾上腺素', '卡托普利',
  '硝酸甘油', '雌二醇', '阿莫西林', '环丙沙星', '阿昔洛韦', '氟尿嘧啶',
]);

const modes = [
  ['home', '学习概览', House, 'jade'],
  ['learning-setup', '顺序学习', BookOpen, 'blue'],
  ['review-setup', '深度复习', Brain, 'violet'],
  ['catalog', '药物目录', Books, 'gold'],
  ['card', '经典模式', Cards, 'indigo'],
  ['exam', '模拟考试', Exam, 'coral'],
];
const coursePage = ['course', '课程知识点', Notebook, 'jade'];
const statsPage = ['stats', '学习统计', ChartBar, 'jade'];

export function Workspace({ view, navigate, major, switchMajor, display, setDisplay,
  onSettings, newVersion, dueCount, children }) {
  const [compact, setCompact] = useState(false);
  const drawer = useRef(null);
  const pages = major === 'non-med' ? [...modes, coursePage] : modes;
  const [, title, Icon, tone] = [...pages, statsPage].find(([id]) => id === view);
  const close = () => { if (drawer.current.open) drawer.current.close(); };
  const navItem = ([id, label, ModeIcon, color]) => (
    <button key={id} title={label} aria-label={label} aria-current={view === id ? 'page' : undefined}
      onClick={() => { close(); if (id !== view) navigate(id); }}>
      <ModeIcon className={color} weight="duotone" size={22} aria-hidden="true" /><span>{label}</span>
      {id === 'review-setup' && dueCount > 0 && <small>{dueCount}</small>}
    </button>
  );
  const sidebar = mobile => (
    <div className="rail">
      <div className="brand">
        <span className="brand-mark"><img src={butterfly} alt="" /></span><strong>Awesome Medicinal Chemistry</strong>
        {mobile ? <button aria-label="关闭导航" onClick={close}><X size={20} /></button> :
          <button aria-label={compact ? '展开侧栏' : '收起侧栏'} onClick={() => setCompact(!compact)}>
            {compact ? <CaretDoubleRight /> : <CaretDoubleLeft />}
          </button>}
      </div>
      <nav aria-label="学习模式">{pages.map(navItem)}</nav>
      <div className="rail-tools">
        {navItem(statsPage)}
        <label title="切换专业">
          <GraduationCap size={21} />
          <select aria-label="切换专业" value={major} onChange={e => { close(); switchMajor(e.target.value); }}>
            <option value="med">药化专业</option>
            <option value="non-med">非药化专业</option>
          </select>
        </label>
        <footer>
          <button title="设置" aria-label="设置" onClick={() => { close(); onSettings(); }}>
            <Gear size={21} /><span>设置</span>{newVersion && <i className="dot" />}
          </button>
          <a href="https://github.com/PharmChemMemo/awesome-medicinal-chemistry"
            target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub"><GithubLogo size={21} /></a>
        </footer>
      </div>
    </div>
  );
  return (
    <div className="workspace">
      <aside className={compact ? 'compact' : ''}>{sidebar(false)}</aside>
      <dialog ref={drawer} aria-label="主导航" onClick={e => { if (e.target === drawer.current) close(); }}>
        {sidebar(true)}
      </dialog>
      <div className="work-area">
        <header className="work-header">
          <button className="open-nav" aria-label="打开导航" onClick={() => drawer.current.showModal()}><List size={22} /></button>
          <h1><Icon size={25} className={tone} weight="duotone" aria-hidden="true" />{title}</h1>
          <span className="major"><i className="dot" />{major === 'med' ? '药化专业' : '非药化专业'}</span>
          <div className="work-actions">
            {view !== 'exam' && view !== 'course' && <ImageMenu value={display} onChange={setDisplay} />}
            {view === 'home' && <button className="primary" onClick={() => navigate('learning-setup')}>
              <Play weight="fill" size={16} />开始学习
            </button>}
          </div>
        </header>
        {newVersion && <button className="update-link" onClick={onSettings}>
          <Download />{newVersion === 'web' ? '网页版有更新' : '发现新版本 v' + newVersion} 查看更新
        </button>}
        <div className="work-content" key={view + major}>{children}</div>
      </div>
    </div>
  );
}

function ProgressRing({ total, learnedCount }) {
  const fraction = total ? learnedCount / total : 0;
  return (
    <div className="overall">
      <span className="progress-ring" aria-hidden="true">
        <svg viewBox="0 0 72 72" fill="none" strokeWidth="6">
          <circle cx="36" cy="36" r="32" stroke="#e2efec" />
          {fraction > 0 && <circle cx="36" cy="36" r="32" stroke="#0d9488"
            strokeLinecap="round" pathLength="100" strokeDasharray={`${100 * fraction} 100`}
            transform="rotate(-90 36 36)" />}
        </svg>
        {Math.floor(fraction * 100)}%
      </span>
      <div>认药名进度<strong>{learnedCount}<small>/ {total} 种</small></strong></div>
    </div>
  );
}

// Count distinct drugs for daily activity, but keep the two FSRS queues independent.
export function Overview({ cards, progress, now, navigate, statsOnly }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const today = startOfDay(now);
  const tomorrow = startOfDay(now, 1);
  const groups = new Map();
  for (const card of cards) {
    const { chapter, id } = card;
    if (!groups.has(chapter)) groups.set(chapter, { chapter, total: 0, names: 0, drawings: 0,
      mastered: 0, practiced: 0, last: 0 });
    const row = groups.get(chapter);
    const name = progress[id];
    const draw = card.type === 'master' && progress[reviewKey(card, 'draw')];
    const last = Math.max(name?.lastReviewed || 0, draw?.lastReviewed || 0);
    if (!row.example || examples.has(card.cn)) row.example = card;
    row.total++;
    if (learned(name)) row.mastered++;
    if (due(name, now)) row.names++;
    if (due(draw, now)) row.drawings++;
    if (last >= today && last < tomorrow) row.practiced++;
    row.last = Math.max(row.last, last);
  }
  const rows = [...groups.values()];
  const sum = key => rows.reduce((n, row) => n + row[key], 0);
  const learnedCount = sum('mastered');
  const remaining = cards.length - learnedCount;
  const next = rows.filter(r => r.mastered < r.total).sort((a, b) => b.last - a.last)[0];
  const filters = [['all', '全部章节'], ['learn', '待学习'], ['review', '待复习']];
  const visible = rows.filter(r => r.chapter.includes(query.trim()) &&
    (filter === 'all' || (filter === 'learn' ? r.mastered < r.total : r.names + r.drawings > 0)));

  return (
    <>
      <div className="summary">
        <ProgressRing total={cards.length} learnedCount={learnedCount} />
        {[
          ['今日已练', sum('practiced'), '种', CalendarCheck, 'jade', 'stats'],
          ['待学习', remaining, '种', BookOpen, 'blue', 'learning-setup'],
          ['认药名到期', sum('names'), '张', TextAa, 'violet', 'review-setup', 'name'],
          ['画结构到期', sum('drawings'), '张', PencilLine, 'coral', 'review-setup', 'draw'],
        ].map(([label, value, unit, StatIcon, color, mode, direction]) => (
          <button key={label} onClick={() => navigate(mode, null, direction)} disabled={statsOnly}>
            <span><StatIcon size={20} weight="duotone" className={color} aria-hidden="true" />{label}</span>
            <strong>{value}<small>{unit}</small></strong>
          </button>
        ))}
      </div>
      <div className="chapter-tools">
        {statsOnly ? <h2>各章学习情况</h2> :
          <div className="segments" role="group" aria-label="筛选章节">
            {filters.map(([id, label]) => (
              <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>}
        <label className="chapter-search"><MagnifyingGlass size={19} />
          <input type="search" placeholder="搜索章节" aria-label="搜索章节" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      {visible.map(row => {
        const [number, title] = row.chapter.split(/ (.+)/);
        const reviews = row.names + row.drawings;
        const done = row.mastered === row.total;
        const review = filter === 'review' || (done && reviews > 0);
        const active = !statsOnly && row === next && !review;
        return (
          <button key={row.chapter} className={active ? 'chapter active' : 'chapter'}
            onClick={() => navigate(review ? 'review-setup' : done ? 'catalog' : 'learning-setup', row.chapter)}>
            <img className="chapter-molecule" src={row.example.image} alt="" title={row.example.cn} />
            <span className="chapter-name">{title || number}
              <small>
                <span>{number}</span>
                <span>{row.total} 种药物</span>
                <span>{statsOnly ? '今日已练 ' + row.practiced + ' 种' : row.example.cn}</span>
              </small>
            </span>
            <span className={review && !statsOnly ? 'chapter-status due' : 'chapter-status'}>
              {(active || (review && !statsOnly)) && <i className="dot" />}
              {statsOnly ? '到期 ' + reviews + ' 张' : review ? '待复习 ' + reviews + ' 张' :
                done ? '已学完' : active ? (row.last ? '继续学习' : '开始学习') : row.mastered ? '学习中' : '未学习'}
            </span>
            <span className="chapter-progress">{row.mastered} / {row.total}
              <progress aria-label="已认药名" value={row.mastered} max={row.total} />
            </span>
            <CaretRight size={17} />
          </button>
        );
      })}
      {!visible.length && <p className="text-center py-12 text-neutral-500">
        {!cards.length ? '请在药物目录中启用药物' : query.trim() ? '未找到匹配的章节' :
          filter === 'review' ? '当前没有到期的卡片' : '所有章节都已学完'}
      </p>}
    </>
  );
}
