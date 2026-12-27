import { useState } from 'react';
import { CaretDown, CaretRight, MagnifyingGlass } from '@phosphor-icons/react';
import { KEY_POINTS_DB } from './keyPointsData';
import course from './nonMedCourse.json';

const { chapters, drugPointsById: drugs, reviewById: reviews } = course;

// Course IDs distinguish the two majors and drugs that appear in multiple chapters.
export function pointsFor(card) {
  return drugs[card.id]?.points ?? KEY_POINTS_DB[card.en] ?? KEY_POINTS_DB[card.cn];
}

function Sources({ sources }) {
  if (!sources.length) return null;
  return <div className="text-xs leading-5 text-neutral-500">
    课件 · {sources.map(s => s.chapter + ' 第' + s.display + '页').join(' · ')}
  </div>;
}

function ChapterTopics({ id }) {
  const note = drugs[id];
  const section = chapters.find(c => c.drugIds.includes(id));
  const related = chapters.flatMap(c => c.topics.filter(t => c === section ||
    [note.cn, note.calendarName].some(name => name && (t.title + t.text).includes(name)))
    .map(topic => ({ ...topic, chapter: c.chapter })));
  return (
    <details className="border-t border-neutral-200 pt-2">
      <summary className="cursor-pointer text-teal-800 font-medium">相关专题 · {related.length}</summary>
      {related.map(t => (
        <div key={t.chapter + t.title} className="pt-3 space-y-1">
          <strong>{t.chapter} · {t.title}（{t.level}）</strong>
          <div>{t.text}</div>
          <Sources sources={t.sources} />
        </div>
      ))}
    </details>
  );
}

export function AnswerNotes({ card }) {
  if (!drugs[card.id]) return null;
  return (
    <details className="w-full text-left">
      <summary className="py-2 text-sm font-medium text-teal-800 cursor-pointer">查看考点</summary>
      <DrugPoints card={card} />
    </details>
  );
}

export function DrugPoints({ card, showTopics = true }) {
  const note = drugs[card.id];
  const points = pointsFor(card) ?? [
    card.type === 'master' ? '【掌握】结构、理化性质、体内代谢及临床用途' : '【熟悉】结构特点及临床用途',
  ];
  return (
    <div className="space-y-3 text-sm leading-6 text-neutral-700 break-words">
      {reviews[card.id] && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          <strong>待核对</strong> · {reviews[card.id]}
        </div>
      )}
      {note && note.calendarName !== note.cn &&
        <div className="text-xs text-neutral-500">教学日历用名 · {note.calendarName}</div>}
      {points.map((point, i) => <div key={i}>{point}</div>)}
      {!!note?.missing.length && <div className="text-xs text-amber-800">待补充 · {note.missing.join('、')}</div>}
      {note && <Sources sources={note.sources} />}
      {note?.references && (
        <div className="flex flex-wrap gap-2 text-xs text-neutral-500">
          参考资料
          {note.references.map(ref => (
            <a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer"
              className="text-teal-800 underline underline-offset-2">{ref.name}</a>
          ))}
        </div>
      )}
      {note && showTopics && <ChapterTopics key={card.id} id={card.id} />}
    </div>
  );
}

function Entry({ level, title, extra, pending, children }) {
  const tone = level === '掌握' ? 'text-teal-800 bg-teal-50' :
    level === '熟悉' ? 'text-blue-800 bg-blue-50' : 'text-neutral-600 bg-neutral-100';
  return (
    <details className="group border-b border-neutral-100">
      <summary className="flex items-center cursor-pointer gap-3 py-3 px-1 hover:bg-neutral-50 rounded-lg">
        <span className={'shrink-0 px-2 py-1 rounded-md text-xs font-medium ' + tone}>{level}</span>
        <span className="flex-1 min-w-0 break-words font-medium">
          {title} {extra && <span className="text-sm text-neutral-500 font-normal">{extra}</span>}
        </span>
        {pending && <span className="text-amber-800 text-xs">待核对</span>}
        <CaretDown className="shrink-0 text-neutral-500 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-1 pb-4 sm:pl-14 space-y-3">{children}</div>
    </details>
  );
}

export function CourseNotes({ navigate }) {
  const [chapter, setChapter] = useState('');
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const groups = chapters.filter(c => !chapter || c.chapter === chapter).map(c => {
    const matches = (...fields) => [c.chapter, c.title, ...fields].some(s => s?.toLowerCase().includes(term));
    const topics = c.topics.filter(t => (!filter || filter === t.level) && matches(t.title, t.text));
    const ids = c.drugIds.filter(id => {
      const d = drugs[id];
      return (!filter || (filter === '待核对' ? reviews[id] : filter === d.level)) &&
        matches(d.cn, d.en, d.calendarName, ...d.points, reviews[id]);
    });
    return { ...c, topics, ids };
  }).filter(c => c.topics.length || c.ids.length);
  const control = 'min-w-0 rounded-lg bg-white border border-neutral-200 px-3 py-2 text-sm';
  return (
    <main className="max-w-4xl mx-auto">
      <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)] gap-2">
        <select className={control} aria-label="知识点章节" value={chapter} onChange={e => setChapter(e.target.value)}>
          <option value="">全部章节</option>
          {chapters.map(c => <option key={c.chapter} value={c.chapter}>{c.chapter} {c.title}</option>)}
        </select>
        <select className={control} aria-label="筛选知识点" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">全部要求</option>
          {['掌握', '熟悉', '了解'].map(label => <option key={label}>{label}</option>)}
          {Object.keys(reviews).length > 0 && <option>待核对</option>}
        </select>
        <label className={control + ' flex items-center gap-2 col-span-2 sm:col-span-1 focus-within:border-teal-700'}>
          <MagnifyingGlass size={18} className="text-neutral-500 shrink-0" aria-hidden="true" />
          <input type="search" aria-label="搜索知识点" placeholder="搜索药名、专题或考点" className="w-full min-w-0 outline-none"
            value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="flex items-center justify-between py-3 text-sm text-neutral-500">
        <span role="status">{groups.reduce((n, g) => n + g.topics.length, 0)} 个专题 · {groups.reduce((n, g) => n + g.ids.length, 0)} 种药物</span>
        {(chapter || filter || query) && <button className="text-teal-700" onClick={() => {
          setChapter(''); setFilter(''); setQuery('');
        }}>重置筛选</button>}
      </div>
      {!groups.length && <p className="py-12 text-center text-neutral-500">没有匹配的知识点</p>}
      {groups.map(c => (
        <section key={c.chapter} className="mb-9">
          <header className="flex items-center gap-3 justify-between mb-2 pt-3">
            <div>
              <div className="text-xs text-neutral-500">{c.chapter} · 教学日历第{c.calendarPages}页</div>
              <h2 className="text-lg font-semibold mt-1">{c.title}</h2>
            </div>
            {!!c.drugIds.length && <button className="flex items-center gap-1 text-sm text-teal-700 shrink-0 py-2"
              onClick={() => navigate('catalog', drugs[c.drugIds[0]].chapter)}>本章药物<CaretRight /></button>}
          </header>
          {c.topics.map(t => (
            <Entry key={t.title} level={t.level} title={t.title}>
              <p className="text-sm leading-6 text-neutral-700">{t.text}</p>
              <Sources sources={t.sources} />
            </Entry>
          ))}
          {c.ids.map(id => (
            <Entry key={id} level={drugs[id].level} title={drugs[id].cn} extra={drugs[id].en} pending={!!reviews[id]}>
              <DrugPoints card={{ id }} showTopics={false} />
            </Entry>
          ))}
        </section>
      ))}
    </main>
  );
}
