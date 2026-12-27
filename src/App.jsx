import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { CaretLeft, CaretRight, WarningCircle, Flask, X, ArrowCounterClockwise, CheckCircle, XCircle, Eye, BookOpen, ListChecks, MagnifyingGlass, Gear, Upload } from '@phosphor-icons/react';
import { KEY_POINTS_DB } from './keyPointsData';
import cardData from './data.json';
import nonMedData from './非药化专业.json';
import './index.css';
import { imageOptions, pickRotation, structureImage } from './imageOptions';
import { ImageSettings } from './ImageSettings';
import { gradeName, generateOptions, examPool, createExam, readExam } from './questions';
import { classicKey, difficulty, due, learned, migrate, Rating, recordAnswer, reviewKey, reviewQueue, selectCards, startOfDay } from './review';
import { RatingButtons } from './ReviewCards';
import { applyImport, beforeImport, mergeProgress, readStored, saveStored, validateImport } from './studyStorage';
import { Workspace, Overview } from './Workspace';
import { UpdatePanel, useUpdates } from './Updates';

const Sketch = React.lazy(() => import('./sketch/DrawingTask'));
const SketchAnswer = React.lazy(() => import('./sketch/Structure').then(m => ({ default: m.Snapshot })));
function DrawingTask(props) {
  return <React.Suspense fallback={<p role="status" className="p-8 text-center text-teal-600">正在加载画板…</p>}>
    <Sketch {...props} />
  </React.Suspense>;
}

// --- Helper: Batch Generation ---
const generateLearningBatch = (allCards, progress, orderMode = 'sequential', batchSize = 15) => {
  const newCards = [];
  const activeCards = [];

  // 1. Classify
  allCards.forEach(card => {
    const p = progress[card.id];
    if (learned(p)) return;

    const stage = p?.learningStage < 3 ? p.learningStage : 0;
    // Inject stage info
    const cardWithStage = { ...card, learningStage: stage, reviewTempStage: p?.reviewTempStage };

    if (stage > 0) {
      activeCards.push(cardWithStage);
    } else {
      newCards.push(cardWithStage);
    }
  });

  // 2. Sort New Cards
  if (orderMode === 'random') {
    newCards.sort(() => Math.random() - 0.5);
  } else {
    // Sequential: Maintain original array order (assumed to be Chapter order)
  }

  // 3. Create Batch (Limit New Cards)
  const batchNew = newCards.slice(0, batchSize);

  // Mix Active Cards (Shuffle them)
  activeCards.sort(() => Math.random() - 0.5);

  // 4. Interleave
  // Strategy: Insert 1 active card after every 2-3 new cards
  const queue = [];
  let newIdx = 0;
  let activeIdx = 0;

  while (newIdx < batchNew.length || activeIdx < activeCards.length) {
    // Add 2-3 new cards
    const chunk = Math.floor(Math.random() * 2) + 2;
    for (let i = 0; i < chunk && newIdx < batchNew.length; i++) {
      queue.push(batchNew[newIdx++]);
    }
    // Add 1-2 active cards (if any)
    const activeChunk = Math.floor(Math.random() * 2) + 1;
    for (let i = 0; i < activeChunk && activeIdx < activeCards.length; i++) {
      queue.push(activeCards[activeIdx++]);
    }
    // Logic breaker: prevent infinite loop if one pool is empty
    if (newIdx >= batchNew.length && activeIdx < activeCards.length) {
      queue.push(...activeCards.slice(activeIdx));
      break;
    }
  }

  return queue;
};

const getEfficacyDescription = (card) => {
  const points = KEY_POINTS_DB[card.en] || KEY_POINTS_DB[card.cn];
  if (points) {
    const clinical = points.find(p => p.includes('【临床】') || p.includes('【作用】'));
    if (clinical) return clinical.replace(/^(【[^】]+】)+/, '').trim();
    const first = points[0];
    if (first && !first.startsWith("【结构】")) return first.replace(/【.*?】/, '').trim();
  }
  return card.chapter;
};

function DataManagementModal({ isOpen, onClose, onImport, onUndo, onExport, enableBreaks, onToggleBreak, updates }) {
  if (!isOpen) return null;
  const installing = updates.phase === 'installing';

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={installing ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-label="设置" className="bg-white rounded-xl shadow-lg max-w-md w-full max-h-[92dvh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-3 border-b border-neutral-100 flex justify-between items-center bg-neutral-50">
          <h2 className="text-xl font-semibold text-neutral-800 flex items-center gap-2">
            <Gear weight="fill" className="text-neutral-500" /> 设置
          </h2>
          <button disabled={installing} aria-label="关闭设置" onClick={onClose} className="p-2 hover:bg-neutral-200 rounded-full transition text-neutral-500">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <UpdatePanel updates={updates} />
          <fieldset disabled={installing} className="min-w-0 space-y-4 disabled:opacity-60">
          {/* Break Toggle */}
          <div className="border-t border-neutral-200 pt-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div>
                <h3 className="font-semibold text-neutral-800 mb-1">学习间歇</h3>
                <p className="text-sm text-neutral-500">每学习一组卡片后休息一下</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" aria-label="学习间歇" checked={enableBreaks} onChange={onToggleBreak} className="sr-only peer" />
              <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-teal-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
            </label>
          </div>

          {/* Export */}
          <div className="border-t border-neutral-200 pt-4">
            <div className="flex items-start gap-4">
              <div className="flex-1">
                <h3 className="font-semibold text-neutral-800 mb-1">导出备份</h3>
                <p className="text-sm text-neutral-500 mb-4">选择导出内容，以便备份或迁移。</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button onClick={() => onExport('all')} className="sm:col-span-2 px-2 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800">完整备份</button>
                  <button
                    onClick={() => onExport('progress')}
                    className="flex-1 px-2 py-2 bg-teal-600 text-white text-sm font-semibold rounded-lg hover:bg-teal-700 transition flex items-center justify-center gap-2"
                  >
                    <ListChecks weight="fill" /> 仅学习进度
                  </button>
                  <button
                    onClick={() => onExport('settings')}
                    className="flex-1 px-2 py-2 bg-white border-2 border-teal-100 text-teal-600 text-sm font-semibold rounded-lg hover:bg-teal-50 transition flex items-center justify-center gap-2"
                  >
                    <Gear weight="fill" /> 仅设置
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Import */}
          <div className="border-t border-neutral-200 pt-4">
            <div className="flex items-start gap-4">
              <div className="flex-1">
                <h3 className="font-semibold text-neutral-800 mb-1">导入数据恢复</h3>
                <p className="text-sm text-neutral-500 mb-4">认药名和画结构分别合并，保留各自较新的记录。导入的设置将替换对应选项。</p>
                <label className="px-4 py-2 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 transition flex items-center gap-2 w-fit cursor-pointer">
                  <Upload weight="fill" /> 选择文件导入
                  <input
                    type="file"
                    accept=".json"
                    onChange={onImport}
                    className="hidden"
                  />
                </label>
                <button onClick={onUndo} className="text-sm mt-3 text-neutral-600 underline">恢复上次导入前的数据</button>
              </div>
            </div>
          </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}

