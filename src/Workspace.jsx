import React from 'react';
import {
  ArrowRight, BookOpen, Books, Brain, CaretRight, Cards, CircleHalf,
  Exam, Flask, FolderSimple, Gear, GithubLogo, SquaresFour,
} from '@phosphor-icons/react';

const learningModes = [
  { id: 'learning-setup', activeViews: ['learning'], label: '顺序学习', icon: BookOpen },
  { id: 'review-setup', activeViews: ['review'], label: '深度复习', icon: Brain },
  { id: 'card', activeViews: [], label: '经典模式', icon: Cards },
  { id: 'exam', activeViews: ['exam-test'], label: '模拟考试', icon: Exam },
];
const tools = [
  { id: 'home', activeViews: [], label: '学习总览', icon: SquaresFour },
  { id: 'catalog', activeViews: [], label: '药物目录', icon: Books },
];
const repository = 'https://github.com/PharmChemMemo/awesome-medicinal-chemistry';

export function Workspace({
  currentView, currentMajor, onNavigate, onSwitchMajor, realisticMode,
  onToggleRealisticMode, onOpenSettings, summary, children,
}) {
  const activePage = [...tools, ...learningModes].find(
    ({ id, activeViews }) => id === currentView || activeViews.includes(currentView),
  );
  const home = currentView === 'home';
  const majorName = currentMajor === 'med' ? '药化专业' : '非药化专业';

  const renderNavItem = ({ id, label, icon: Icon }) => {
    const count = { 'learning-setup': summary.unseen + summary.inProgress, 'review-setup': summary.mastered }[id];
    return (
      <button
        key={id}
        className="workspace-nav-item"
        type="button"
        aria-current={activePage?.id === id ? 'page' : undefined}
        onClick={() => onNavigate(id)}
      >
        <Icon size={18} />
        <span>{label}</span>
        {count !== undefined && <span className="workspace-nav-count">{count}</span>}
      </button>
    );
  };

  return (
    <div className="workspace">
      <a className="workspace-skip" href="#workspace-content">跳至内容</a>
      <header className="workspace-toolbar">
        <button type="button" className="workspace-brand" onClick={() => onNavigate('home')}>
          <span className="workspace-brand-icon"><Flask size={23} weight="duotone" /></span>
          <span className="workspace-brand-text"><strong>药物化学</strong><small>PharmChemMemo</small></span>
        </button>
        <div className="workspace-toolbar-main">
          <div className="workspace-path">
            <span>学习空间</span><CaretRight size={12} /><strong>{activePage?.label}</strong>
          </div>
          <div className="workspace-tools">
            {home ? (
              <>
                <div className="workspace-segment" role="group" aria-label="课程版本">
                  <button type="button" aria-pressed={currentMajor === 'med'} onClick={() => onSwitchMajor('med')}>药化专业</button>
                  <button type="button" aria-pressed={currentMajor === 'non-med'} onClick={() => onSwitchMajor('non-med')}>非药化专业</button>
                </div>
                <button
                  type="button"
                  className="workspace-tool-button"
                  aria-label="拟真模式"
                  aria-pressed={realisticMode}
                  title="学习时使用黑白结构图并随机旋转"
                  onClick={onToggleRealisticMode}
                >
                  <CircleHalf size={18} /><span>拟真模式</span>
                </button>
                <button type="button" className="workspace-tool-button" onClick={onOpenSettings} aria-label="数据管理" title="数据管理">
                  <Gear size={19} />
                </button>
              </>
            ) : (
              <span className="workspace-course"><BookOpen size={16} />{majorName}</span>
            )}
          </div>
        </div>
      </header>

      <div className="workspace-layout">
        <aside className="workspace-sidebar">
          <nav className="workspace-navigation" aria-label="工作区导航">
            <div className="workspace-nav-group">
              <p className="workspace-nav-heading">工作区</p>
              {tools.map(renderNavItem)}
            </div>
            <div className="workspace-nav-group">
              <p className="workspace-nav-heading">学习模式</p>
              {learningModes.map(renderNavItem)}
            </div>
          </nav>
          <a className="workspace-repository" href={repository} target="_blank" rel="noopener noreferrer">
            <GithubLogo size={18} /><span>项目仓库</span><ArrowRight size={14} />
          </a>
        </aside>

        <div id="workspace-content" className="workspace-content" tabIndex={-1}>{children}</div>
      </div>
    </div>
  );
}

export function StudyDashboard({ allCards, summary, onNavigate, onOpenCatalog, currentMajor }) {
  const featured = allCards.find(card => card.en === 'Aspirin') ?? allCards[0];
  const { total, unseen, inProgress, mastered, excluded, chapters } = summary;
  const included = total - excluded;
  const percent = included ? Math.round((mastered / included) * 100) : 0;
  const stages = [
    { label: '待学习', count: unseen, status: 'unseen' },
    { label: '学习中', count: inProgress, status: 'learning' },
    { label: '已掌握', count: mastered, status: 'mastered' },
  ];
  const formula = featured?.inchi?.split('/')[1];

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1>学习总览</h1>
          <p>{currentMajor === 'med' ? '药化专业' : '非药化专业'} <span aria-hidden="true">/</span> {chapters.length} 个章节 · {total} 种药物</p>
        </div>
        <button type="button" className="ui-button ui-button-primary" onClick={() => onNavigate('learning-setup')}>
          开始学习 <ArrowRight size={17} />
        </button>
      </header>

      <div className="dashboard-grid">
        {featured && (
          <section className="molecule-panel" aria-labelledby="molecule-heading">
            <div className="molecule-heading">
              <span><Flask size={17} /> 分子结构预览</span>
              <span className="molecule-formula">{formula}</span>
            </div>
            <div className="molecule-body">
              <div className="molecule-text">
                <p className="molecule-chapter">{featured.chapter}</p>
                <h2 id="molecule-heading">{featured.cn}</h2>
                <p className="molecule-name">{featured.en}</p>
                <button type="button" className="molecule-link" onClick={() => onOpenCatalog('all', featured.id)}>
                  查看药物详情 <ArrowRight size={16} />
                </button>
              </div>
              <div className="molecule-figure">
                <img src={featured.image} alt={`${featured.cn}的分子结构`} />
              </div>
            </div>
          </section>
        )}

        <section className="progress-panel ui-panel" aria-labelledby="progress-heading">
          <div className="progress-panel-heading">
            <h2 id="progress-heading">学习进度</h2>
            <span>{included} 张学习卡</span>
          </div>
          <div className="progress-lead"><strong>{percent}<span>%</span></strong><span>掌握率</span></div>
          <div className="progress-track" aria-hidden="true">
            {stages.filter(stage => stage.count > 0).map(({ status, count }) => (
              <span key={status} className={`progress-fill is-${status}`} style={{ flex: count }} />
            ))}
          </div>
          <dl className="progress-legend">
            {stages.map(({ label, count, status }) => (
              <div key={status}><dt><i className={`progress-dot is-${status}`} />{label}</dt><dd>{count}</dd></div>
            ))}
          </dl>
          {excluded > 0 && <p className="progress-excluded">另有 {excluded} 张已禁用</p>}
        </section>
      </div>

      <section className="chapter-panel ui-panel" aria-labelledby="chapters-heading">
        <div className="chapter-panel-header">
          <h2 id="chapters-heading"><FolderSimple size={20} />章节目录</h2>
          <button type="button" className="ui-text-button" onClick={() => onOpenCatalog()}>
            浏览全部章节 <ArrowRight size={15} />
          </button>
        </div>
        <div className="chapter-list">
          <table>
            <thead><tr><th scope="col">章节名称</th><th scope="col">药物数</th><th scope="col">已掌握</th></tr></thead>
            <tbody>
              {chapters.map(({ chapter, total: count, mastered: done, enabled }) => {
                const space = chapter.indexOf(' ');
                const chapterNumber = space >= 0 ? chapter.slice(0, space) : '';
                const chapterName = space >= 0 ? chapter.slice(space + 1) : chapter;
                return (
                  <tr key={chapter}>
                    <td>
                      <button type="button" className="chapter-link" onClick={() => onOpenCatalog(chapter)}>
                        {chapterNumber && <small>{chapterNumber}</small>}<span>{chapterName}</span><CaretRight size={14} />
                      </button>
                    </td>
                    <td>{count}</td>
                    <td>{done} / {enabled}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <footer className="dashboard-footer">
        <span aria-hidden="true" />学习进度保存在当前浏览器
        <a href={repository} target="_blank" rel="noopener noreferrer"><GithubLogo size={15} />项目仓库</a>
      </footer>
    </main>
  );
}