function ChapterPicker({ chapters, selected, setSelected }) {
  return (
    <section>
      <div className="flex items-center gap-3 mb-3 text-sm">
        <h2 className="mr-auto font-semibold">选择章节 · {selected.length}/{chapters.length}</h2>
        <button className="text-teal-700 p-2" onClick={() => setSelected(chapters)}>全选</button>
        <button className="text-neutral-600 p-2" onClick={() => setSelected([])}>清空</button>
      </div>
      <div className="chapter-picker">
        {chapters.map(ch => (
          <label key={ch}>
            <input type="checkbox" checked={selected.includes(ch)} onChange={e =>
              setSelected(e.target.checked ? [...selected, ch] : selected.filter(c => c !== ch))} />
            {ch}
          </label>
        ))}
      </div>
    </section>
  );
}
// --- Component: Quiz View ---
function QuizView({ card, mode, onAnswer, options, onNext, progress, getImagePath }) {
  const [selected, setSelected] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [hoveredOption, setHoveredOption] = useState(null);

  // Keyboard shortcut for Next
  useEffect(() => {
    const handleKey = (e) => {
      if (!e.repeat && answered && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [answered, onNext]);

  useEffect(() => {
    setSelected(null);
    setAnswered(false);
    setHoveredOption(null);
  }, [card, mode]);

  const handleSelect = (option) => {
    if (selected || answered) return;
    setSelected(option);
    setAnswered(true);

    const isCorrect = option.id === card.id;
    onAnswer(isCorrect);
  };

  // Determine displayed content (Hovered -> Correct Card)
  const displayCard = hoveredOption || card;

  return (
    <div className="flex flex-col items-center max-w-5xl w-full mx-auto p-4 flex-grow justify-start">
      {/* Progress Bar */}
      <div className="w-full max-w-xl mb-4 flex gap-1">
        {[0, 1, 2, 3].map(lvl => (
          <div key={lvl} className={`h-1.5 flex-1 rounded-full ${progress >= lvl ? 'bg-teal-500' : 'bg-neutral-200'}`} />
        ))}
      </div>

      <div className="flex w-full gap-6 flex-col md:flex-row items-stretch">
        {/* Left: Feedback Panel - shows question before answering, details after */}
        <div className={`w-full md:w-1/2 bg-white rounded-xl overflow-auto border border-neutral-100 p-6 flex flex-col items-center ${answered ? 'h-[504px]' : 'min-h-[400px] justify-center'}`}>
          {/* Before answering: show the QUESTION, hide the ANSWER */}
          {!answered ? (
            <>
              {mode === 'identify-name' ? (
                // 看结构选药名：显示结构，隐藏药名
                <>
                  <div className="w-full h-56 flex items-center justify-center p-4 bg-white mb-4">
                    <img src={getImagePath(card.image)} alt="Structure" className="max-w-full max-h-full object-contain" />
                  </div>
                  <h3 className="text-center text-neutral-500 font-medium">请根据上方结构选择正确的药物名称</h3>
                </>
              ) : (
                // 看药名选结构：显示药名，隐藏结构
                <>
                  <h2 className="text-3xl font-semibold text-neutral-800 mb-2">{card.cn}</h2>
                  <p className="text-neutral-400 text-lg mb-6">{card.en}</p>
                  <h3 className="text-center text-neutral-500 font-medium">请根据药物名称选择正确的结构</h3>
                </>
              )}
            </>
          ) : (
            // After answering: show full details for hovered/correct card
            <>
              <div className="w-full h-56 shrink-0 flex items-center justify-center p-4 bg-white mb-4 relative">
                <img src={getImagePath(displayCard.image)} alt="Structure" className="max-w-full max-h-full object-contain" />
                {hoveredOption && hoveredOption.id !== card.id && (
                  <div className="absolute top-2 right-2 bg-rose-500 text-white text-xs px-2 py-1 rounded">干扰项</div>
                )}
              </div>
              <h2 className="text-xl font-semibold text-neutral-800 mb-1">{displayCard.cn}</h2>
              <p className="text-neutral-400 text-sm mb-4">{displayCard.en}</p>
              <div className="text-left w-full border-t pt-4 text-sm text-neutral-600 overflow-y-auto max-h-32">
                {getEfficacyDescription(displayCard)}
                <div className="mt-2 text-xs text-neutral-400 hidden md:block">将鼠标悬停在选项上查看其他药物详情</div>
              </div>
            </>
          )}
        </div>

        {/* Right: Options Area */}
        <div className="w-full md:w-1/2 flex flex-col gap-3">
          <div className={`grid gap-3 ${mode === 'identify-structure' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {options.map((opt, idx) => {
              const isSelected = selected?.id === opt.id;
              const isCorrect = opt.id === card.id;

              // Style Logic
              let styleClass = "bg-white border-neutral-200 hover:border-teal-300 hover:bg-teal-50";
              if (answered) {
                if (isCorrect) styleClass = "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500";
                else if (isSelected) styleClass = "bg-rose-50 border-rose-500 ring-1 ring-rose-500";
                else styleClass = "opacity-60 bg-neutral-50 border-neutral-200";
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleSelect(opt)}
                  onMouseEnter={() => answered && window.matchMedia('(hover: hover)').matches && setHoveredOption(opt)}
                  onMouseLeave={() => answered && setHoveredOption(null)}
                  className={`relative p-4 rounded-xl text-left transition-all border-2 flex flex-col items-center justify-center gap-2 cursor-pointer ${styleClass}`}
                >
                  {mode === 'identify-name' ? (
                    <span className={`text-lg font-semibold ${answered && isCorrect ? 'text-emerald-700' : 'text-neutral-700'}`}>{opt.cn}</span>
                  ) : (
                    <>
                      <div className="w-full h-32 flex items-center justify-center">
                        <img src={getImagePath(opt.image)} className="max-w-full max-h-full object-contain" alt="" />
                      </div>
                      {answered && (
                        <div className="text-xs font-semibold text-neutral-500 mt-1">{opt.cn}</div>
                      )}
                    </>
                  )}

                  {answered && isCorrect && (
                    <div className="absolute top-2 right-2 text-emerald-500"><CheckCircle weight="fill" size={24} /></div>
                  )}
                  {answered && isSelected && !isCorrect && (
                    <div className="absolute top-2 right-2 text-rose-500"><XCircle weight="fill" size={24} /></div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Manual Next Button */}
      {answered && (
        <button
          onClick={onNext}
          className="w-full max-w-md py-4 rounded-xl primary text-white font-semibold text-lg transition-all animate-in fade-in slide-in-from-bottom-4"
        >
          下一页 (Space) <CaretRight className="inline ml-1" weight="bold" />
        </button>
      )}
    </div>
  );
}

// --- Component: Learning Flow ---
// --- Component: Learning Flow ---
function LearningFlow({ cards: initialCards, optionPool, progress, onExit, updateProgress, initialReviewMode = false, display, enableBreaks = true, onFetchMore }) {
  const [cards, setCards] = useState(initialCards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentCard = cards[currentIndex];
  const tempStage = currentCard.reviewTempStage ?? currentCard.learningStage ?? 0;
  // Generate a single question before it is visible. An effect would reshuffle
  // the first paint under a user's tap, especially when resuming a lapse.
  const quizOptions = useMemo(() => (tempStage === 'check' || tempStage === 1)
    ? [] : generateOptions(currentCard, optionPool), [currentCard, optionPool, tempStage]);
  const imageRotation = useMemo(() => pickRotation(display.randomRotation), [currentIndex, display.randomRotation]);
  const getImagePath = image => structureImage(image, imageRotation, display.monochrome);
  const [showInterimDetails, setShowInterimDetails] = useState(false);
  const [lastQuizResult, setLastQuizResult] = useState(null);
  const [rating, setRating] = useState(Rating.Good);

  const handleNext = () => {
    if (currentIndex < cards.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      if (!enableBreaks && onFetchMore) {
        // Continuous Mode: Fetch more
        const more = onFetchMore(cards);
        if (more && more.length > 0) {
          // Add new cards to the queue
          setCards(prev => [...prev, ...more]);
          setCurrentIndex(prev => prev + 1);
          // Note: This relies on React state update batching or next render to pick up new card
          // Actually we need to be careful. currentIndex update happens in next tick implies render?
          // Yes.
        } else {
          alert(initialReviewMode ? "暂无更多复习内容。" : "太棒了！所有卡片都已掌握！");
          onExit();
        }
      } else {
        // Standard Mode: Break
        alert("🎉 本组学习完成！休息一下吧！");
        onExit();
      }
    }
  };

  const onQuizAnswer = (isCorrect) => {
    setLastQuizResult(isCorrect);
    // Don't show interim details immediately. 
    // Wait for user to trigger handleNext via onNext prop in QuizView
  };

  const handleManualNext = () => {
    // Show the detail page first, let user study before proceeding
    setShowInterimDetails(true);
  };

  const handleDetailAction = (action) => {
    setShowInterimDetails(false);

    const forgot = action === 'forgot' || !lastQuizResult;
    if (tempStage === 'check' && !forgot) {
      updateProgress(currentCard.id, { status: 'mastered', learningStage: 3, reviewTempStage: null, grade: rating });
      handleNext();
      return;
    }
    const nextStage = forgot ? 0 : tempStage + 1;
    if (nextStage >= 3) {
      // Retrying after a lapse is practice, even if the short FSRS interval elapsed mid-quiz.
      updateProgress(currentCard.id, { status: 'mastered', learningStage: 3, reviewTempStage: null,
        grade: initialReviewMode ? undefined : Rating.Good });
      handleNext();
      return;
    }
    const nextReviewTemp = initialReviewMode ? nextStage : null;
    const stage = { learningStage: nextStage, reviewTempStage: nextReviewTemp };
    if (initialReviewMode) stage.status = 'mastered';
    updateProgress(currentCard.id, tempStage === 'check' && forgot ? { ...stage, grade: Rating.Again } : stage);
    const queue = [...cards];
    queue.splice(currentIndex + 4 + Math.floor(Math.random() * 5), 0, { ...currentCard, ...stage });
    setCards(queue);
    setCurrentIndex(currentIndex + 1);
  };

  if (currentCard.direction === 'draw') {
    const key = reviewKey(currentCard, 'draw');
    return <DrawingTask key={key} mode="review" card={currentCard} record={progress[key]}
      image={getImagePath(currentCard.image)}
      onRate={grade => {
        updateProgress(key, { status: grade === Rating.Again ? 'unknown' : 'mastered', grade });
        handleNext();
      }} />;
  }

  if (showInterimDetails) {
    const finalAnswer = tempStage === 'check' || tempStage === 2;
    const preview = lastQuizResult && finalAnswer
      ? recordAnswer(progress[currentCard.id], { grade: tempStage === 'check' ? rating : initialReviewMode ? undefined : Rating.Good }, Date.now())
      : null;
    return (
      <div className="w-full h-full p-4 md:p-6 max-w-6xl mx-auto flex flex-col md:flex-row gap-6">
        <div className="flex-1 bg-white rounded-xl border border-neutral-100 overflow-hidden flex flex-col">
          <div className="p-6 border-b border-neutral-50 flex justify-between items-center bg-neutral-50/50">
            <h2 className="text-2xl font-semibold text-neutral-800">{currentCard.cn} <span className="text-sm font-normal text-neutral-400 ml-2">{currentCard.en}</span></h2>
            <div className="text-sm text-neutral-400">{currentCard.chapter.split(" ")[0]}</div>
          </div>
          <div className="flex-grow flex flex-col md:flex-row p-6 gap-6 overflow-y-auto">
            <div className="w-full md:w-1/3 aspect-square bg-white rounded-xl border border-neutral-100 p-4 flex items-center justify-center">
              <img src={getImagePath(currentCard.image)} className="w-full h-full object-contain" />
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <h4 className="font-semibold text-teal-600 mb-2 flex items-center gap-2"><BookOpen /> 考点精要</h4>
                <ul className="space-y-2">
                  {(KEY_POINTS_DB[currentCard.en] || KEY_POINTS_DB[currentCard.cn] || ["暂无详细考点"]).map((p, i) => (
                    <li key={i} className="text-neutral-600 text-sm leading-relaxed p-2 bg-white">{p}</li>
                  ))}
                </ul>
              </div>
              <div className={`p-4 rounded-xl flex items-center gap-3 ${lastQuizResult ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {lastQuizResult ? <CheckCircle size={24} weight="fill" /> : <WarningCircle size={24} weight="fill" />}
                <div>
                  <p className="font-semibold">{tempStage === 'check' ? '核对药名后确认复习' : lastQuizResult ? '回答正确' : '回答错误'}</p>
                  {preview ? <ReviewInfo record={preview} /> : (
                    <p className="text-xs opacity-80">{lastQuizResult ? '下一阶段将再次练习这张卡片' : '这张卡片将重新加入练习'}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="p-4 bg-neutral-50 border-t border-neutral-100 grid grid-cols-2 gap-4">
            <button
              onClick={() => handleDetailAction('forgot')}
              className="py-3 rounded-xl bg-white border border-rose-200 text-rose-500 font-semibold hover:bg-rose-50 transition"
            >
              <ArrowCounterClockwise className="inline mr-2" /> 记错了 / 重来
            </button>
            <button
              onClick={() => handleDetailAction('next')}
              className="py-3 rounded-xl primary text-white font-semibold transition"
            >
              下一个 <CaretRight className="inline ml-2" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (tempStage === 'check') {
    return (
      <div className="flex flex-col items-center justify-center p-6 h-full">
        <div className="bg-white p-8 rounded-xl max-w-2xl w-full text-center border border-teal-50 flex flex-col items-center">
          <div className="w-full h-80 mb-6 bg-white flex items-center justify-center p-4">
            <img src={getImagePath(currentCard.image)} alt="Structure" className="max-w-full max-h-full object-contain" />
          </div>
          <h2 className="text-2xl font-semibold text-neutral-800 mb-6">看结构，回忆药名</h2>
          <p className="mb-4 text-sm text-neutral-500">答对但费力选「困难」，答错选「忘记了」。</p>
          <RatingButtons record={progress[currentCard.id]} onRate={grade => {
            if (grade === Rating.Again) {
              setLastQuizResult(false);
              setCards(prev => prev.map((card, i) => i === currentIndex ? { ...card, reviewTempStage: 0 } : card));
              updateProgress(currentCard.id, { status: 'mastered', reviewTempStage: 0, grade });
            } else {
              setRating(grade);
              setLastQuizResult(true);
              setShowInterimDetails(true);
            }
          }} />
        </div>
      </div>
    );
  }

  if (tempStage === 0) {
    return (
      <QuizView
        card={currentCard}
        mode="identify-name"
        options={quizOptions}
        onAnswer={onQuizAnswer}
        onNext={handleManualNext}
        progress={0}
        getImagePath={getImagePath}
      />
    );
  }

  if (tempStage === 1) {
    return (
      <div className="flex flex-col items-center justify-center p-6 h-full">
        <div className="bg-white p-8 rounded-xl max-w-2xl w-full text-center border border-teal-50 flex flex-col items-center">
          <div className="w-full h-80 mb-6 bg-white flex items-center justify-center p-4">
            <img src={getImagePath(currentCard.image)} alt="Structure" className="max-w-full max-h-full object-contain" />
          </div>
          <h2 className="text-2xl font-semibold text-neutral-800 mb-6">这个药物结构熟悉吗？</h2>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => { onQuizAnswer(false); handleManualNext(); }}
              className="py-3 rounded-xl bg-neutral-100 text-neutral-600 font-semibold hover:bg-neutral-200"
            >
              不熟悉
            </button>
            <button
              onClick={() => { onQuizAnswer(true); handleManualNext(); }}
              className="py-3 rounded-xl bg-teal-100 text-teal-600 font-semibold hover:bg-teal-200"
            >
              熟悉
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (tempStage === 2) {
    return (
      <QuizView
        card={currentCard}
        mode="identify-structure"
        options={quizOptions}
        onAnswer={onQuizAnswer}
        onNext={handleManualNext}
        progress={2}
        getImagePath={getImagePath}
      />
    );
  }

  // 兜底处理：如果 tempStage 是其他值（如 3 或未定义），默认显示 stage 0
  // 这不应该发生，但作为保险措施
  console.warn('LearningFlow: Unexpected tempStage value:', tempStage, 'Defaulting to stage 0');
  return (
    <QuizView
      card={currentCard}
      mode="identify-name"
      options={quizOptions.length > 0 ? quizOptions : generateOptions(currentCard, optionPool, 3)}
      onAnswer={onQuizAnswer}
      onNext={handleManualNext}
      progress={0}
      getImagePath={getImagePath}
    />
  );
}

// --- Component: Mode Setup (通用配置界面) ---
function ModeSetupView({
  mode, // 'learning' or 'review'
  chapters,
  allCards,
  disabledDrugs,
  onStart,
  initialChapter, initialDirection,
  progress, now
}) {
  const [selectedChapters, setSelectedChapters] = useState(initialChapter ? [initialChapter] : mode === 'review' ? chapters : []);
  const [isRandom, setIsRandom] = useState(false);
  const [onlyMaster, setOnlyMaster] = useState(false);

  const [includeFuture, setIncludeFuture] = useState(false);
  const [includeNew, setIncludeNew] = useState(false);
  const scope = allCards.filter(c => selectedChapters.includes(c.chapter) && (!onlyMaster || c.type === 'master'));
  const dueCount = direction => selectCards(scope, progress, disabledDrugs, 'review', now, { direction }).length;
  const nameDue = mode === 'review' ? dueCount('name') : 0;
  const drawDue = mode === 'review' ? dueCount('draw') : 0;
  const [direction, setDirection] = useState(initialDirection || (drawDue && !nameDue ? 'draw' : 'name'));
  const options = { direction, includeFuture, includeNew };
  const available = selectCards(scope, progress, disabledDrugs, mode, now, options);
  const availableCount = available.length;
  const handleStart = () => {
    if (selectedChapters.length === 0) return;
    onStart(selectedChapters, isRandom ? 'random' : 'sequential', onlyMaster, options);
  };

  return (
    <div className="setup space-y-5">
      <div className="setup-start">
        <span>本轮卡片 <strong>{availableCount}</strong> 张</span>
        <button className="primary" onClick={handleStart} disabled={!availableCount}>
          {mode === 'learning' ? '开始学习' : '开始复习'}
        </button>
      </div>
      {mode === 'review' && (
        <div className="space-y-3">
          <div className="segments" role="group" aria-label="复习方向">
            {[['name', '认药名', nameDue], ['draw', '画结构', drawDue]].map(([key, label, count]) => (
              <button key={key} aria-pressed={direction === key} onClick={() => setDirection(key)}>
                {label}<span className="block text-xs font-normal mt-1">到期 {count} 张</span>
              </button>
            ))}
          </div>
          {direction === 'draw' && (
            <label className="flex items-center gap-2 text-sm text-teal-800">
              <input type="checkbox" checked={includeNew} onChange={e => setIncludeNew(e.target.checked)} />
              加入未练过的结构题（仅掌握药）
            </label>
          )}
        </div>
      )}
      <ChapterPicker chapters={chapters} selected={selectedChapters} setSelected={setSelectedChapters} />

      {mode === 'review' && (
        <label className="flex items-center gap-2 text-sm text-teal-800">
          <input type="checkbox" checked={includeFuture} onChange={e => setIncludeFuture(e.target.checked)} />
          练习未到期卡片（答对不延长间隔）
        </label>
      )}
      <div className="flex items-center flex-wrap gap-4 text-sm">
        {mode === 'learning' && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={isRandom} onChange={e => setIsRandom(e.target.checked)} />
            乱序模式
          </label>
        )}
        {direction !== 'draw' && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={onlyMaster} onChange={e => setOnlyMaster(e.target.checked)} />
            只看掌握药
          </label>
        )}
      </div>
      {mode === 'review' && availableCount > 0 && (
        <details className="queue">
          <summary>查看本轮药物（{availableCount}）</summary>
          {available.map(card => {
            const record = progress[reviewKey(card, direction)];
            return (
              <div key={card.id}>
                <span>{card.cn}</span>
                <span>{!record ? '未练习' : due(record, now) ? '已到期' : '未到期'}</span>
                <time>{record?.nextReviewAt ? new Date(record.nextReviewAt).toLocaleString('zh-CN') : '—'}</time>
              </div>
            );
          })}
        </details>
      )}
    </div>
  );
}


// --- Component: Exam Mode Setup (模拟考试配置) ---
function ExamModeView({ chapters, allCards, disabledDrugs, onStartExam, storageKey }) {
  const [selectedChapters, setSelectedChapters] = useState([]);
  const [nameQuestionCount, setNameQuestionCount] = useState(10);
  const [structureQuestionCount, setStructureQuestionCount] = useState(5);
  const [examDisplay, setExamDisplay] = useState(() => imageOptions(true));
  const [onlyMaster, setOnlyMaster] = useState(false);

  const [draft] = useState(() => {
    try { return readExam(localStorage.getItem(storageKey), allCards, disabledDrugs); }
    catch { return null; }
  });
  const pool = examPool(allCards, disabledDrugs, selectedChapters, onlyMaster);
  const availableStats = { allCount: pool.length, masterCount: pool.filter(c => c.type === 'master').length };


  const canStart = selectedChapters.length > 0 &&
    availableStats.allCount >= nameQuestionCount + structureQuestionCount &&
    availableStats.masterCount >= structureQuestionCount;

  const handleStart = () => {
    if (!canStart) return;
    if (draft && !window.confirm('新考试将替换上次未完成的试卷，继续吗？')) return;
    onStartExam(createExam(pool, { nameQuestionCount, structureQuestionCount, imageOptions: examDisplay }));
  };

  return (
    <div className="setup space-y-5">
      <div className="setup-start">
        <span>写药名与写结构分开作答</span>
        <button className="primary" onClick={handleStart} disabled={!canStart}>
          开始考试 ({nameQuestionCount + structureQuestionCount} 题)
        </button>
      </div>
      <ChapterPicker chapters={chapters} selected={selectedChapters} setSelected={setSelectedChapters} />

      {draft && (
        <button className="w-full rounded-xl bg-teal-50 text-teal-800 font-semibold p-3" onClick={() => onStartExam(draft)}>
          继续上次考试 · 第 {(draft.part === 'structure' ? draft.name.length : 0) + draft.index + 1} 题
        </button>
      )}
      {/* 题目设置 */}
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        <div className="bg-white p-2 sm:p-4">
          <label className="block text-sm font-semibold text-neutral-700 mb-2">
            写药名题
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="20"
              value={nameQuestionCount}
              onChange={(e) => setNameQuestionCount(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))}
              className="w-16 px-3 py-2 border border-neutral-200 rounded-lg text-center font-semibold"
            />
            <span className="text-sm text-neutral-500">道</span>
          </div>
          <p className="text-xs text-neutral-600 mt-2">从掌握+熟悉药抽取</p>
          <p className="text-xs text-teal-700 mt-1">可用: {availableStats.allCount} 个</p>
        </div>

        <div className="bg-white p-2 sm:p-4">
          <label className="block text-sm font-semibold text-neutral-700 mb-2">
            写结构题
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="10"
              value={structureQuestionCount}
              onChange={(e) => setStructureQuestionCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
              className="w-16 px-3 py-2 border border-neutral-200 rounded-lg text-center font-semibold"
            />
            <span className="text-sm text-neutral-500">道</span>
          </div>
          <p className="text-xs text-neutral-600 mt-2">仅从掌握药抽取</p>
          <p className="text-xs text-teal-700 mt-1">可用: {availableStats.masterCount} 个</p>
        </div>
      </div>

      {selectedChapters.length > 0 && !canStart && (
        <p role="status" className="text-sm text-rose-700">两部分不重复出题。请减少题量或增加章节，确保有足够的掌握药。</p>
      )}
      {/* Master Only Toggle */}
      <label className="flex items-center gap-3 p-4 cursor-pointer border-t border-neutral-200">
        <input
          type="checkbox"
          checked={onlyMaster}
          onChange={(e) => setOnlyMaster(e.target.checked)}
          className="w-5 h-5 rounded border-teal-300 text-teal-600 focus:ring-teal-500"
        />
        <div>
          <span className="font-semibold text-teal-800">只考掌握药</span>
          <p className="text-xs text-teal-600">写药名题也将只从掌握药中抽取</p>
        </div>
      </label>

      <section aria-label="考试拟真模式" className="pt-4 border-t">
        <h3 className="font-semibold">拟真模式</h3>
        <ImageSettings value={examDisplay} onChange={setExamDisplay} />
      </section>
    </div>
  );
}

// --- Component: Exam Test View (模拟考试执行) ---
function ExamTestView({ allCards, config, storageKey, onExit }) {
  // The draft owns the question IDs and rotations. Re-renders never redraw the paper.
  const { monochrome } = config.imageOptions;
  const cards = new Map(allCards.map(c => [c.id, c]));
  const nameQuestions = config.name.map(({ id, rotation }) => ({ ...cards.get(id), rotation }));
  const structureQuestions = config.structure.map(id => cards.get(id));
  const nameQuestionCount = nameQuestions.length;
  const structureQuestionCount = structureQuestions.length;
  const [currentPart, setCurrentPart] = useState(config.part);
  const [currentIndex, setCurrentIndex] = useState(config.index);
  const [userAnswers, setUserAnswers] = useState(config.answers);
  const [showAnswer, setShowAnswer] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    try {
      if (currentPart === 'result') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify({
        ...config, part: currentPart, index: currentIndex, answers: userAnswers,
      }));
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }, [config, currentPart, currentIndex, userAnswers, storageKey]);

  const currentQuestions = currentPart === 'name' ? nameQuestions : structureQuestions;
  const currentQuestion = currentQuestions[currentIndex];
  const totalQuestions = nameQuestionCount + structureQuestionCount;
  const overallIndex = currentPart === 'name' ? currentIndex : nameQuestionCount + currentIndex;

  const handleNameAnswer = (value) => {
    setUserAnswers(prev => ({
      ...prev,
      name: prev.name.map((a, i) => i === currentIndex ? value : a)
    }));
  };

  const handleNext = () => {
    setShowAnswer(false);
    if (currentPart === 'name') {
      if (currentIndex < nameQuestions.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else {
        // 进入写结构题
        setCurrentPart('structure');
        setCurrentIndex(0);
      }
    } else if (currentPart === 'structure') {
      if (currentIndex < structureQuestions.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else {
        const left = userAnswers.name.filter(a => !a.trim()).length + userAnswers.structure.filter(a => !a).length;
        if (!left || window.confirm(`还有 ${left} 道题未作答或未标记完成，确定交卷吗？`)) setCurrentPart('result');
      }
    }
  };

  const handlePrev = () => {
    setShowAnswer(false);
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    } else if (currentPart === 'structure') {
      setCurrentPart('name');
      setCurrentIndex(nameQuestions.length - 1);
    }
  };

  const toggleStructureDone = () => {
    setUserAnswers(prev => ({
      ...prev,
      structure: prev.structure.map((a, i) => i === currentIndex ? !a : a)
    }));
  };

  // Sketches live beside the paper-completion flags, so old exam drafts still work.
  const saveDrawing = graph => setUserAnswers(prev => ({
    ...prev,
    sketches: { ...prev.sketches, [currentQuestion.id]: graph },
    structure: prev.structure.map((value,i) => i === currentIndex ? !!graph.atoms.length : value),
  }));

  // 结果页
  if (currentPart === 'result') {
    return (
      <div className="min-h-screen bg-white sm:p-6">
        <div className="max-w-4xl mx-auto">
          <div>
            <div className="p-6 text-center border-b">
              <CheckCircle size={40} className="mx-auto mb-2 text-teal-700" />
              <h2 className="text-2xl font-semibold">考试完成</h2>
              <p className="text-neutral-600">药名答对 {nameQuestions.filter((q, i) => gradeName(userAnswers.name[i], q.cn)).length} / {nameQuestionCount} · 结构题请对照自评</p>
            </div>

            <div className="p-6 space-y-8">
              {/* Part 1: 写药名题 */}
              <div>
                <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center gap-2">
                  <span className="w-8 h-8 bg-teal-50 text-teal-700 rounded-lg flex items-center justify-center text-sm font-semibold">1</span>
                  写出下列药物的名称（通用名，中文）
                </h3>
                <div className="space-y-3">
                  {nameQuestions.map((q, idx) => (
                    <div key={q.id} className="flex items-center gap-4 p-3 border-b border-neutral-200">
                      <span className="text-sm text-neutral-400 w-6">{idx + 1}.</span>
                      <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center border border-neutral-200 flex-shrink-0">
                        <img
                          src={structureImage(q.image, q.rotation, monochrome)}
                          alt=""
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs text-neutral-400 mb-1">你的答案 · {gradeName(userAnswers.name[idx], q.cn) ? '正确' : userAnswers.name[idx].trim() ? '不匹配' : '未作答'}</div>
                        <div className={`font-medium ${!userAnswers.name[idx] ? 'text-neutral-300 italic' : 'text-neutral-700'}`}>
                          {userAnswers.name[idx] || '(未作答)'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-emerald-500 mb-1">正确答案:</div>
                        <div className="font-semibold text-emerald-700">{q.cn}</div>
                        <div className="text-xs text-neutral-400">{q.en}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Part 2: 写结构题 */}
              <div>
                <h3 className="text-lg font-semibold text-neutral-800 mb-4 flex items-center gap-2">
                  <span className="w-8 h-8 bg-teal-100 text-teal-600 rounded-lg flex items-center justify-center text-sm font-semibold">2</span>
                  写出下列药物的化学结构式
                </h3>
                <div className="space-y-3">
                  {structureQuestions.map((q, idx) => (
                    <div key={q.id} className="flex items-start gap-4 p-4 border-b border-neutral-200">
                      <span className="text-sm text-neutral-400 w-6 pt-1">{idx + 1}.</span>
                      <div className="flex-1">
                        <div className="font-semibold text-neutral-800">{q.cn}</div>
                        <div className="text-sm text-neutral-400 mb-3">{q.en}</div>
                        {userAnswers.sketches?.[q.id]?.atoms?.length > 0 && <React.Suspense fallback={null}>
                          <p className="text-xs text-neutral-500">你的结构</p>
                          <div className="h-36 w-full bg-white rounded-lg mb-3"><SketchAnswer graph={userAnswers.sketches[q.id]}/></div>
                        </React.Suspense>}
                        <div className="text-xs text-neutral-400 mb-2">参考结构</div>
                        <div className="bg-white rounded-lg p-3 border border-neutral-200 inline-block">
                          <img src={q.image} alt="" className="max-h-32 object-contain" />
                        </div>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-semibold ${userAnswers.structure[idx] ? 'bg-emerald-100 text-emerald-700' : 'bg-neutral-200 text-neutral-500'}`}>
                        {userAnswers.structure[idx] ? '已作答' : '跳过'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={onExit}
              className="primary w-full"
              >
                返回主菜单
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 答题页
  return (
    <div className={currentPart === 'structure' ? 'sk-page sk-exam-page' : 'min-h-screen bg-neutral-50 flex flex-col'}>
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md p-4 sticky top-0 z-50">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button aria-label="退出考试" onClick={() => {
            if (!saveFailed || window.confirm('草稿未保存，确定退出？')) onExit();
          }} className="text-neutral-500 hover:text-neutral-700 transition">
            <CaretLeft size={24} weight="bold" />
          </button>
          <div className="text-center">
            <div className="text-sm text-neutral-500">
              {currentPart === 'name' ? '第一部分：写药名' : '第二部分：写结构'}
            </div>
            <div className="font-semibold text-neutral-800">
              {overallIndex + 1} / {totalQuestions}
              {saveFailed && <span role="alert" className="text-red-600"> 草稿保存失败</span>}
            </div>
          </div>
          <div className="w-6"></div>
        </div>
        {/* Progress bar */}
        <div className="max-w-4xl mx-auto mt-3">
          <div className="bg-neutral-200 h-2 rounded-full overflow-hidden">
            <div
                className="h-full bg-teal-600 transition-all duration-300"
              style={{ width: `${((overallIndex + 1) / totalQuestions) * 100}%` }}
            />
          </div>
        </div>
      </header>

      {currentPart === 'structure' ? (
        <DrawingTask key={currentQuestion.id} mode="exam" card={currentQuestion}
          initial={userAnswers.sketches?.[currentQuestion.id]} onChange={saveDrawing}
          done={userAnswers.structure[currentIndex]} onDone={toggleStructureDone}
          onNext={handleNext} onPrev={handlePrev} last={currentIndex === structureQuestions.length-1}/>
      ) : (
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl border max-w-2xl w-full overflow-hidden">
            <div className="p-6">
              <div className="text-center mb-6">
                <span className="inline-block px-3 py-1 bg-teal-50 text-teal-700 rounded-full text-sm font-semibold">
                  写出药名（通用名，中文）
                </span>
              </div>

              <div className="bg-white p-6 mb-6 flex items-center justify-center min-h-[250px]">
                <img
                  src={structureImage(currentQuestion.image, currentQuestion.rotation, monochrome)}
                  alt="Drug Structure"
                  className="max-w-full max-h-[220px] object-contain"
                />
              </div>

              <div className="space-y-4">
                <input
                  type="text"
                  value={userAnswers.name[currentIndex]}
                  onChange={(e) => handleNameAnswer(e.target.value)}
                  placeholder="请输入药物中文名..."
                  className="w-full px-4 py-3 border-2 border-neutral-200 rounded-xl text-lg font-medium focus:border-teal-500 focus:outline-none transition"
                />

                {showAnswer && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
                    <div className="text-sm text-emerald-600 mb-1">正确答案:</div>
                    <div className="font-semibold text-emerald-800 text-lg">{currentQuestion.cn}</div>
                    <div className="text-sm text-emerald-600">{currentQuestion.en}</div>
                  </div>
                )}
              </div>
            </div>
          {/* Navigation */}
          <div className="px-6 pb-6 flex gap-3">
            <button
              onClick={handlePrev}
              disabled={currentPart === 'name' && currentIndex === 0}
              className="flex-1 py-3 rounded-xl border border-neutral-200 text-neutral-600 font-semibold hover:bg-neutral-50 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CaretLeft className="inline mr-1" /> 上一题
            </button>
            <button
              onClick={handleNext}
              className="primary flex-1"
            >
              下一题 <CaretRight className="inline ml-1" />
            </button>
          </div>
        </div>
      </main>
      )}
    </div>
  );
}

// --- Component: Catalog View (分章节目录) ---

function CatalogView({ allCards, chapters, progress, initialChapter, disabledDrugs, onToggleDrug }) {
  const [selectedChapter, setSelectedChapter] = useState(initialChapter || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCard, setSelectedCard] = useState(null);

  // 按章节分组
  const cardsByChapter = useMemo(() => {
    const grouped = {};
    chapters.forEach(ch => { grouped[ch] = []; });
    allCards.forEach(card => {
      if (grouped[card.chapter]) {
        grouped[card.chapter].push(card);
      }
    });
    return grouped;
  }, [allCards, chapters]);

  // 过滤和搜索
  const filteredCards = useMemo(() => {
    let cards = selectedChapter === 'all' ? allCards : (cardsByChapter[selectedChapter] || []);
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      cards = cards.filter(c =>
        c.cn.toLowerCase().includes(query) ||
        c.en.toLowerCase().includes(query)
      );
    }
    return cards;
  }, [allCards, selectedChapter, searchQuery, cardsByChapter]);

  // 高亮搜索文字
  const highlightText = (text, query) => {
    if (!query.trim()) return text;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? <mark key={i} className="bg-yellow-200 px-0.5 rounded">{part}</mark> : part
    );
  };

  // 获取学习状态
  const getCardStatus = (card) => {
    const cardId = card.id;
    const p = progress[cardId];
    const drawing = card.type === 'master' && progress[reviewKey(card, 'draw')];
    if (disabledDrugs.includes(cardId)) return { label: '已禁用', color: 'bg-neutral-200 text-neutral-400' };
    if (due(drawing, Date.now())) return { label: '画结构到期', color: 'bg-teal-100 text-teal-700' };
    if (!p && drawing) return { label: '已练结构', color: 'bg-teal-100 text-teal-600' };
    if (!p) return { label: '未学习', color: 'bg-neutral-100 text-neutral-500' };
    if (due(p, Date.now())) return { label: '待复习', color: 'bg-teal-100 text-teal-700' };
    if (learned(p)) return { label: card.type === 'master' && !learned(drawing) ? '已认药名' : '已掌握', color: 'bg-emerald-100 text-emerald-600' };
    if (p.status === 'unknown') return { label: '待重学', color: 'bg-rose-50 text-rose-700' };
    if (p.learningStage > 0) return { label: '学习中', color: 'bg-teal-100 text-teal-600' };
    return { label: '未学习', color: 'bg-neutral-100 text-neutral-500' };
  };

  return (
    <div>
      <div className="catalog-tools">
        <select aria-label="章节目录" value={selectedChapter} onChange={e => setSelectedChapter(e.target.value)}>
          <option value="all">全部章节 ({allCards.length})</option>
          {chapters.map(ch => (
            <option key={ch} value={ch}>{ch} ({cardsByChapter[ch]?.length || 0})</option>
          ))}
        </select>
          <div className="flex-1 min-w-0 relative">
            <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              aria-label="搜索药物名称" placeholder="搜索药物名称..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white rounded-lg border border-neutral-200 focus:border-teal-600 outline-none transition text-sm"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')} aria-label="清除搜索"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-700"
              >
                <X size={16} />
              </button>
            )}
          </div>
      </div>
      <main>
          {filteredCards.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-neutral-400">
              <MagnifyingGlass size={48} className="mb-4 opacity-50" />
              <p>未找到匹配的药物</p>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-teal-700 hover:text-teal-800 text-sm font-medium"
                >
                  清除搜索
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="mb-4 text-sm text-neutral-500">
                共 <span className="font-semibold text-neutral-700">{filteredCards.length}</span> 个药物
                {searchQuery && <span> · 搜索结果</span>}
              </div>
              <div className="drug-grid">
                {filteredCards.map(card => {
                  const status = getCardStatus(card);
                  const isDisabled = disabledDrugs.includes(card.id);
                  return (
                    <div
                      key={card.id}
                      className={`bg-white rounded-xl border border-neutral-200 hover:border-teal-600 overflow-hidden transition-colors text-left relative ${isDisabled ? 'opacity-60 grayscale' : ''}`}
                    >
                      {/* 禁用 Toggle */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDrug(card.id);
                        }}
                        className={`absolute top-2 right-2 z-20 p-1.5 rounded-full transition-colors ${isDisabled
                          ? 'bg-neutral-200 text-neutral-500 hover:bg-neutral-300'
                          : 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'
                          }`}
                        title={isDisabled ? "点击启用" : "点击禁用 (不出现在学习中)"}
                      >
                        {isDisabled ? <XCircle size={16} weight="fill" /> : <CheckCircle size={16} weight="fill" />}
                      </button>

                      <button type="button"
                        onClick={() => setSelectedCard(card)}
                        className="block w-full text-left"
                      >
                        <div className="aspect-square bg-neutral-50 p-3 flex items-center justify-center">
                          <img
                            src={card.image}
                            alt={card.cn}
                            className="w-full h-full object-contain transition-transform"
                            onError={(e) => { e.currentTarget.style.opacity = 0.3; }}
                          />
                        </div>
                        <div className="p-3">
                          <h4 className="font-semibold text-neutral-800 text-sm truncate">
                            {highlightText(card.cn, searchQuery)}
                          </h4>
                          <p className="text-xs text-neutral-500 truncate mt-0.5">
                            {highlightText(card.en, searchQuery)}
                          </p>
                          <div className="flex items-center justify-between mt-2">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${status.color}`}>
                              {status.label}
                            </span>
                            <span className={`w-2 h-2 rounded-full ${card.type === 'master' ? 'bg-neutral-400' : 'bg-teal-400'}`} title={card.type === 'master' ? '默写' : '识图'}></span>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </main>


      {/* 详情弹窗 */}
      {selectedCard && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedCard(null)}
        >
          <div
            className="bg-white rounded-xl shadow-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 弹窗头部 */}
            <div className="p-6 border-b border-neutral-100 flex items-start justify-between bg-neutral-50">
              <div>
                <h2 className="text-2xl font-semibold text-neutral-800">{selectedCard.cn}</h2>
                <p className="text-neutral-400 font-mono text-sm mt-1">{selectedCard.en}</p>
                <ReviewInfo label="认药名" record={progress[selectedCard.id]} />
                {selectedCard.type === 'master' && <ReviewInfo label="画结构" record={progress[reviewKey(selectedCard, 'draw')]} />}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <span className="text-xs px-2 py-1 rounded-full bg-neutral-200 text-neutral-600">{selectedCard.chapter.split(' ')[0]}</span>
                  <span className={`text-xs px-2 py-1 rounded-full ${selectedCard.type === 'master' ? 'bg-teal-50 text-teal-700' : 'bg-teal-100 text-teal-700'}`}>
                    {selectedCard.type === 'master' ? '默写模式' : '识图模式'}
                  </span>
                  <span className={`text-xs px-2 py-1 rounded-full ${getCardStatus(selectedCard).color}`}>
                    {getCardStatus(selectedCard).label}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedCard(null)}
                aria-label="关闭详情" className="p-2 hover:bg-neutral-200 rounded-full transition"
              >
                <X size={20} />
              </button>
            </div>

            {/* 弹窗内容 */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col md:flex-row gap-6">
              {/* 结构图 */}
              <div className="w-full md:w-1/2 aspect-square bg-white rounded-xl border border-neutral-100 p-4 flex items-center justify-center flex-shrink-0">
                <img
                  src={selectedCard.image}
                  alt={selectedCard.cn}
                  className="w-full h-full object-contain"
                />
              </div>

              {/* 考点要求 */}
              <div className="flex-1">
                <h4 className="font-semibold text-teal-600 mb-3 flex items-center gap-2">
                  <BookOpen weight="fill" /> 考点精要
                </h4>
                <ul className="space-y-2">
                  {(KEY_POINTS_DB[selectedCard.en] || KEY_POINTS_DB[selectedCard.cn] || [
                    selectedCard.type === 'master' ? "【掌握】结构、理化性质、体内代谢及临床用途" : "【熟悉】结构特点及临床用途",
                    "【提示】请参考教材详细内容"
                  ]).map((point, idx) => (
                    <li key={idx} className="text-neutral-600 text-sm leading-relaxed p-3 bg-white">
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Component: Main App ---
const everyCard = [...cardData, ...nonMedData];

function ReviewInfo({ label, record }) {
  if (record?.nextReviewAt == null) return <p className="text-sm text-neutral-500 mt-2">{label} · {record?.learningStage ? '学习中' : '未练习'}</p>;
  const when = new Date(record.nextReviewAt).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
  return <p className="text-sm text-teal-800 mt-2">
    {label && <strong>{label} · </strong>}下次复习 {when} · 难度 {difficulty(record)} · 连续答对 {record.correctStreak} 次
  </p>;
}

function useStored(key, fallback, reportFailure, transform = value => value) {
  const [value, setValue] = useState(() => transform(readStored(key, fallback)));
  useEffect(() => {
    try {
      saveStored(localStorage, key, typeof value === 'string' ? value : JSON.stringify(value));
    } catch { reportFailure(true); }
  }, [key, value, reportFailure]);
  return [value, setValue];
}

function App() {
  const [storageError, setStorageError] = useState(false);
  const [currentMajor, setCurrentMajor] = useStored('drug_cards_major', 'med', setStorageError);
  const [display, setDisplay] = useStored('drug_cards_realistic', false, setStorageError, imageOptions);
  const displayLabel = [display.monochrome && '黑白', display.randomRotation && '旋转'].filter(Boolean).join(' · ');
  const [enableBreaks, setEnableBreaks] = useStored('enable_breaks', true, setStorageError);
  const [disabledDrugs, setDisabledDrugs] = useStored('drug_cards_disabled', [], setStorageError);
  const [progress, setProgress] = useStored('drug_cards_progress', {}, setStorageError, data => migrate(data, Date.now(), everyCard));
  useEffect(() => {
    const onStorage = e => {
      if (e.key !== 'drug_cards_progress' || !e.newValue) return;
      const incoming = migrate(readStored(e.key, {}), Date.now(), everyCard);
      setProgress(prev => {
        const merged = mergeProgress(prev, incoming);
        return Object.keys(merged).every(id => merged[id] === prev[id]) ? prev : merged;
      });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setProgress]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const next = Object.values(progress).reduce((at, record) =>
      record.nextReviewAt > now ? Math.min(at, record.nextReviewAt) : at, startOfDay(now, 1));
    const timer = setTimeout(refresh, Math.max(1, next - Date.now()));
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [now, progress]);

  // Data State
  const allCards = useMemo(() => {
    return currentMajor === 'med' ? cardData : nonMedData;
  }, [currentMajor]);

  const chapters = useMemo(() => [...new Set(allCards.map(d => d.chapter))], [allCards]);

  const [currentView, setCurrentView] = useState('home');
  const [selection, setSelection] = useState({});

  // Exam Mode State
  const [examConfig, setExamConfig] = useState(null);

  // Filter State
  const [selectedChapter, setSelectedChapter] = useState("all");
  const [studyMode, setStudyMode] = useState("mix");
  const [reviewWeakness, setReviewWeakness] = useState(false);

  // Card State
  const [filteredCards, setFilteredCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [round, setRound] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showKeyPoints, setShowKeyPoints] = useState(false);

  // Data Management State
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const nextTimer = useRef(null);
  const cancelPending = useCallback(() => {
    clearTimeout(nextTimer.current);
  }, []);
  const updateProgress = useCallback((id, updates) => {
    const time = Date.now();
    setProgress(prev => ({ ...prev, [id]: recordAnswer(prev[id], updates, time) }));
    setNow(time);
  }, [setProgress]);

  const resetCardState = useCallback(() => {
    cancelPending();
    setIsTransitioning(false);
    setIsFlipped(false);
    setShowKeyPoints(false);
    setRound(prev => prev + 1);
  }, [cancelPending]);

  // Freeze a classic round until its filters change. Grading must not reshuffle the deck.
  useEffect(() => {
    if (currentView !== 'card') return;
    let cards = allCards.filter(c => !disabledDrugs.includes(c.id));
    if (selectedChapter !== "all") {
      cards = cards.filter(c => c.chapter === selectedChapter);
    }
    if (studyMode !== "mix") {
      cards = cards.filter(c => c.type === studyMode);
    }
    if (reviewWeakness) cards = cards.filter(c => progress[classicKey(c)]?.status === 'unknown');

    if (cards.length > 0) {
      const shuffled = [...cards].sort(() => Math.random() - 0.5)
        .map(card => ({ ...card, image: structureImage(card.image, pickRotation(display.randomRotation), display.monochrome) }));
      setFilteredCards(shuffled);
      setCurrentIndex(0);
      resetCardState();
    } else {
      setFilteredCards([]);
    }
    return cancelPending;
  }, [allCards, selectedChapter, studyMode, reviewWeakness, disabledDrugs, currentView, resetCardState, cancelPending, display]);

  const currentCard = filteredCards[currentIndex];

  const handleNext = useCallback(() => {
    if (!filteredCards.length) return;
    cancelPending();
    setIsTransitioning(true);
    nextTimer.current = setTimeout(() => {
      if (currentIndex < filteredCards.length - 1) {
        setCurrentIndex(prev => prev + 1);
        resetCardState();
      } else {
        if (reviewWeakness) {
          setCurrentView('home');
          setIsTransitioning(false);
          return;
        }
        alert("🎉 本轮复习完成！卡片将重新洗牌。");
        setFilteredCards(prev => [...prev].sort(() => Math.random() - 0.5));
        setCurrentIndex(0);
        resetCardState();
      }
      setIsTransitioning(false);
    }, 300);
  }, [filteredCards.length, currentIndex, resetCardState, cancelPending, reviewWeakness]);

  const markResult = useCallback((status) => {
    if (currentView !== 'card' || !currentCard || isTransitioning) return;
    const correct = status === 'known';
    updateProgress(classicKey(currentCard), {
      status: correct ? 'mastered' : 'unknown', learningStage: correct ? 3 : 0,
      reviewTempStage: null, grade: correct ? Rating.Good : Rating.Again,
    });
    handleNext();
  }, [currentView, currentCard, handleNext, isTransitioning, updateProgress]);

  const optionPool = useMemo(() => allCards.filter(c => !disabledDrugs.includes(c.id)), [allCards, disabledDrugs]);
  const dueCount = ['name', 'draw'].reduce((n, direction) =>
    n + selectCards(optionPool, progress, [], 'review', now, { direction }).length, 0);

  const updates = useUpdates([progress, disabledDrugs, currentMajor, display, enableBreaks], storageError);

  const toggleDrug = (id) => {
    setDisabledDrugs(prev => {
      if (prev.includes(id)) {
        return prev.filter(d => d !== id);
      } else {
        return [...prev, id];
      }
    });
  };



  // --- Import / Export Logic ---
  const handleExportData = (type = 'all') => {
    const backupData = {};

    if (type === 'all' || type === 'settings') {
      backupData.disabledDrugs = disabledDrugs;
      backupData.preferences = {
        currentMajor,
        imageOptions: display,
        enableBreaks,
        autoUpdate: updates.enabled,
      };
    }

    if (type === 'all' || type === 'progress') {
      backupData.progress = progress;
    }

    const data = {
      version: "2.0",
      type: type, // Record what was exported
      exportedAt: new Date().toISOString(),
      data: backupData
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    // Filename based on type
    const filenameMap = {
      'all': 'full_backup',
      'progress': 'progress_backup',
      'settings': 'settings_backup'
    };
    a.download = `drug_${filenameMap[type]}_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const importData = (data, undo = false) => {
    try {
      validateImport(data);
      const msg = undo ? '恢复导入前的学习进度和设置？' : '合并进度并保留较新的记录，备份中的设置将覆盖对应选项。确定导入？';
      if (!window.confirm(msg)) return;
      if (data.progress) {
        const incoming = migrate(data.progress, Date.now(), everyCard);
        data.progress = undo ? incoming : mergeProgress(progress, incoming);
      }
      applyImport(localStorage, data);
      if (data.progress) setProgress(data.progress);
      if (data.disabledDrugs) setDisabledDrugs(data.disabledDrugs);
      const prefs = data.preferences ?? {};
      if (prefs.currentMajor) {
        setSelection({});
        setCurrentMajor(prefs.currentMajor);
      }
      if ('enableBreaks' in prefs) setEnableBreaks(prefs.enableBreaks);
      const importedDisplay = imageOptions(prefs.imageOptions ?? prefs.realisticMode);
      if (importedDisplay) setDisplay(importedDisplay);
      if ('autoUpdate' in prefs) updates.changeEnabled(prefs.autoUpdate);
      setShowSettingsModal(false);
      alert('数据已恢复。');
    } catch { alert('数据无效或无法保存备份，导入已停止。'); }
  };

  const handleImportData = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { importData(JSON.parse(await file.text()).data); }
    catch { alert('无法读取备份文件。'); }
  };

  const undoImport = () => {
    try {
      const saved = beforeImport(localStorage);
      if (saved) importData(saved, true);
      else alert('暂无导入前的备份。');
    } catch { alert('无法读取导入前的备份。'); }
  };

  // Session Configuration for Continuous Learning
  const [sessionConfig, setSessionConfig] = useState(null);

  // View Switching Logic which prepares cards
  const enterMode = (mode, orderMode = 'sequential', chapterInput = 'all', onlyMaster = false, options = {}) => {
    // Save Config for Continuous Fetching
    const chaptersToUse = Array.isArray(chapterInput) ? chapterInput : [chapterInput];
    setSessionConfig({ mode, orderMode, chapters: chaptersToUse, onlyMaster });
    setCurrentIndex(0);

    let cards = [];

    // 获取基础卡片集（按章节筛选）
    let baseCards = allCards;
    if (!chaptersToUse.includes('all')) {
      baseCards = allCards.filter(c => chaptersToUse.includes(c.chapter));
    }

    // 全局过滤：移除被禁用的药物
    if (mode !== 'catalog') {
      baseCards = baseCards.filter(c => !disabledDrugs.includes(c.id));
    }

    // Master Only Filter (Inject filter here)
    if (onlyMaster) {
      baseCards = baseCards.filter(c => c.type === 'master');
    }

    if (mode === 'learning') {
      cards = generateLearningBatch(baseCards, progress, orderMode, 15);
    } else if (mode === 'review') {
      cards = reviewQueue(baseCards, progress, disabledDrugs, Date.now(), options);
    } else if (mode === 'card') {
      setSelectedChapter('all');
      setReviewWeakness(false);

    }

    if ((mode === 'learning' || mode === 'review') && cards.length === 0) {
      alert(mode === 'learning' ? "太棒了！所有卡片都已掌握！(或者所有卡片都被禁用了)" : "暂无需要深度复习的卡片。");
      return;
    }

    if (mode !== 'card') {
      setFilteredCards(cards);
    }
    setCurrentView(mode);
  };

  const handleFetchMore = useCallback((currentCards) => {
    if (!sessionConfig || !sessionConfig.chapters) return [];

    let baseCards = allCards;
    if (!sessionConfig.chapters.includes('all')) {
      baseCards = allCards.filter(c => sessionConfig.chapters.includes(c.chapter));
    }
    // Filter disabled
    baseCards = baseCards.filter(c => !disabledDrugs.includes(c.id));

    // Filter master only
    if (sessionConfig.onlyMaster) {
      baseCards = baseCards.filter(c => c.type === 'master');
    }

    if (sessionConfig.mode === 'learning') {
      // Generate next batch
      console.log("Fetching more cards for continuous learning...");
      // Note: generateLearningBatch picks up 'active' (learning status) and 'new' (stage 0) cards.
      // It filters out 'mastered'.
      const seen = new Set(currentCards.map(c => c.id));
      return generateLearningBatch(baseCards.filter(c => !seen.has(c.id)), progress, sessionConfig.orderMode, 15);
    }

    return [];
  }, [allCards, disabledDrugs, progress, sessionConfig]);

  // Keyboard Shortcuts
  useEffect(() => {
    if (currentView !== 'card' || isTransitioning || currentCard?.type === 'master') return;
    const handleKeyDown = (e) => {
      if (e.repeat || e.target.closest?.('select, [contenteditable]')) return;
      if (e.code === 'Space' && e.target.closest?.('button')) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped(prev => !prev);
      } else if (e.code === "ArrowRight") {
        if (isFlipped) markResult('known');
      } else if (e.code === "ArrowLeft") {
        if (isFlipped) markResult('unknown');
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFlipped, markResult, currentView, isTransitioning, currentCard]);

  // --- Render Views ---

  if (['home', 'stats', 'exam', 'learning-setup', 'review-setup', 'catalog'].includes(currentView)) {
    const navigate = (view, chapter, direction) => {
      setSelection({ chapter, direction });
      if (view === 'card') enterMode('card');
      else setCurrentView(view);
    };
    const switchMajor = major => {
      setSelection({});
      setCurrentMajor(major);
    };
    const mode = currentView === 'learning-setup' ? 'learning' : 'review';
    return (
      <>
        {storageError && <p role="alert" className="bg-amber-100 p-3 text-center">本机存储失败，请在离开前到设置导出完整备份。</p>}
        <Workspace view={currentView} navigate={navigate} major={currentMajor} switchMajor={switchMajor}
          display={display} setDisplay={setDisplay} newVersion={updates.available} dueCount={dueCount}
          onSettings={() => setShowSettingsModal(true)}>
          {(currentView === 'home' || currentView === 'stats') &&
            <Overview cards={optionPool} progress={progress} now={now}
              navigate={navigate} statsOnly={currentView === 'stats'} />}
          {currentView === 'exam' &&
            <ExamModeView chapters={chapters} allCards={allCards} disabledDrugs={disabledDrugs}
              storageKey={`drug_cards_exam_${currentMajor}`}
              onStartExam={config => { setExamConfig(config); setCurrentView('exam-test'); }} />}
          {currentView.endsWith('-setup') &&
            <ModeSetupView mode={mode} chapters={chapters} allCards={allCards} disabledDrugs={disabledDrugs}
              initialChapter={selection.chapter} initialDirection={selection.direction}
              now={now} progress={progress}
              onStart={(selected, order, onlyMaster, options) => enterMode(mode, order, selected, onlyMaster, options)} />}
          {currentView === 'catalog' &&
            <CatalogView allCards={allCards} chapters={chapters} progress={progress}
              initialChapter={selection.chapter} disabledDrugs={disabledDrugs} onToggleDrug={toggleDrug} />}
        </Workspace>
        <DataManagementModal
          updates={updates}
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          onExport={handleExportData}
          onImport={handleImportData}
          onUndo={undoImport}
          enableBreaks={enableBreaks}
          onToggleBreak={() => setEnableBreaks(prev => !prev)}
        />
      </>
    );
  }

  if (currentView === 'exam-test' && examConfig) {
    return (
      <ExamTestView
        allCards={optionPool}
        config={examConfig}
        storageKey={`drug_cards_exam_${currentMajor}`}
        onExit={() => {
          setExamConfig(null);
          setCurrentView('home');
        }}
      />
    );
  }


  if (!filteredCards.length) {
    return (
      <div className="min-h-screen bg-neutral-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white p-8 rounded-xl max-w-md w-full">
          <Flask size={64} weight="fill" className="text-teal-300 mb-4 mx-auto" />
          <h2 className="text-2xl font-semibold text-neutral-800 mb-2">暂无卡片</h2>
          <p className="text-neutral-500 mb-6">
            {reviewWeakness
              ? "太棒了！您目前没有标记为“不认识”的错题。"
              : "当前筛选条件下没有找到卡片，请尝试调整章节或模式。"}
          </p>
          <button
            onClick={() => { setReviewWeakness(false); setSelectedChapter("all"); setStudyMode("mix"); setCurrentView("home"); }}
            className="bg-teal-600 text-white px-6 py-2 rounded-full font-medium hover:bg-teal-700 transition"
          >
            返回主页
          </button>
        </div>
      </div>
    );
  }

  if (currentView === 'learning') {
    return (
      <div className="min-h-screen bg-neutral-50">
        <header className="bg-white px-4 py-3 border-b flex items-center justify-between">
          <button aria-label="返回首页" onClick={() => setCurrentView('home')} className="p-2 text-neutral-500 hover:bg-neutral-100 rounded-full"><CaretLeft size={24} /></button>
          <div className="flex items-center gap-2">
            <h1 className="font-semibold text-neutral-700">顺序学习</h1>
            {displayLabel && <span className="text-xs bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full font-semibold">{displayLabel}</span>}
          </div>
          <div className="w-10"></div>
        </header>
        <div className="min-h-[calc(100dvh-64px)] overflow-y-auto">
          <LearningFlow
            cards={filteredCards}
            optionPool={optionPool}
            progress={progress}
            updateProgress={updateProgress}
            onExit={() => setCurrentView('home')}
            display={display}
            enableBreaks={enableBreaks}
            onFetchMore={handleFetchMore}
          />
        </div>
      </div>
    );
  }

  if (currentView === 'review') {
    return (
      <div className={filteredCards[0]?.direction === 'draw' ? 'sk-page sk-review-page' : 'min-h-screen bg-neutral-50'}>
        <header className="bg-white px-4 py-3 border-b flex items-center justify-between">
          <button aria-label="返回首页" onClick={() => setCurrentView('home')} className="p-2 text-neutral-500 hover:bg-neutral-100 rounded-full"><CaretLeft size={24} /></button>
          <div className="flex items-center gap-2">
            <h1 className="font-semibold text-neutral-700">深度复习</h1>
            {displayLabel && <span className="text-xs bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full font-semibold">{displayLabel}</span>}
          </div>
          <div className="w-10"></div>
        </header>
        <div className={filteredCards[0]?.direction === 'draw' ? 'sk-review-wrap' : 'min-h-[calc(100dvh-64px)] overflow-y-auto'}>
          <LearningFlow
            cards={filteredCards}
            optionPool={optionPool}
            progress={progress}
            initialReviewMode={true}
            updateProgress={updateProgress}
            onExit={() => setCurrentView('home')}
            display={display}
            enableBreaks={enableBreaks}
          // Review mode currently doesn't support infinite fetch as it loads all due cards at once.
          // But we pass it just in case we want to support it later or if logic changes.
          />
        </div>
      </div>
    );
  }

  // Fallback to Classic 'card' view (existing UI)
  if (!currentCard) return <div className="min-h-screen flex items-center justify-center text-teal-500">加载中...</div>;

  const drawing = currentCard.type === 'master';
  const progressPercent = ((currentIndex + 1) / filteredCards.length) * 100;

  const keyPoints = currentCard ? (KEY_POINTS_DB[currentCard.en] || KEY_POINTS_DB[currentCard.cn] || [
    currentCard.type === 'master' ? "【掌握】结构、理化性质、体内代谢及临床用途" : "【熟悉】结构特点及临床用途"
  ]) : [];

  return (
    <div className={drawing ? 'sk-page' : 'min-h-screen flex flex-col bg-neutral-50 font-sans'}>


      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md sticky top-0 z-30 border-b border-neutral-100">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentView('home')} aria-label="返回主页"
                className="p-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 rounded-lg transition"
              >
                <CaretLeft weight="bold" />
              </button>
              <img src="/amc-butterfly.webp" alt="" width="34" height="34" className="shrink-0" />
              <h1 className="text-lg font-semibold text-neutral-800 tracking-tight">经典模式</h1>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
              <select
                aria-label="选择章节" value={selectedChapter}
                onChange={(e) => setSelectedChapter(e.target.value)}
                className="bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-teal-500/50 transition cursor-pointer appearance-none border-none min-w-[120px]"
              >
                <option value="all">全书章节</option>
                {chapters.map(ch => <option key={ch} value={ch}>{ch.split(" ")[0]}</option>)}
              </select>

              <select
                aria-label="选择题型" value={studyMode}
                onChange={(e) => setStudyMode(e.target.value)}
                className="bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-teal-500/50 transition cursor-pointer border-none"
              >
                <option value="mix">混合</option>
                <option value="familiarize">识图</option>
                <option value="master">默写</option>
              </select>

              <button
                onClick={() => setReviewWeakness(!reviewWeakness)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${reviewWeakness ? 'bg-teal-50 text-teal-700 ring-2 ring-teal-200' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'}`}
              >
                <WarningCircle weight="fill" /> 只看错题
              </button>
            </div>
          </div>
          <div className="w-full bg-neutral-200 h-1 mt-3 rounded-full overflow-hidden">
            <div className="bg-teal-500 h-full transition-all duration-500 ease-out" style={{ width: `${progressPercent}%` }}></div>
          </div>
        </div>
      </header>

      {drawing ? (
        <DrawingTask key={round + ':' + currentCard.id} card={currentCard} points={keyPoints}
          counter={'Card ' + (currentIndex + 1) + ' / ' + filteredCards.length}
          busy={isTransitioning} onRate={markResult} />
      ) : (
      <main className="flex-grow flex flex-col items-center justify-center p-4 md:p-6 w-full mx-auto max-w-[1600px] transition-all duration-500">
        <div className={`w-full flex flex-col lg:flex-row items-center ${showKeyPoints ? 'lg:items-start' : 'justify-center'} gap-6 transition-all duration-500 ${showKeyPoints ? 'max-w-full' : 'max-w-6xl mx-auto'}`}>

          {/* Card Container */}
          <div className={`relative w-full ${showKeyPoints ? 'lg:flex-1' : 'max-w-4xl'} aspect-[3/4] sm:aspect-[4/3] perspective-1000 ${isTransitioning ? 'opacity-0 scale-95' : 'opacity-100 scale-100'} transition-all duration-500 ease-in-out`}>
            <div className={`relative w-full h-full transition-transform duration-700 transform-style-3d rounded-xl ${isFlipped ?"rotate-y-180" : ""}`}>

              {/* --- Front --- */}
              <div className="absolute w-full h-full bg-white rounded-xl backface-hidden flex flex-col border border-neutral-100 overflow-hidden">
                <div className="p-4 flex justify-between items-start border-b border-neutral-50 bg-neutral-50/50">
                  <span className="px-3 py-1 rounded-full text-xs font-semibold tracking-wide uppercase bg-teal-100 text-teal-700">
                    识图模式
                  </span>
                  <div className="flex flex-col items-end">
                    <span className="text-xs text-neutral-400 font-medium">{currentCard.chapter.split(" ")[0]}</span>
                    <span className="text-xs text-neutral-300">Card {currentIndex + 1} / {filteredCards.length}</span>
                  </div>
                </div>

                <div className="flex-grow relative flex flex-col items-center justify-center p-4 w-full h-full">
                    <div className="w-full h-full flex items-center justify-center p-2 relative">
                      <img
                        src={currentCard.image}
                        alt="Structure"
                        className="w-full h-full object-contain"
                        onError={(e) => { e.currentTarget.style.opacity = 0.3; e.currentTarget.alt = "Image not found"; }}
                      />
                    </div>
                </div>

                <div className="p-4 bg-neutral-50 border-t border-neutral-100 flex justify-center flex-shrink-0">
                    <button
                      onClick={() => setIsFlipped(true)}
                      className="w-full py-3 rounded-xl bg-white border border-teal-100 text-teal-600 font-semibold hover:bg-teal-50 transition-all flex items-center justify-center gap-2"
                    >
                      <Eye weight="bold" /> 点击查看答案 (Space)
                    </button>
                </div>
              </div>

              {/* --- Back --- */}
              <div className="absolute w-full h-full bg-neutral-800 text-white rounded-xl backface-hidden rotate-y-180 flex flex-col overflow-hidden ring-1 ring-white/10">
                <div className="p-6 text-center border-b border-white/10 bg-neutral-900/50 flex-shrink-0">
                  <h2 className="text-2xl font-semibold text-teal-300 mb-1">{currentCard.cn}</h2>
                  <p className="text-neutral-400 font-mono text-sm">{currentCard.en}</p>
                </div>

                <div className="flex-grow flex items-center justify-center p-6 bg-white mx-4 my-4 rounded-xl overflow-hidden">
                  <img
                    src={currentCard.image}
                    alt="Structure Answer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="px-6 pb-2 text-center text-neutral-400 text-sm flex-shrink-0">
                  <p className="opacity-60 text-xs mt-4">← 左键忘 / 右键记 →</p>

                  <button
                    onClick={(e) => { e.stopPropagation(); setShowKeyPoints(!showKeyPoints); }}
                    className={`mt-4 px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 justify-center transition mx-auto ${showKeyPoints ? 'bg-teal-600 text-white ' : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 hover:text-white'}`}
                  >
                    <BookOpen weight="bold" /> {showKeyPoints ? "关闭考点要求" : "查看考点要求"}
                  </button>
                </div>

                <button
                  onClick={() => setIsFlipped(false)}
                  className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white/70 hover:text-white transition"
                >
                  <ArrowCounterClockwise weight="bold" />
                </button>

                <div className="p-4 grid grid-cols-2 gap-4 bg-neutral-900/50 flex-shrink-0">
                  <button
                    onClick={() => markResult('unknown')}
                    className="flex flex-col items-center justify-center py-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/20 transition group"
                  >
                    <XCircle weight="fill" className="text-2xl mb-1 transition-transform" />
                    <span className="text-xs font-semibold">不认识 / 错了</span>
                  </button>
                  <button
                    onClick={() => markResult('known')}
                    className="flex flex-col items-center justify-center py-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 border border-emerald-500/20 transition group"
                  >
                    <CheckCircle weight="fill" className="text-2xl mb-1 transition-transform" />
                    <span className="text-xs font-semibold">记住了 / 正确</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Side Panel for Key Points */}
          {showKeyPoints && (
            <div className="w-full lg:w-96 bg-white rounded-xl border border-neutral-200 flex flex-col overflow-hidden animate-slide-in-right h-auto self-stretch max-h-[80vh] lg:max-h-auto flex-shrink-0 transition-all duration-500">
              <div className="p-5 border-b border-neutral-100 bg-white/50 flex justify-between items-center">
                <h3 className="text-lg font-semibold text-neutral-800 flex items-center gap-2">
                  <BookOpen className="text-teal-600" weight="fill" /> 考点要求
                </h3>
                <button onClick={() => setShowKeyPoints(false)} className="text-neutral-500 hover:text-neutral-700 p-1.5 hover:bg-black/5 rounded-full transition">
                  <X size={20} weight="bold" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto custom-scrollbar flex-grow space-y-4">
                <div className="pb-3 border-b border-neutral-200 mb-2">
                  <h4 className="text-sm font-semibold text-neutral-700 mb-1">{currentCard.cn}</h4>
                  <p className="text-xs text-neutral-400 font-mono">{currentCard.en}</p>
                </div>

                {keyPoints.map((point, idx) => (
                  <div key={idx} className="flex gap-3 items-start group">
                    <span className="text-teal-400 font-semibold text-lg mt-0 leading-none group-hover:text-teal-600 transition-colors">•</span>
                    <p className="text-neutral-600 text-sm leading-relaxed font-medium border-b border-neutral-50 pb-2 w-full group-hover:text-neutral-800 transition-colors">
                      {point}
                    </p>
                  </div>
                ))}

                <div className="pt-4 mt-2 border-t border-dashed border-neutral-200">
                  <p className="text-xs text-neutral-400 text-center">
                    {currentCard.type === 'master' ? '重点掌握药物，请结合教材深入复习' : '熟悉药物，主要掌握结构特征与用途'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 text-xs text-neutral-400 hidden md:flex gap-6">
          <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-neutral-200 font-sans">Space</kbd> 翻页</span>
          <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-neutral-200 font-sans">←</kbd> 不认识</span>
          <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-neutral-200 font-sans">→</kbd> 认识</span>
        </div>
      </main>
      )}
    </div>
  );
}

export default App;
