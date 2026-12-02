import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { CaretLeft, CaretRight, WarningCircle, Flask, Check, X, ArrowCounterClockwise, CheckCircle, XCircle, Warning, Eye, Spinner, BookOpen, Brain, PlayCircle, MagnifyingGlass, Gear, Exam, Download, Upload } from '@phosphor-icons/react';
import { KEY_POINTS_DB } from './keyPointsData';
import cardData from './data.json';
import nonMedData from './非药化专业.json';
import Dialog from './Dialog';
import { StudyDashboard, Workspace } from './Workspace';
import './index.css';

// --- JSME Loader (CDN Only for Reliability) ---
// Note: Offline GWT files are complex to scrape. We default to online CDN.
const ensureJsmeReady = (() => {
  let promise;
  return () => {
    if (promise) return promise;
    promise = new Promise((resolve, reject) => {
      if (window.JSApplet && window.JSApplet.JSME) { resolve(); return; }

      const prev = window.jsmeOnLoad;
      window.jsmeOnLoad = function () { try { prev && prev(); } catch (_) { } resolve(); };

      if (!document.getElementById("jsme-script")) {
        const s = document.createElement("script");
        s.id = "jsme-script";
        s.src = "/libs/jsme/jsme.nocache.js";
        s.async = true;
        s.onerror = () => {
          console.error("Failed to load JSME from CDN.");
          // Could add a retry or alert here
        };
        document.body.appendChild(s);
      }

      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        if (window.JSApplet && window.JSApplet.JSME) { clearInterval(timer); resolve(); }
        if (tries > 100) { clearInterval(timer); reject(new Error("JSME init timeout - Check Internet Connection")); }
      }, 200);
    });
    return promise;
  };
})();

// --- Component: JSME Editor ---
function JSMEEditor({ id, onReady, onSmilesChange }) {
  const containerRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    ensureJsmeReady().then(() => {
      if (cancelled || !containerRef.current) return;
      const applet = new window.JSApplet.JSME(id, "100%", "100%", { options: "newlook,star" });
      onReady && onReady(applet);
      try {
        applet.setCallBack("AfterStructureModified", () => {
          onSmilesChange && onSmilesChange(applet.smiles());
        });
      } catch (e) { console.warn("JSME Callback error", e); }
    }).catch(e => {
      console.error(e);
      if (containerRef.current) containerRef.current.innerHTML = "<div class='flex items-center justify-center h-full text-red-400 p-4 text-center text-sm'>Could not load editor.<br>Check connection.</div>";
    });
    return () => { cancelled = true; if (containerRef.current) containerRef.current.innerHTML = ""; };
  }, [id]);
  return <div id={id} ref={containerRef} className="w-full h-full rounded-lg overflow-hidden bg-white" />;
}

// --- Helper: Data Generation ---
const generateOptions = (correctCard, allCards, count = 3) => {
  // 1. Prioritize Same Chapter
  let candidates = allCards.filter(c => c.chapter === correctCard.chapter && c.id !== correctCard.id);
  // 2. Fallback to others
  if (candidates.length < count) {
    const others = allCards.filter(c => c.chapter !== correctCard.chapter && c.id !== correctCard.id);
    const shuffledOthers = others.sort(() => Math.random() - 0.5);
    candidates = [...candidates, ...shuffledOthers];
  }
  // 3. Shuffle & Slice
  const distractors = candidates.sort(() => Math.random() - 0.5).slice(0, count);
  return [correctCard, ...distractors].sort(() => Math.random() - 0.5);
};

// --- Helper: Batch Generation ---
const generateLearningBatch = (allCards, progress, orderMode = 'sequential', batchSize = 15) => {
  const newCards = [];
  const activeCards = [];

  // 1. Classify
  allCards.forEach(card => {
    const p = progress[card.id];
    const status = p?.status || 'learning';

    // Skip mastered
    if (status === 'mastered') return;

    const stage = p?.learningStage || 0;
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
    const clinical = points.find(p => p.startsWith("【临床】") || p.startsWith("【作用】"));
    if (clinical) return clinical.replace(/【.*?】/, '').trim();
    const first = points[0];
    if (first && !first.startsWith("【结构】")) return first.replace(/【.*?】/, '').trim();
  }
  return `${card.chapter.split(" ")[1]}药物`;
};

const generateEfficacyOptions = (correctCard, allCards, count = 4) => {
  const correctDesc = getEfficacyDescription(correctCard);
  const candidates = allCards.filter(c => {
    if (c.id === correctCard.id) return false;
    const desc = getEfficacyDescription(c);
    return desc !== correctDesc && desc.length > 5;
  });

  const distractors = candidates.sort(() => Math.random() - 0.5).slice(0, count).map(c => getEfficacyDescription(c));
  return [correctDesc, ...distractors].sort(() => Math.random() - 0.5);
};



// --- Component: Data Management Modal ---
function DataManagementModal({ onClose, onImport, onExport, enableBreaks, onToggleBreak }) {
  return (
    <Dialog labelledBy="settings-heading" onClose={onClose}>
      <header className="dialog-header">
        <h2 id="settings-heading"><Gear size={20} /> 数据管理</h2>
        <button type="button" className="workspace-tool-button" aria-label="关闭数据管理" onClick={onClose}><X size={20} /></button>
      </header>
      <div className="settings-content">
        <section className="settings-row">
          <div>
            <h3 id="break-label">学习间歇</h3>
            <p id="break-description">每学习完一组卡片后暂停。</p>
          </div>
          <label className="settings-switch">
            <input type="checkbox" role="switch" aria-labelledby="break-label" aria-describedby="break-description" checked={enableBreaks} onChange={onToggleBreak} />
            <span aria-hidden="true" />
          </label>
        </section>
        <section className="settings-row">
          <div>
            <h3>导出备份</h3>
            <p>选择要备份或迁移的数据。</p>
            <div className="settings-actions">
              <button type="button" className="ui-button ui-button-primary" onClick={() => onExport('progress')}><Download size={16} /> 仅学习进度</button>
              <button type="button" className="ui-button" onClick={() => onExport('settings')}><Download size={16} /> 仅设置</button>
            </div>
          </div>
        </section>
        <section className="settings-row">
          <div>
            <h3>导入数据</h3>
            <p>备份中的进度或设置会覆盖当前对应的数据。</p>
            <div className="settings-actions">
              <label className="ui-button settings-file">
                <Upload size={16} /> 选择文件导入
                <input type="file" accept=".json" onChange={onImport} className="sr-only" />
              </label>
            </div>
          </div>
        </section>
      </div>
    </Dialog>
  );
}

// --- Component: Quiz View ---
function QuizView({ card, mode, onAnswer, options, onNext, progress, getImagePath, imageRotation = 0 }) {
  const [selected, setSelected] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [hoveredOption, setHoveredOption] = useState(null);
  const quizRef = useRef(null);

  // Keyboard shortcut for Next
  useEffect(() => {
    const handleKey = (e) => {
      if (!answered || (e.code !== 'Space' && e.code !== 'Enter')) return;
      const control = e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable]');
      if (control && !quizRef.current?.contains(control)) return;
      e.preventDefault();
      onNext();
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

    const isCorrect = mode === 'identify-name'
      ? option.id === card.id
      : option.id === card.id;

    onAnswer(isCorrect);
  };

  // Determine displayed content (Hovered -> Correct Card)
  const displayCard = hoveredOption || card;

  return (
    <div ref={quizRef} className="flex flex-col items-center max-w-5xl w-full mx-auto p-4 flex-grow justify-start">
      {/* Progress Bar */}
      <div className="w-full max-w-xl mb-4 flex gap-1">
        {[0, 1, 2, 3].map(lvl => (
          <div key={lvl} className={`h-1.5 flex-1 rounded-full ${progress >= lvl ? 'bg-blue-500' : 'bg-slate-200'}`} />
        ))}
      </div>

      <div className="flex w-full gap-6 flex-col md:flex-row items-stretch">
        {/* Left: Feedback Panel - shows question before answering, details after */}
        <div className="w-full md:w-1/2 ui-panel overflow-hidden p-6 flex flex-col items-center min-h-[400px] justify-center">
          {/* Before answering: show the QUESTION, hide the ANSWER */}
          {!answered ? (
            <>
              {mode === 'identify-name' ? (
                // 看结构选药名：显示结构，隐藏药名
                <>
                  <div className="w-full h-56 flex items-center justify-center p-4 bg-slate-50 rounded-lg mb-4">
                    <img src={getImagePath ? getImagePath(card.image, imageRotation) : card.image} alt="Structure" className="max-w-full max-h-full object-contain" />
                  </div>
                  <h3 className="text-center text-slate-500 font-medium">请根据上方结构选择正确的药物名称</h3>
                </>
              ) : (
                // 看药名选结构：显示药名，隐藏结构
                <>
                  <h2 className="text-3xl font-bold text-slate-800 mb-2">{card.cn}</h2>
                  <p className="text-slate-500 text-lg mb-6">{card.en}</p>
                  <h3 className="text-center text-slate-500 font-medium">请根据药物名称选择正确的结构</h3>
                </>
              )}
            </>
          ) : (
            // After answering: show full details for hovered/correct card
            <>
              <div className="w-full h-56 flex items-center justify-center p-4 bg-slate-50 rounded-lg mb-4 relative">
                <img src={getImagePath ? getImagePath(displayCard.image, imageRotation) : displayCard.image} alt="Structure" className="max-w-full max-h-full object-contain" />
                {hoveredOption && hoveredOption.id !== card.id && (
                  <div className="absolute top-2 right-2 bg-rose-500 text-white text-xs px-2 py-1 rounded">干扰项</div>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-1">{displayCard.cn}</h2>
              <p className="text-slate-500 text-sm mb-4">{displayCard.en}</p>
              <div className="text-left w-full bg-slate-50 p-4 rounded-md text-sm text-slate-600 overflow-y-auto max-h-32">
                {getEfficacyDescription(displayCard)}
                <div className="mt-2 text-xs text-slate-500">将鼠标悬停在选项上查看其他药物详情</div>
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
              let styleClass = "bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50";
              if (answered) {
                if (isCorrect) styleClass = "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500";
                else if (isSelected) styleClass = "bg-rose-50 border-rose-500 ring-1 ring-rose-500";
                else styleClass = "opacity-60 bg-slate-50 border-slate-200";
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleSelect(opt)}
                  onMouseEnter={() => answered && setHoveredOption(opt)}
                  onMouseLeave={() => answered && setHoveredOption(null)}
                  className={`relative p-4 rounded-md text-left transition-all border-2 flex flex-col items-center justify-center gap-2 cursor-pointer ${styleClass}`}
                >
                  {mode === 'identify-name' ? (
                    <span className={`text-lg font-bold ${answered && isCorrect ? 'text-emerald-700' : 'text-slate-700'}`}>{opt.cn}</span>
                  ) : (
                    <>
                      <div className="w-full h-32 flex items-center justify-center">
                        <img src={getImagePath ? getImagePath(opt.image, imageRotation) : opt.image} className="max-w-full max-h-full object-contain" alt="" />
                      </div>
                      {answered && (
                        <div className="text-xs font-bold text-slate-500 mt-1">{opt.cn}</div>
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
          className="w-full max-w-md py-4 rounded-lg bg-blue-600 text-white font-bold text-lg shadow-sm hover:bg-blue-700 transition-all animate-in fade-in slide-in-from-bottom-4"
        >
          下一页 (Space) <CaretRight className="inline ml-1" weight="bold" />
        </button>
      )}
    </div>
  );
}

// --- Component: Learning Flow ---
function LearningFlow({ cards: initialCards, onExit, updateProgress, initialReviewMode = false, getImagePath, realisticMode, enableBreaks = true, onFetchMore }) {
  const [cards, setCards] = useState(initialCards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentCard, setCurrentCard] = useState(initialCards[0]);
  // 初始化 tempStage 为第一张卡片的阶段，而不是 null
  const [tempStage, setTempStage] = useState(() => {
    const firstCard = initialCards[0];
    if (!firstCard) return 0;
    return firstCard.reviewTempStage ?? firstCard.learningStage ?? 0;
  });
  const [quizOptions, setQuizOptions] = useState(() => {
    // 如果初始阶段是 0 或 2，需要预先生成选项
    const firstCard = initialCards[0];
    const stage = firstCard?.reviewTempStage ?? firstCard?.learningStage ?? 0;
    if (stage === 0 || stage === 2) {
      return generateOptions(firstCard, initialCards.concat(cardData), 3);
    }
    return [];
  });
  const [showInterimDetails, setShowInterimDetails] = useState(false);
  const [lastQuizResult, setLastQuizResult] = useState(null);
  const [imageRotation, setImageRotation] = useState(() => {
    if (realisticMode) {
      const rotations = [0, 90, 180, 270];
      return rotations[Math.floor(Math.random() * rotations.length)];
    }
    return 0;
  });

  // Generate new random rotation when card changes (for realistic mode)
  useEffect(() => {
    if (realisticMode) {
      const rotations = [0, 90, 180, 270];
      setImageRotation(rotations[Math.floor(Math.random() * rotations.length)]);
    } else {
      setImageRotation(0);
    }
  }, [currentIndex, realisticMode]);

  useEffect(() => {
    if (!cards[currentIndex]) return;
    const card = cards[currentIndex];
    setCurrentCard(card);
    const stage = card.reviewTempStage ?? card.learningStage ?? 0;
    setTempStage(stage);

    if (stage === 0) {
      // Stage 0: Identify Name
      setQuizOptions(generateOptions(card, cards.concat(cardData), 3));
    } else if (stage === 2) {
      // Stage 2: Identify Structure (from Name)
      setQuizOptions(generateOptions(card, cards.concat(cardData), 3));
    }
  }, [currentIndex, cards]);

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
    // Action is now optional or derived from lastQuizResult
    setShowInterimDetails(false);
    let nextStage = tempStage;
    let nextReviewTemp = currentCard.reviewTempStage;
    let isRelearning = false;

    // Determine correctness and next stage
    if (action === 'forgot' || !lastQuizResult) {
      nextStage = 0;
      if (initialReviewMode || nextReviewTemp != null) nextReviewTemp = 0;
      isRelearning = true;
    } else {
      if (tempStage === 'check') {
        if (lastQuizResult) {
          // Check Passed -> Mastered directly
          updateProgress(currentCard.id, { status: 'mastered', reviewTempStage: null });
          handleNext();
          return;
        } else {
          // Check Failed -> Enter Relearning Loop
          nextStage = 0;
          nextReviewTemp = 0;
          isRelearning = true;
        }
      } else {
        // Normal progression
        nextStage = (typeof tempStage === 'number' ? tempStage : 0) + 1;
        if (initialReviewMode || nextReviewTemp != null) nextReviewTemp = nextStage;
      }
    }

    // Update Progress
    if (nextStage >= 3) {
      // Mastered!
      updateProgress(currentCard.id, { status: 'mastered', learningStage: 3, reviewTempStage: null });
      handleNext();
    } else {
      // Not yet mastered -> Re-insert into queue
      const updatedCard = { ...currentCard, learningStage: nextStage, reviewTempStage: nextReviewTemp };
      updateProgress(currentCard.id, { learningStage: nextStage, reviewTempStage: nextReviewTemp });

      // Re-insertion Logic
      // Insert at currentIndex + 4 to +8 (random), or end of array
      const offset = 4 + Math.floor(Math.random() * 5);
      const insertIndex = Math.min(currentIndex + offset, cards.length);

      const newCards = [...cards];
      newCards.splice(insertIndex, 0, updatedCard);
      setCards(newCards);

      // 使用新数组长度判断是否应该继续
      // 因为 setCards 是异步的，handleNext 会使用旧的 cards.length
      // 所以我们直接在这里处理 next 逻辑
      if (currentIndex < newCards.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else {
        if (!enableBreaks && onFetchMore) {
          const more = onFetchMore(newCards); // Use updated array
          if (more && more.length > 0) {
            setCards(prev => [...prev, ...more]); // This might conflict with previous setCards? 
            // Better approach: merge updates
            setCards([...newCards, ...more]);
            setCurrentIndex(prev => prev + 1);
          } else {
            alert("暂无更多内容！");
            onExit();
          }
        } else {
          alert("🎉 本组学习完成！休息一下吧！");
          onExit();
        }
      }
    }
  };

  // 优先检查 showInterimDetails，确保详情页能在任何阶段显示
  if (showInterimDetails) {
    return (
      <div className="w-full p-4 md:p-6 max-w-6xl mx-auto flex flex-col md:flex-row gap-6">
        <div className="flex-1 ui-panel overflow-hidden flex flex-col">
          <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
            <h2 className="text-2xl font-bold text-slate-800">{currentCard.cn} <span className="text-sm font-normal text-slate-500 ml-2">{currentCard.en}</span></h2>
            <div className="text-sm text-slate-500">{currentCard.chapter.split(" ")[0]}</div>
          </div>
          <div className="flex-grow flex flex-col md:flex-row p-6 gap-6 overflow-y-auto">
            <div className="w-full md:w-1/3 aspect-square bg-white rounded-md border border-slate-100 p-4 flex items-center justify-center">
              <img src={getImagePath ? getImagePath(currentCard.image, imageRotation) : currentCard.image} className="w-full h-full object-contain" />
            </div>
            <div className="flex-1 space-y-4">
              <div>
                <h4 className="font-bold text-blue-600 mb-2 flex items-center gap-2"><BookOpen /> 考点精要</h4>
                <ul className="space-y-2">
                  {(KEY_POINTS_DB[currentCard.en] || KEY_POINTS_DB[currentCard.cn] || ["暂无详细考点"]).map((p, i) => (
                    <li key={i} className="text-slate-600 text-sm leading-relaxed p-2 bg-slate-50 rounded-lg">{p}</li>
                  ))}
                </ul>
              </div>
              <div className={`p-4 rounded-md flex items-center gap-3 ${lastQuizResult ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {lastQuizResult ? <CheckCircle size={24} weight="fill" /> : <WarningCircle size={24} weight="fill" />}
                <div>
                  <p className="font-bold">{lastQuizResult ? "回答正确" : "回答错误"}</p>
                  <p className="text-xs opacity-80">{lastQuizResult ? "点击「下一个」累积熟练度" : "熟练度已重置，请加强记忆"}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-4">
            <button
              onClick={() => handleDetailAction('forgot')}
              className="py-3 rounded-md bg-white border border-rose-200 text-rose-500 font-bold hover:bg-rose-50 transition shadow-sm"
            >
              <ArrowCounterClockwise className="inline mr-2" /> 记错了 / 重来
            </button>
            <button
              onClick={() => handleDetailAction('next')}
              className="py-3 rounded-md bg-blue-600 text-white font-bold hover:bg-blue-700 transition shadow-sm"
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
      <div className="flex flex-col items-center justify-center p-4 md:p-6">
        <div className="ui-panel p-4 md:p-6 max-w-2xl w-full text-center flex flex-col items-center">
          <div className="w-full h-80 mb-6 bg-slate-50 rounded-md flex items-center justify-center p-4">
            <img src={getImagePath ? getImagePath(currentCard.image, imageRotation) : currentCard.image} alt="Structure" className="max-w-full max-h-full object-contain" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-6">这个药物熟悉吗？</h2>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => { setLastQuizResult(false); setTempStage(0); setQuizOptions(generateOptions(currentCard, cards.concat(cardData), 3)); updateProgress(currentCard.id, { reviewTempStage: 0 }); }}
              className="py-3 rounded-md bg-rose-100 text-rose-600 font-bold hover:bg-rose-200"
            >
              不熟悉
            </button>
            <button
              onClick={() => { setLastQuizResult(true); setShowInterimDetails(true); }}
              className="py-3 rounded-md bg-emerald-100 text-emerald-600 font-bold hover:bg-emerald-200"
            >
              熟悉
            </button>
          </div>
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
        imageRotation={imageRotation}
      />
    );
  }

  if (tempStage === 1) {
    return (
      <div className="flex flex-col items-center justify-center p-4 md:p-6">
        <div className="ui-panel p-4 md:p-6 max-w-2xl w-full text-center flex flex-col items-center">
          <div className="w-full h-80 mb-6 bg-slate-50 rounded-md flex items-center justify-center p-4">
            <img src={getImagePath ? getImagePath(currentCard.image, imageRotation) : currentCard.image} alt="Structure" className="max-w-full max-h-full object-contain" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-6">这个药物结构熟悉吗？</h2>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => { onQuizAnswer(false); handleManualNext(); }}
              className="py-3 rounded-md bg-slate-100 text-slate-600 font-bold hover:bg-slate-200"
            >
              不熟悉
            </button>
            <button
              onClick={() => { onQuizAnswer(true); handleManualNext(); }}
              className="py-3 rounded-md bg-blue-100 text-blue-600 font-bold hover:bg-blue-200"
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
        imageRotation={imageRotation}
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
      options={quizOptions.length > 0 ? quizOptions : generateOptions(currentCard, cards.concat(cardData), 3)}
      onAnswer={onQuizAnswer}
      onNext={handleManualNext}
      progress={0}
      getImagePath={getImagePath}
      imageRotation={imageRotation}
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
  onExit,
  progress // Added progress prop
}) {
  const [selectedChapters, setSelectedChapters] = useState([]);
  const [isRandom, setIsRandom] = useState(false);
  const [onlyMaster, setOnlyMaster] = useState(false);

  const availableCount = useMemo(() => {
    let selectedCards = allCards.filter(c => selectedChapters.includes(c.chapter) && !disabledDrugs.includes(c.id));

    // Applying Master Filter
    if (onlyMaster) {
      selectedCards = selectedCards.filter(c => c.type === 'master');
    }

    if (mode === 'learning') {
      return selectedCards.filter(c => {
        const p = progress[c.id] || Object.values(progress).find(v => v.en === c.en);
        return !p || p.status !== 'mastered';
      }).length;
    } else {
      // Review mode: Mastered cards
      return selectedCards.filter(c => {
        const p = progress[c.id];
        // Fallback check if ID changed but en matches
        if (p?.status === 'mastered') return true;

        // Search by English name in progress values if ID lookup fails
        const legacyProgress = Object.values(progress).find(v => v.en === c.en);
        return legacyProgress?.status === 'mastered';
      }).length;
    }
  }, [allCards, disabledDrugs, mode, selectedChapters, onlyMaster, progress]);

  const toggleChapter = (chapter) => {
    setSelectedChapters(prev =>
      prev.includes(chapter)
        ? prev.filter(c => c !== chapter)
        : [...prev, chapter]
    );
  };

  const selectAll = () => setSelectedChapters([...chapters]);
  const deselectAll = () => setSelectedChapters([]);

  const handleStart = () => {
    if (selectedChapters.length === 0) return;
    onStart(selectedChapters, isRandom ? 'random' : 'sequential', onlyMaster);
  };

  const config = {
    learning: {
      title: '顺序学习',
      subtitle: '选择章节开始系统学习',
      icon: <PlayCircle size={28} weight="fill" />,
      btnText: '开始学习',
    },
    review: {
      title: '深度复习',
      subtitle: '对已掌握的药物进行强化复习',
      icon: <Brain size={28} weight="fill" />,
      btnText: '开始复习',
    }
  }[mode];

  return (
    <div className="mode-page">
      <div className="ui-panel mode-panel">
        <div className="mode-panel-header">
          <div className="flex items-center gap-3">
            <div className="mode-panel-icon">
              {config.icon}
            </div>
            <div>
              <h2 className="text-xl font-bold">{config.title}</h2>
              <p className="text-slate-600 text-sm">{config.subtitle}</p>
            </div>
          </div>
        </div>

        <div className="mode-panel-body">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800">选择章节</h3>
              <div className="flex gap-2">
                <button onClick={selectAll} className="text-xs px-3 py-1 bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition">全选</button>
                <button onClick={deselectAll} className="text-xs px-3 py-1 bg-slate-50 text-slate-500 rounded-full hover:bg-slate-100 transition">清空</button>
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md p-2 space-y-1">
              {chapters.map(ch => (
                <label
                  key={ch}
                  className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition ${selectedChapters.includes(ch) ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'}`}
                >
                  <input
                    type="checkbox"
                    checked={selectedChapters.includes(ch)}
                    onChange={() => toggleChapter(ch)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium">{ch}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
            <div className="flex flex-wrap items-center gap-3">
              <div className="text-sm">
                <span className="text-slate-500">待处理药物: </span>
                <span className="font-bold text-blue-600">{availableCount}</span>
              </div>
              {mode === 'learning' && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-500">乱序模式</span>
                  <button
                    onClick={() => setIsRandom(!isRandom)}
                    aria-label="乱序模式"
                    aria-pressed={isRandom}
                    className={`w-12 h-6 rounded-full transition-colors relative ${isRandom ? 'bg-blue-600' : 'bg-slate-300'}`}
                  >
                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${isRandom ? 'left-7' : 'left-1'}`} />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyMaster}
                    onChange={(e) => setOnlyMaster(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-bold text-slate-600">只看掌握药</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={onExit} className="ui-button flex-1">返回</button>
            <button
              onClick={handleStart}
              disabled={selectedChapters.length === 0 || availableCount === 0}
              className="ui-button ui-button-primary flex-1"
            >
              {config.btnText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Component: Exam Mode Setup (模拟考试配置) ---
function ExamModeView({ chapters, allCards, disabledDrugs, onStartExam, onExit }) {
  const [selectedChapters, setSelectedChapters] = useState([]);
  const [nameQuestionCount, setNameQuestionCount] = useState(10);
  const [structureQuestionCount, setStructureQuestionCount] = useState(5);
  const [useRealisticMode, setUseRealisticMode] = useState(true);
  const [onlyMaster, setOnlyMaster] = useState(false);

  // 计算可用药物数量
  const availableStats = useMemo(() => {
    const filtered = allCards.filter(c =>
      (selectedChapters.length === 0 || selectedChapters.includes(c.chapter)) &&
      !disabledDrugs.includes(c.id) &&
      (onlyMaster ? c.type === 'master' : true)
    );
    const allCount = filtered.length;
    const masterCount = filtered.filter(c => c.type === 'master').length;
    return { allCount, masterCount };
  }, [allCards, selectedChapters, disabledDrugs, onlyMaster]);

  const toggleChapter = (chapter) => {
    setSelectedChapters(prev =>
      prev.includes(chapter)
        ? prev.filter(c => c !== chapter)
        : [...prev, chapter]
    );
  };

  const selectAll = () => setSelectedChapters([...chapters]);
  const deselectAll = () => setSelectedChapters([]);

  const canStart = selectedChapters.length > 0 &&
    availableStats.allCount >= nameQuestionCount &&
    availableStats.masterCount >= structureQuestionCount;

  const handleStart = () => {
    if (!canStart) return;
    onStartExam({
      selectedChapters,
      nameQuestionCount,
      structureQuestionCount,
      useRealisticMode,
      onlyMaster
    });
  };

  return (
    <div className="mode-page">
      <div className="ui-panel mode-panel">
        {/* Header */}
        <div className="mode-panel-header">
          <div className="flex items-center gap-3">
            <div className="mode-panel-icon">
              <Exam size={28} weight="fill" />
            </div>
            <div>
              <h2 className="text-xl font-bold">模拟考试</h2>
              <p className="text-slate-600 text-sm">选择章节，开始模拟测试</p>
            </div>
          </div>
        </div>

        <div className="mode-panel-body">
          {/* 章节选择 */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800">选择章节</h3>
              <div className="flex gap-2">
                <button onClick={selectAll} className="text-xs px-3 py-1 bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition">全选</button>
                <button onClick={deselectAll} className="text-xs px-3 py-1 bg-slate-50 text-slate-500 rounded-full hover:bg-slate-100 transition">清空</button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-md p-2 space-y-1">
              {chapters.map(ch => (
                <label
                  key={ch}
                  className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition ${selectedChapters.includes(ch) ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50'}`}
                >
                  <input
                    type="checkbox"
                    checked={selectedChapters.includes(ch)}
                    onChange={() => toggleChapter(ch)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm font-medium">{ch}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 题目设置 */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 rounded-md p-4">
              <label htmlFor="name-question-count" className="block text-sm font-bold text-slate-700 mb-2">
                写药名题
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  id="name-question-count"
                  min="1"
                  max="20"
                  value={nameQuestionCount}
                  onChange={(e) => setNameQuestionCount(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))}
                  className="w-16 px-3 py-2 border border-slate-200 rounded-lg text-center font-bold"
                />
                <span className="text-sm text-slate-500">道</span>
              </div>
              <p className="text-xs text-slate-500 mt-2">从掌握+熟悉药抽取</p>
              <p className="text-xs text-blue-500 mt-1">可用: {availableStats.allCount} 个</p>
            </div>

            <div className="bg-slate-50 rounded-md p-4">
              <label htmlFor="structure-question-count" className="block text-sm font-bold text-slate-700 mb-2">
                写结构题
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  id="structure-question-count"
                  min="1"
                  max="10"
                  value={structureQuestionCount}
                  onChange={(e) => setStructureQuestionCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
                  className="w-16 px-3 py-2 border border-slate-200 rounded-lg text-center font-bold"
                />
                <span className="text-sm text-slate-500">道</span>
              </div>
              <p className="text-xs text-slate-500 mt-2">仅从掌握药抽取</p>
              <p className="text-xs text-blue-500 mt-1">可用: {availableStats.masterCount} 个</p>
            </div>
          </div>

          {/* Master Only Toggle */}
          <label className="flex items-center gap-3 p-4 bg-blue-50 rounded-md cursor-pointer border border-blue-100">
            <input
              type="checkbox"
              checked={onlyMaster}
              onChange={(e) => setOnlyMaster(e.target.checked)}
              className="w-5 h-5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
            />
            <div>
              <span className="font-bold text-blue-800">只考掌握药</span>
              <p className="text-xs text-blue-600">写药名题也将只从掌握药中抽取</p>
            </div>
          </label>

          {/* 拟真模式 */}
          <label className="flex items-center gap-3 p-4 bg-amber-50 rounded-md cursor-pointer border border-amber-100">
            <input
              type="checkbox"
              checked={useRealisticMode}
              onChange={(e) => setUseRealisticMode(e.target.checked)}
              className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
            />
            <div>
              <span className="font-bold text-amber-800">启用拟真模式</span>
              <p className="text-xs text-amber-600">黑白图像 + 随机旋转，模拟真实考场</p>
            </div>
          </label>

          {/* 操作按钮 */}
          <div className="flex gap-3">
            <button
              onClick={onExit}
              className="ui-button flex-1"
            >
              返回
            </button>
            <button
              onClick={handleStart}
              disabled={!canStart}
              className="ui-button ui-button-primary flex-1"
            >
              开始考试 ({nameQuestionCount + structureQuestionCount} 题)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Component: Exam Test View (模拟考试执行) ---
function ExamTestView({ allCards, config, getImagePath, getRandomRotation, onExit }) {
  const { selectedChapters, nameQuestionCount, structureQuestionCount, useRealisticMode, onlyMaster } = config;

  // 生成题目
  const { nameQuestions, structureQuestions } = useMemo(() => {
    let pool = allCards.filter(c => selectedChapters.includes(c.chapter));

    if (onlyMaster) {
      pool = pool.filter(c => c.type === 'master');
    }

    // 随机打乱
    const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

    // 写药名题：所有药物
    const namePool = shuffle(pool);
    const nameQs = namePool.slice(0, nameQuestionCount).map(card => ({
      ...card,
      rotation: useRealisticMode ? getRandomRotation() : 0
    }));

    // 写结构题：仅掌握药
    const structurePool = shuffle(pool.filter(c => c.type === 'master'));
    const structureQs = structurePool.slice(0, structureQuestionCount);

    return { nameQuestions: nameQs, structureQuestions: structureQs };
  }, [allCards, selectedChapters, nameQuestionCount, structureQuestionCount, useRealisticMode, getRandomRotation]);

  const [currentPart, setCurrentPart] = useState('name'); // 'name', 'structure', 'result'
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({
    name: Array(nameQuestionCount).fill(''),
    structure: Array(structureQuestionCount).fill(false) // 是否已完成
  });
  const [showAnswer, setShowAnswer] = useState(false);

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
        // 进入结果页
        setCurrentPart('result');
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

  // 结果页
  if (currentPart === 'result') {
    return (
      <div className="mode-page">
        <div className="max-w-4xl mx-auto">
          <div className="ui-panel overflow-hidden">
            <div className="mode-panel-header text-center">
              <CheckCircle size={48} weight="fill" className="mx-auto mb-2" />
              <h2 className="text-2xl font-bold">考试完成</h2>
              <p className="text-slate-600">共 {totalQuestions} 道题，请对照答案自评</p>
            </div>

            <div className="p-6 space-y-8">
              {/* Part 1: 写药名题 */}
              <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <span className="w-8 h-8 bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center text-sm font-bold">1</span>
                  写出下列药物的名称（通用名，中文）
                </h3>
                <div className="space-y-3">
                  {nameQuestions.map((q, idx) => (
                    <div key={q.id} className="flex items-center gap-4 p-3 bg-slate-50 rounded-md">
                      <span className="text-sm text-slate-500 w-6">{idx + 1}.</span>
                      <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center border border-slate-200 flex-shrink-0">
                        <img
                          src={useRealisticMode ? getImagePath(q.image, q.rotation) : q.image}
                          alt=""
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="flex-1">
                        <div className="text-xs text-slate-500 mb-1">你的答案:</div>
                        <div className={`font-medium ${!userAnswers.name[idx] ? 'text-slate-500 italic' : 'text-slate-700'}`}>
                          {userAnswers.name[idx] || '(未作答)'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-emerald-500 mb-1">正确答案:</div>
                        <div className="font-bold text-emerald-700">{q.cn}</div>
                        <div className="text-xs text-slate-500">{q.en}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Part 2: 写结构题 */}
              <div>
                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                  <span className="w-8 h-8 bg-purple-100 text-purple-600 rounded-lg flex items-center justify-center text-sm font-bold">2</span>
                  写出下列药物的化学结构式
                </h3>
                <div className="space-y-3">
                  {structureQuestions.map((q, idx) => (
                    <div key={q.id} className="flex items-start gap-4 p-4 bg-slate-50 rounded-md">
                      <span className="text-sm text-slate-500 w-6 pt-1">{idx + 1}.</span>
                      <div className="flex-1">
                        <div className="font-bold text-slate-800">{q.cn}</div>
                        <div className="text-sm text-slate-500 mb-3">{q.en}</div>
                        <div className="text-xs text-slate-500 mb-2">正确结构:</div>
                        <div className="bg-white rounded-lg p-3 border border-slate-200 inline-block">
                          <img src={q.image} alt="" className="max-h-32 object-contain" />
                        </div>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-bold ${userAnswers.structure[idx] ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'}`}>
                        {userAnswers.structure[idx] ? '已作答' : '跳过'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={onExit}
                className="ui-button ui-button-primary w-full"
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
    <div className="mode-view flex flex-col">
      {/* Header */}
      <header className="mode-view-header p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button onClick={onExit} className="workspace-tool-button" aria-label="退出考试">
            <CaretLeft size={24} weight="bold" />
          </button>
          <div className="text-center">
            <div className="text-sm text-slate-500">
              {currentPart === 'name' ? '第一部分：写药名' : '第二部分：写结构'}
            </div>
            <div className="font-bold text-slate-800">
              {overallIndex + 1} / {totalQuestions}
            </div>
          </div>
          <div className="w-6"></div>
        </div>
        {/* Progress bar */}
        <div className="max-w-4xl mx-auto mt-3">
          <div className="bg-slate-200 h-2 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${((overallIndex + 1) / totalQuestions) * 100}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="ui-panel max-w-2xl w-full overflow-hidden">
          {currentPart === 'name' ? (
            // 写药名题
            <div className="p-6">
              <div className="text-center mb-6">
                <span className="inline-block px-3 py-1 bg-rose-100 text-rose-700 rounded-full text-sm font-bold">
                  写出药名（通用名，中文）
                </span>
              </div>

              <div className="bg-slate-50 rounded-lg p-6 mb-6 flex items-center justify-center min-h-[250px]">
                <img
                  src={useRealisticMode ? getImagePath(currentQuestion.image, currentQuestion.rotation) : currentQuestion.image}
                  alt="Drug Structure"
                  className="max-w-full max-h-[220px] object-contain"
                />
              </div>

              <div className="space-y-4">
                <input
                  type="text"
                  aria-label="药物中文名"
                  value={userAnswers.name[currentIndex]}
                  onChange={(e) => handleNameAnswer(e.target.value)}
                  placeholder="请输入药物中文名..."
                  className="w-full px-4 py-3 border-2 border-slate-200 rounded-md text-lg font-medium focus:border-blue-500 focus:outline-none transition"
                />

                {showAnswer && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-md p-4">
                    <div className="text-sm text-emerald-600 mb-1">正确答案:</div>
                    <div className="font-bold text-emerald-800 text-lg">{currentQuestion.cn}</div>
                    <div className="text-sm text-emerald-600">{currentQuestion.en}</div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            // 写结构题
            <div className="p-6">
              <div className="text-center mb-6">
                <span className="inline-block px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-bold">
                  写出化学结构式
                </span>
              </div>

              <div className="text-center mb-6">
                <h2 className="text-3xl font-bold text-slate-800">{currentQuestion.cn}</h2>
                <p className="text-slate-500 text-lg mt-1">{currentQuestion.en}</p>
              </div>

              <div className="bg-slate-50 rounded-lg p-6 mb-6 min-h-[200px] flex flex-col items-center justify-center border-2 border-dashed border-slate-200">
                {showAnswer ? (
                  <img src={currentQuestion.image} alt="" className="max-h-[180px] object-contain" />
                ) : (
                  <div className="text-center text-slate-500">
                    <p className="mb-2">请在纸上写出该药物的化学结构式</p>
                    <p className="text-sm">完成后点击"已完成"或点击"查看答案"对照</p>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <button
                  onClick={toggleStructureDone}
                  className={`flex-1 py-3 rounded-md font-bold transition ${userAnswers.structure[currentIndex]
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {userAnswers.structure[currentIndex] ? '✓ 已完成' : '标记已完成'}
                </button>
                <button
                  onClick={() => setShowAnswer(!showAnswer)}
                  className="flex-1 py-3 rounded-md bg-blue-100 text-blue-700 font-bold hover:bg-blue-200 transition"
                >
                  {showAnswer ? '隐藏答案' : '查看答案'}
                </button>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="px-6 pb-6 flex gap-3">
            <button
              onClick={handlePrev}
              disabled={currentPart === 'name' && currentIndex === 0}
              className="flex-1 py-3 rounded-md border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CaretLeft className="inline mr-1" /> 上一题
            </button>
            <button
              onClick={handleNext}
              className="ui-button ui-button-primary flex-1"
            >
              {currentPart === 'structure' && currentIndex === structureQuestions.length - 1
                ? '完成考试'
                : '下一题'} <CaretRight className="inline ml-1" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

// --- Component: Catalog View (分章节目录) ---

function CatalogView({ allCards, chapters, progress, disabledDrugs, onToggleDrug, initialChapter, initialCardId }) {
  const [selectedChapter, setSelectedChapter] = useState(initialChapter);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCardId, setSelectedCardId] = useState(initialCardId);
  const selectedCard = allCards.find(card => card.id === selectedCardId);
  const disabled = useMemo(() => new Set(disabledDrugs), [disabledDrugs]);
  const query = searchQuery.trim().toLowerCase();
  const filteredCards = allCards.filter(card => (
    (selectedChapter === 'all' || card.chapter === selectedChapter) &&
    (card.cn.toLowerCase().includes(query) || card.en.toLowerCase().includes(query))
  ));

  const highlight = (name) => {
    const start = query ? name.toLowerCase().indexOf(query) : -1;
    if (start < 0) return name;
    const end = start + query.length;
    return <>{name.slice(0, start)}<mark>{name.slice(start, end)}</mark>{name.slice(end)}</>;
  };

  const getCardStatus = ({ id }) => {
    if (disabled.has(id)) return { label: '已禁用', status: 'excluded' };
    if (progress[id]?.status === 'mastered') return { label: '已掌握', status: 'mastered' };
    if (progress[id]?.learningStage > 0) return { label: '学习中', status: 'learning' };
    return { label: '待学习', status: 'unseen' };
  };

  const renderStatus = (card) => {
    const { label, status } = getCardStatus(card);
    return <span className="catalog-status"><i className={`progress-dot is-${status}`} />{label}</span>;
  };

  return (
    <main className="catalog">
      <header className="dashboard-header">
        <div><h1>药物目录</h1><p>按章节查找药物、结构图与考点</p></div>
      </header>
      <section className="ui-panel catalog-panel" aria-label="药物列表">
        <div className="catalog-toolbar">
          <label className="catalog-chapter">
            <span>章节</span>
            <select value={selectedChapter} onChange={event => setSelectedChapter(event.target.value)}>
              <option value="all">全部章节</option>
              {chapters.map(chapter => <option key={chapter} value={chapter}>{chapter}</option>)}
            </select>
          </label>
          <div className="catalog-search">
            <MagnifyingGlass size={18} aria-hidden="true" />
            <input type="search" aria-label="搜索药物" placeholder="搜索中文名或英文名" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
            {searchQuery && (
              <button type="button" className="workspace-tool-button" onClick={() => setSearchQuery('')} aria-label="清除搜索"><X size={16} /></button>
            )}
          </div>
          <p className="catalog-count" role="status">共 {filteredCards.length} 种药物</p>
        </div>
        {filteredCards.length ? (
          <table className="catalog-table">
            <thead><tr>
              <th scope="col">药物</th><th scope="col" className="catalog-optional">章节</th>
              <th scope="col" className="catalog-optional">要求</th><th scope="col">进度</th><th scope="col">纳入学习</th>
            </tr></thead>
            <tbody>
              {filteredCards.map(card => (
                <tr key={card.id}>
                  <td>
                    <button type="button" className="catalog-entry" onClick={() => setSelectedCardId(card.id)}>
                      <img src={card.image} alt="" loading="lazy" />
                      <span><strong>{highlight(card.cn)}</strong><small>{highlight(card.en)}</small></span>
                    </button>
                  </td>
                  <td className="catalog-optional">{card.chapter.split(' ')[0]}</td>
                  <td className="catalog-optional">{card.type === 'master' ? '默写' : '识图'}</td>
                  <td>{renderStatus(card)}</td>
                  <td>
                    <label className="settings-switch catalog-switch">
                      <input type="checkbox" role="switch" aria-label={`将${card.cn}纳入学习`} checked={!disabled.has(card.id)} onChange={() => onToggleDrug(card.id)} />
                      <span aria-hidden="true" />
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="catalog-empty"><MagnifyingGlass size={28} /><p>未找到匹配的药物</p></div>
        )}
      </section>

      {selectedCard && (
        <Dialog labelledBy="catalog-detail-heading" onClose={() => setSelectedCardId(null)} size="workspace-dialog-wide">
          <header className="dialog-header catalog-detail-header">
            <div>
              <h2 id="catalog-detail-heading">{selectedCard.cn}</h2>
              <p>{selectedCard.en}</p>
            </div>
            <button type="button" className="workspace-tool-button" aria-label="关闭药物详情" onClick={() => setSelectedCardId(null)}><X size={20} /></button>
          </header>
          <div className="catalog-detail">
            <div className="catalog-detail-image"><img src={selectedCard.image} alt={`${selectedCard.cn}的分子结构`} /></div>
            <div>
              <div className="catalog-detail-meta">
                <span>{selectedCard.chapter}</span>
                <span>{selectedCard.type === 'master' ? '默写' : '识图'}</span>
                {renderStatus(selectedCard)}
              </div>
              <h3><BookOpen size={18} /> 考点精要</h3>
              <ul>
                {(KEY_POINTS_DB[selectedCard.en] || KEY_POINTS_DB[selectedCard.cn] || [
                  selectedCard.type === 'master' ? '【掌握】结构、理化性质、体内代谢及临床用途' : '【熟悉】结构特点及临床用途',
                  '【提示】请参考教材详细内容',
                ]).map((point, index) => <li key={index}>{point}</li>)}
              </ul>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function getMonochromeImagePath(imagePath, rotation = 0) {
  if (!imagePath) return imagePath;
  const monochrome = imagePath.replace(/\/assets\/(images(?:_non_med)?)\//, '/assets/$1_mono/');
  return rotation && monochrome !== imagePath
    ? monochrome.replace('.svg', `_r${rotation}.svg`)
    : monochrome;
}

// --- Component: Main App ---
function App() {
  // Major State
  const [currentMajor, setCurrentMajor] = useState(() => {
    try {
      const saved = localStorage.getItem('drug_cards_major');
      return saved || 'med';
    } catch (e) { return 'med'; }
  });

  useEffect(() => {
    localStorage.setItem('drug_cards_major', currentMajor);
  }, [currentMajor]);

  // Realistic Mode State (拟真考试模式)
  const [realisticMode, setRealisticMode] = useState(() => {
    try {
      return localStorage.getItem('drug_cards_realistic') === 'true';
    } catch (e) { return false; }
  });

  useEffect(() => {
    localStorage.setItem('drug_cards_realistic', realisticMode.toString());
  }, [realisticMode]);

  // Enable Breaks State
  const [enableBreaks, setEnableBreaks] = useState(() => {
    try {
      const saved = localStorage.getItem('enable_breaks');
      return saved !== null ? JSON.parse(saved) : true;
    } catch (e) { return true; }
  });

  useEffect(() => {
    localStorage.setItem('enable_breaks', JSON.stringify(enableBreaks));
  }, [enableBreaks]);

  const getImagePath = useCallback((imagePath, rotation) => (
    realisticMode ? getMonochromeImagePath(imagePath, rotation) : imagePath
  ), [realisticMode]);

  // Helper: Get random rotation angle for realistic mode (0, 90, 180, 270)
  const getRandomRotation = useCallback(() => {
    const rotations = [0, 90, 180, 270];
    return rotations[Math.floor(Math.random() * rotations.length)];
  }, []);

  // Data State
  const allCards = useMemo(() => {
    return currentMajor === 'med' ? cardData : nonMedData;
  }, [currentMajor]);

  const chapters = useMemo(() => [...new Set(allCards.map(d => d.chapter))], [allCards]);

  // View State: 'home', 'learning', 'review', 'card', 'exam', 'exam-test', 'catalog'
  const [currentView, setCurrentView] = useState('home');
  const [catalogEntry, setCatalogEntry] = useState({ chapter: 'all', cardId: null });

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
  const [showEditor, setShowEditor] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [showKeyPoints, setShowKeyPoints] = useState(false);

  // Editor/Verification State
  const [userSmiles, setUserSmiles] = useState("");
  const [verificationResult, setVerificationResult] = useState(null);
  const jsmeRef = useRef(null);
  const showTimerRef = useRef(null);

  // Data Management State
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Progress Persistence
  const [progress, setProgress] = useState(() => {
    try {
      const saved = localStorage.getItem('drug_cards_progress');
      return saved ? JSON.parse(saved) : {};
    } catch (e) { return {}; }
  });

  useEffect(() => {
    localStorage.setItem('drug_cards_progress', JSON.stringify(progress));
  }, [progress]);

  // Data Migration: Heal old IDs from earlier versions (e.g. non-medical chapter prefix changes)
  useEffect(() => {
    if (Object.keys(progress).length === 0 || allCards.length === 0) return;

    let hasChanges = false;
    const newProgress = { ...progress };

    allCards.forEach(card => {
      // If current card ID has no progress, attempt to recover by English name
      if (!newProgress[card.id]) {
        // Look for any existing key that ends with the same English name
        const oldId = Object.keys(newProgress).find(id => id.endsWith(`-${card.en}`));
        if (oldId) {
          newProgress[card.id] = { ...newProgress[oldId] };
          hasChanges = true;
        }
      }
    });

    if (hasChanges) {
      setProgress(newProgress);
    }
  }, [allCards]);


  const resetCardState = useCallback(() => {
    setIsFlipped(false);
    setUserSmiles("");
    setVerificationResult(null);
    setShowKeyPoints(false);
    setShowEditor(false);
    jsmeRef.current = null;
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    // Only verify editor is needed in 'card' mode
    if (currentView === 'card') {
      showTimerRef.current = setTimeout(() => setShowEditor(true), 100);
    }
  }, [currentView]);

  // Disabled Drugs State (Toggle Feature)
  const [disabledDrugs, setDisabledDrugs] = useState(() => {
    try {
      const saved = localStorage.getItem('drug_cards_disabled');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });

  useEffect(() => {
    localStorage.setItem('drug_cards_disabled', JSON.stringify(disabledDrugs));
  }, [disabledDrugs]);

  // Regenerate the classic deck when its filters change.
  useEffect(() => {
    if (currentView !== 'card') return;
    let cards = allCards.filter(card => !disabledDrugs.includes(card.id));
    if (selectedChapter !== "all") {
      cards = cards.filter(c => c.chapter === selectedChapter);
    }
    if (studyMode !== "mix") {
      cards = cards.filter(c => c.type === studyMode);
    }
    if (reviewWeakness) {
      const weakCards = cards.filter(c => progress[c.id]?.status === 'unknown' || progress[c.id] === 'unknown');
      cards = weakCards.length > 0 ? weakCards : [];
    }

    if (cards.length > 0) {
      const shuffled = [...cards].sort(() => Math.random() - 0.5);
      setFilteredCards(shuffled);
      setCurrentIndex(0);
      resetCardState();
    } else {
      setFilteredCards([]);
    }
  }, [currentView, allCards, disabledDrugs, selectedChapter, studyMode, reviewWeakness, progress, resetCardState]);

  const currentCard = filteredCards[currentIndex];

  const handleNext = useCallback(() => {
    if (!filteredCards.length) return;
    setIsTransitioning(true);
    // ...
    // Note: This handleNext is specifically for "Card Mode" (Classic)
    // We should ensure we don't mix logic.
    setTimeout(() => {
      if (currentIndex < filteredCards.length - 1) {
        setCurrentIndex(prev => prev + 1);
        resetCardState();
      } else {
        alert("🎉 本轮复习完成！卡片将重新洗牌。");
        setFilteredCards(prev => [...prev].sort(() => Math.random() - 0.5));
        setCurrentIndex(0);
        resetCardState();
      }
      setIsTransitioning(false);
    }, 300);
  }, [filteredCards.length, currentIndex, resetCardState]);

  const markResult = useCallback((status) => {
    if (!currentCard) return;
    // Classic mode update: simple unknown/known
    updateProgress(currentCard.id, { status });
    handleNext();
  }, [currentCard, handleNext]);

  // Unified Progress Updater
  const updateProgress = (id, updates) => {
    setProgress(prev => ({
      ...prev,
      [id]: {
        ...(prev[id] || {}), // preserve existing
        ...updates,
        lastReviewed: Date.now()
      }
    }));
  };

  const summary = useMemo(() => {
    const chapterTotals = new Map(chapters.map(chapter => [chapter, { chapter, total: 0, enabled: 0, mastered: 0 }]));
    const excludedIds = new Set(disabledDrugs);
    let unseen = 0;
    let inProgress = 0;
    let mastered = 0;
    let excluded = 0;
    for (const card of allCards) {
      const chapter = chapterTotals.get(card.chapter);
      chapter.total++;
      if (excludedIds.has(card.id)) {
        excluded++;
        continue;
      }
      chapter.enabled++;
      const record = progress[card.id];
      if (record?.status === 'mastered') {
        mastered++;
        chapter.mastered++;
      } else if (record?.learningStage > 0) {
        inProgress++;
      } else {
        unseen++;
      }
    }
    return { total: allCards.length, unseen, inProgress, mastered, excluded, chapters: [...chapterTotals.values()] };
  }, [allCards, chapters, disabledDrugs, progress]);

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
        realisticMode,
        enableBreaks,
      };
    }

    if (type === 'all' || type === 'progress') {
      backupData.progress = progress;
    }

    const data = {
      version: "1.0",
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

  const handleImportData = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        if (!json.data) throw new Error("无效的备份文件格式");

        // Generate confirmation message based on content
        const hasProgress = !!json.data.progress;
        const hasSettings = !!json.data.disabledDrugs || !!json.data.preferences;

        let msg = "确定要导入该文件吗？\n";
        if (hasProgress) msg += "⚠️ 注意：当前【学习进度】将被覆盖！\n";
        if (hasSettings) msg += "⚠️ 注意：当前【偏好设置/禁用列表】将被覆盖！\n";
        msg += "此操作不可撤销！";

        // Confirm before overwrite
        if (window.confirm(msg)) {
          if (json.data.disabledDrugs && Array.isArray(json.data.disabledDrugs)) {
            setDisabledDrugs(json.data.disabledDrugs);
          }
          if (json.data.progress && typeof json.data.progress === 'object') {
            setProgress(json.data.progress);
          }
          // Optional: Restore preferences
          if (json.data.preferences) {
            if (json.data.preferences.currentMajor) setCurrentMajor(json.data.preferences.currentMajor);
            if (json.data.preferences.realisticMode !== undefined) setRealisticMode(json.data.preferences.realisticMode);
            if (json.data.preferences.enableBreaks !== undefined) setEnableBreaks(json.data.preferences.enableBreaks);
          }

          let successMsg = "✅ 数据恢复成功！\n";
          if (hasProgress) successMsg += "- 学习进度已更新\n";
          if (hasSettings) successMsg += "- 偏好设置已更新";
          alert(successMsg);
          setShowSettingsModal(false);
        }
      } catch (err) {
        console.error(err);
        alert("❌ 导入失败：文件格式错误或已损坏");
      }
    };
    reader.readAsText(file);
    // Reset input
    e.target.value = null;
  };

  // Session Configuration for Continuous Learning
  const [sessionConfig, setSessionConfig] = useState(null);

  // View Switching Logic which prepares cards
  const enterMode = (mode, orderMode = 'sequential', chapterInput = 'all', onlyMaster = false) => {
    // Save Config for Continuous Fetching
    const chaptersToUse = Array.isArray(chapterInput) ? chapterInput : [chapterInput];
    setSessionConfig({ mode, orderMode, chapters: chaptersToUse, onlyMaster });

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
      // Filter: Mastered
      cards = baseCards.filter(c => progress[c.id]?.status === 'mastered');
      // Inject review temp stage (if exists)
      cards = cards.map(c => ({
        ...c,
        learningStage: 3,
        reviewTempStage: (progress[c.id]?.reviewTempStage)
      }));

      // Sort: Prioritize those with reviewTempStage (in-progress re-learning)
      cards.sort((a, b) => {
        const aHas = a.reviewTempStage != null;
        const bHas = b.reviewTempStage != null;
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        return Math.random() - 0.5;
      });

      // For normal review items, set tempStage to 'check' (special stage for Deep Review init)
      cards = cards.map(c => c.reviewTempStage == null ? { ...c, reviewTempStage: 'check' } : c);

    } else if (mode === 'card') {
      // Classic Mode handled by separate effect
    } else if (mode === 'exam' || mode === 'learning-setup' || mode === 'review-setup') {
      setCurrentView(mode);
      return;
    } else if (mode === 'catalog') {
      setCurrentView(mode);
      return;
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
      return generateLearningBatch(baseCards, progress, sessionConfig.orderMode, 15);
    }

    return [];
  }, [allCards, disabledDrugs, progress, sessionConfig]);

  // Classic cards have their own keyboard controls.
  useEffect(() => {
    if (currentView !== 'card') return;
    const handleKeyDown = (e) => {
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable]')) return;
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
  }, [currentView, isFlipped, markResult]);

  // --- 使用JSME内置的InChI功能进行离线验证 ---
  // InChI是标准化的分子标识符，同一分子会生成相同的InChI
  const computeInchiFromSmiles = async (smiles, timeout = 5000) => {
    return new Promise((resolve) => {
      // 设置超时
      const timer = setTimeout(() => {
        console.warn('InChI计算超时');
        resolve(null);
      }, timeout);

      if (!window.JSApplet) {
        console.warn('JSApplet未定义');
        clearTimeout(timer);
        resolve(null);
        return;
      }

      if (!window.JSApplet.Inchi) {
        console.warn('JSME InChI模块未加载，尝试加载...');
        // InChI模块可能需要单独加载
        clearTimeout(timer);
        resolve(null);
        return;
      }

      try {
        // JSME的InChI计算是异步的
        window.JSApplet.Inchi.computeInchi(smiles, (inchi) => {
          clearTimeout(timer);
          console.log('InChI计算结果:', inchi);
          resolve(inchi || null);
        });
      } catch (e) {
        console.warn('InChI计算异常:', e);
        clearTimeout(timer);
        resolve(null);
        return; // Fixed: returned early
      }
    });
  };

  // 对SMILES进行排序规范化（简单的离线规范化）
  const sortSmiles = (smiles) => {
    if (!smiles) return '';
    // 移除立体化学标记
    let s = smiles.replace(/@+/g, '').replace(/[\/\\]/g, '');
    // 分割成片段，排序后重组
    const fragments = s.split('.');
    return fragments.map(f => f.toUpperCase()).sort().join('.');
  };

  // 从SMILES提取精确的分子式（用于比较）
  const extractMolecularFormula = (smiles) => {
    if (!smiles) return {};
    const counts = { C: 0, H: 0, N: 0, O: 0, S: 0, F: 0, Cl: 0, Br: 0, I: 0, P: 0 };

    // 移除立体化学标记和电荷
    let s = smiles.replace(/@+/g, '').replace(/[\/\\]/g, '');

    // 计算双键和环的数量（会影响氢原子数）
    let doubleBonds = (s.match(/=/g) || []).length;
    let tripleBonds = (s.match(/#/g) || []).length;
    let rings = 0;
    for (let i = 1; i <= 9; i++) {
      const ringMatches = s.match(new RegExp(i.toString(), 'g')) || [];
      rings += Math.floor(ringMatches.length / 2);
    }

    // 计算各原子数量
    // 处理 Cl 和 Br（两个字符的原子）
    const clMatches = s.match(/Cl/gi) || [];
    counts.Cl = clMatches.length;
    s = s.replace(/Cl/gi, '');

    const brMatches = s.match(/Br/gi) || [];
    counts.Br = brMatches.length;
    s = s.replace(/Br/gi, '');

    // 单字符原子
    counts.C = (s.match(/c/gi) || []).length;
    counts.N = (s.match(/n/gi) || []).length;
    counts.O = (s.match(/o/gi) || []).length;
    counts.S = (s.match(/s/gi) || []).length;
    counts.F = (s.match(/F/gi) || []).length;
    counts.I = (s.match(/I/gi) || []).length;
    counts.P = (s.match(/P/gi) || []).length;

    // 计算氢原子数（根据价态规则）
    // 简化计算：不精确计算H，只比较重原子

    return counts;
  };

  // 比较两个分子式是否相同
  const compareMolecularFormulas = (formula1, formula2) => {
    const atoms = ['C', 'N', 'O', 'S', 'F', 'Cl', 'Br', 'I', 'P'];
    for (const atom of atoms) {
      if ((formula1[atom] || 0) !== (formula2[atom] || 0)) {
        return false;
      }
    }
    return true;
  };

  // --- Offline Verification Logic ---
  const verifyStructureWithSmiles = async (smiles) => {
    if (!currentCard || !smiles) {
      return;
    }
    setUserSmiles(smiles);
    setVerificationResult("loading");

    const target = currentCard.smiles;

    if (!target) {
      setVerificationResult("error");
      console.warn("No target SMILES found for this card");
      return;
    }

    const userS = smiles.trim();
    const targetS = target.trim();

    console.log('=== SMILES验证开始 ===');
    console.log('用户输入:', userS);
    console.log('目标答案:', targetS);

    // 统一的成功处理函数：显示"正确"提示后自动跳转下一张
    const handleSuccess = (methodName) => {
      console.log(`✓ ${methodName}匹配成功`);
      setVerificationResult("correct");

      // 1.2秒后自动标记为"认识"并切换到下一张
      setTimeout(() => {
        markResult('known');
      }, 1200);
    };

    // 1. 精确匹配
    if (userS === targetS) {
      handleSuccess('精确');
      return;
    }

    // 2. 忽略大小写和立体化学后比较
    const userNorm = sortSmiles(userS);
    const targetNorm = sortSmiles(targetS);
    console.log('规范化后 - 用户:', userNorm);
    console.log('规范化后 - 目标:', targetNorm);

    if (userNorm === targetNorm) {
      handleSuccess('规范化');
      return;
    }

    // 3. 比较分子式（处理芳香环格式差异）
    const userFormula = extractMolecularFormula(userS);
    const targetFormula = extractMolecularFormula(targetS);
    console.log('分子式 - 用户:', JSON.stringify(userFormula));
    console.log('分子式 - 目标:', JSON.stringify(targetFormula));

    if (compareMolecularFormulas(userFormula, targetFormula)) {
      handleSuccess('分子式');
      return;
    }

    // 3. 尝试InChI比较
    console.log('尝试InChI比较...');
    try {
      const [userInchi, targetInchi] = await Promise.all([
        computeInchiFromSmiles(userS),
        computeInchiFromSmiles(targetS)
      ]);

      console.log('用户InChI:', userInchi);
      console.log('目标InChI:', targetInchi);

      if (userInchi && targetInchi) {
        // 比较InChI核心部分（忽略立体化学层）
        const extractCore = (inchi) => {
          if (!inchi) return '';
          const parts = inchi.split('/');
          return parts.slice(0, 4).join('/');
        };

        const userCore = extractCore(userInchi);
        const targetCore = extractCore(targetInchi);
        console.log('InChI核心 - 用户:', userCore);
        console.log('InChI核心 - 目标:', targetCore);

        if (userCore === targetCore) {
          handleSuccess('InChI');
          return;
        }
      } else {
        console.warn('InChI计算失败或模块不可用');
      }
    } catch (e) {
      console.error('InChI比较出错:', e);
    }

    // 所有方法都失败，判定为错误
    console.log('✗ 所有比较方法都未能匹配');
    setVerificationResult("incorrect");
  };

  const handleCheckDrawing = () => {
    const applet = jsmeRef.current;
    if (!applet) return;
    verifyStructureWithSmiles(applet.smiles());
  };

  const openCatalog = (chapter = 'all', cardId = null) => {
    setCatalogEntry({ chapter, cardId });
    setCurrentView('catalog');
  };

  const navigate = (view) => {
    if (view === currentView || (view === 'exam' && currentView === 'exam-test') ||
        (view === 'learning-setup' && currentView === 'learning') ||
        (view === 'review-setup' && currentView === 'review')) return;
    if (view === 'home') {
      setCurrentView('home');
    } else if (view === 'catalog') {
      openCatalog();
    } else {
      enterMode(view);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [currentView]);

  const renderView = () => {
    if (currentView === 'home') {
      return (
        <StudyDashboard
          allCards={allCards}
          summary={summary}
          currentMajor={currentMajor}
          onNavigate={navigate}
          onOpenCatalog={openCatalog}
        />
      );
    }

    if (currentView === 'exam') {
      return (
        <ExamModeView
          chapters={chapters}
          allCards={allCards}
          disabledDrugs={disabledDrugs}
          onStartExam={(config) => {
            setExamConfig(config);
            setCurrentView('exam-test');
          }}
          onExit={() => setCurrentView('home')}
        />
      );
    }

    if (currentView === 'exam-test' && examConfig) {
      return (
        <ExamTestView
          allCards={allCards.filter(c => !disabledDrugs.includes(c.id))}
          config={examConfig}
          getImagePath={getMonochromeImagePath}
          getRandomRotation={getRandomRotation}
          onExit={() => {
            setExamConfig(null);
            setCurrentView('home');
          }}
        />
      );
    }

    if (currentView === 'learning-setup') {
      return (
        <ModeSetupView
          mode="learning"
          chapters={chapters}
          allCards={allCards}
          disabledDrugs={disabledDrugs}
          onStart={(selected, order, onlyMaster) => enterMode('learning', order, selected, onlyMaster)}
          onExit={() => setCurrentView('home')}
          progress={progress}
        />
      );
    }

    if (currentView === 'review-setup') {
      return (
        <ModeSetupView
          mode="review"
          chapters={chapters}
          allCards={allCards}
          disabledDrugs={disabledDrugs}
          onStart={(selected, orderMode, onlyMaster) => enterMode('review', 'sequential', selected, onlyMaster)}
          onExit={() => setCurrentView('home')}
          progress={progress}
        />
      );
    }

    if (currentView === 'catalog') {
      return (
        <CatalogView
          allCards={allCards}
          chapters={chapters}
          progress={progress}
          disabledDrugs={disabledDrugs}
          onToggleDrug={toggleDrug}
          initialChapter={catalogEntry.chapter}
          initialCardId={catalogEntry.cardId}
        />
      );
    }

    if (!filteredCards.length) {
      return (
        <div className="mode-page text-center">
          <div className="ui-panel p-8 max-w-md w-full">
            <Flask size={64} weight="fill" className="text-blue-300 mb-4 mx-auto" />
            <h2 className="text-2xl font-bold text-slate-800 mb-2">暂无卡片</h2>
            <p className="text-slate-500 mb-6">
              {reviewWeakness
                ? "太棒了！您目前没有标记为“不认识”的错题。"
                : "当前筛选条件下没有找到卡片，请尝试调整章节或模式。"}
            </p>
            <button
              onClick={() => { setReviewWeakness(false); setSelectedChapter("all"); }}
              className="ui-button ui-button-primary"
            >
              重置所有筛选
            </button>
          </div>
        </div>
      );
    }

    if (currentView === 'learning') {
      return (
        <div className="mode-view">
          <header className="mode-view-header px-4 py-2 flex items-center justify-between">
            <button onClick={() => setCurrentView('home')} className="workspace-tool-button" aria-label="返回学习总览"><CaretLeft size={24} /></button>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-slate-700">顺序学习</h1>
              {realisticMode && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold">拟真</span>}
            </div>
            <div className="w-10"></div>
          </header>
          <div className="learning-session">
            <LearningFlow
              cards={filteredCards}
              updateProgress={updateProgress}
              onExit={() => setCurrentView('home')}
              getImagePath={getImagePath}
              realisticMode={realisticMode}
              enableBreaks={enableBreaks}
              onFetchMore={handleFetchMore}
            />
          </div>
        </div>
      );
    }

    if (currentView === 'review') {
      return (
        <div className="mode-view">
          <header className="mode-view-header px-4 py-2 flex items-center justify-between">
            <button onClick={() => setCurrentView('home')} className="workspace-tool-button" aria-label="返回学习总览"><CaretLeft size={24} /></button>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-slate-700">深度复习</h1>
              {realisticMode && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold">拟真</span>}
            </div>
            <div className="w-10"></div>
          </header>
          <div className="learning-session">
            <LearningFlow
              cards={filteredCards}
              initialReviewMode={true}
              updateProgress={updateProgress}
              onExit={() => setCurrentView('home')}
              getImagePath={getImagePath}
              realisticMode={realisticMode}
              enableBreaks={enableBreaks}
            // Review mode currently doesn't support infinite fetch as it loads all due cards at once.
            // But we pass it just in case we want to support it later or if logic changes.
            />
          </div>
        </div>
      );
    }

    // Fallback to Classic 'card' view (existing UI)
    if (!currentCard) return <div className="mode-page text-blue-600">加载中...</div>;

    const progressPercent = ((currentIndex + 1) / filteredCards.length) * 100;

    const keyPoints = currentCard ? (KEY_POINTS_DB[currentCard.en] || KEY_POINTS_DB[currentCard.cn] || [
      currentCard.type === 'master' ? "【掌握】结构、理化性质、体内代谢及临床用途" : "【熟悉】结构特点及临床用途"
    ]) : [];

    return (
      <div className="mode-view flex flex-col">


        {/* Header */}
        <header className="mode-view-header">
          <div className="max-w-5xl mx-auto px-4 py-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentView('home')}
                  className="workspace-tool-button"
                  aria-label="返回学习总览"
                >
                  <CaretLeft weight="bold" />
                </button>
                <h1 className="text-lg font-bold text-slate-800">经典模式</h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="章节"
                  value={selectedChapter}
                  onChange={(e) => setSelectedChapter(e.target.value)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-blue-500/50 transition cursor-pointer appearance-none border-none min-w-[120px]"
                >
                  <option value="all">全书章节</option>
                  {chapters.map(ch => <option key={ch} value={ch}>{ch.split(" ")[0]}</option>)}
                </select>

                <select
                  aria-label="卡片模式"
                  value={studyMode}
                  onChange={(e) => setStudyMode(e.target.value)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-blue-500/50 transition cursor-pointer border-none"
                >
                  <option value="mix">混合</option>
                  <option value="familiarize">识图</option>
                  <option value="master">默写</option>
                </select>

                <button
                  aria-pressed={reviewWeakness}
                  onClick={() => setReviewWeakness(!reviewWeakness)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition whitespace-nowrap ${reviewWeakness ? 'bg-amber-100 text-amber-700 ring-2 ring-amber-200' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  <WarningCircle weight="fill" /> 只看错题
                </button>
              </div>
            </div>
            <div className="w-full bg-slate-200 h-1 mt-3 rounded-full overflow-hidden">
              <div className="bg-blue-500 h-full transition-all duration-500 ease-out" style={{ width: `${progressPercent}%` }}></div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-grow flex flex-col items-center justify-center p-4 md:p-6 w-full mx-auto max-w-[1600px] transition-all duration-500">
          <div className={`w-full flex flex-col lg:flex-row items-center ${showKeyPoints ? 'lg:items-start' : 'justify-center'} gap-6 transition-all duration-500 ${showKeyPoints ? 'max-w-full' : 'max-w-6xl mx-auto'}`}>

            {/* Card Container */}
            <div className={`relative w-full ${showKeyPoints ? 'lg:flex-1' : 'max-w-3xl'} classic-card perspective-1000 ${isTransitioning ? 'opacity-0 scale-95' : 'opacity-100 scale-100'} transition-all duration-500 ease-in-out`}>
              <div className={`relative w-full h-full transition-transform duration-700 transform-style-3d rounded-lg ${isFlipped ? "rotate-y-180" : ""}`}>

                {/* --- Front --- */}
                <div className="absolute inset-0 ui-panel backface-hidden flex flex-col overflow-hidden" inert={isFlipped ? '' : undefined}>
                  <div className="p-4 flex justify-between items-start border-b border-slate-50 bg-slate-50/50">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase ${currentCard.type === "master" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}>
                      {currentCard.type === "master" ? "默写模式" : "识图模式"}
                    </span>
                    <div className="flex flex-col items-end">
                      <span className="text-xs text-slate-500 font-medium">{currentCard.chapter.split(" ")[0]}</span>
                      <span className="text-xs text-slate-500">Card {currentIndex + 1} / {filteredCards.length}</span>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 relative flex flex-col items-center justify-center p-4 w-full">
                    {currentCard.type === "familiarize" ? (
                      /* Changed Container and Image style for perfect fit */
                      <div className="w-full h-full flex items-center justify-center p-2 relative">
                        <img
                          src={currentCard.image}
                          alt="Structure"
                          className="w-full h-full object-contain"
                          onError={(e) => { e.currentTarget.style.opacity = 0.3; e.currentTarget.alt = "Image not found"; }}
                        />
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center">
                        <div className="text-center mb-4 flex-shrink-0">
                          <h2 className="text-2xl md:text-3xl font-bold text-slate-800">{currentCard.cn}</h2>
                          <p className="text-sm text-slate-500 font-mono mt-1">{currentCard.en}</p>
                        </div>

                        {/* Editor Container - Enhanced Height */}
                        <div className="w-full flex-1 relative border border-slate-200 rounded-md bg-slate-50 overflow-hidden min-h-0">
                          {showEditor ? (
                            <JSMEEditor
                              key={currentCard.id}
                              id={`jsme_${currentCard.id}`}
                              onReady={(applet) => { jsmeRef.current = applet; }}
                              onSmilesChange={(s) => setUserSmiles(s)}
                            />
                          ) : (
                            <div className="flex items-center justify-center h-full text-slate-500 gap-2">
                              <Spinner className="animate-spin text-xl" /> 加载画布...
                            </div>
                          )}

                          {/* Verification Overlay */}
                          {verificationResult && (
                            <div className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center z-20 fade-in">
                              {verificationResult === "loading" && (
                                <div className="text-blue-600 flex flex-col items-center">
                                  <Spinner className="animate-spin text-4xl mb-2" />
                                  <p className="font-medium">AI 正在验证...</p>
                                </div>
                              )}
                              {verificationResult === "correct" && (
                                <div className="text-emerald-500 flex flex-col items-center">
                                  <CheckCircle weight="fill" className="text-6xl mb-2 scale-110" />
                                  <p className="font-bold text-xl">回答正确！</p>
                                </div>
                              )}
                              {verificationResult === "incorrect" && (
                                <div className="text-rose-500 flex flex-col items-center">
                                  <XCircle weight="fill" className="text-6xl mb-2" />
                                  <p className="font-bold text-xl">结构不匹配</p>
                                  <button onClick={() => setVerificationResult(null)} className="mt-4 px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-full text-sm font-medium transition">
                                    再试一次
                                  </button>
                                </div>
                              )}
                              {verificationResult === "error" && (
                                <div className="text-amber-600 flex flex-col items-center text-center px-6">
                                  <Warning weight="fill" className="text-4xl mb-2" />
                                  <p>缺少标准数据，无法自动验证</p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-center flex-shrink-0">
                    {currentCard.type === "master" ? (
                      <div className="flex gap-3">
                        <button
                          onClick={handleCheckDrawing}
                          disabled={verificationResult === "loading" || verificationResult === "correct"}
                          className={`flex items-center gap-2 px-6 py-2.5 rounded-md font-bold text-white shadow-sm transition-all
                          ${verificationResult === "correct" ? "bg-emerald-500" : "bg-blue-600 hover:bg-blue-700"}
                          disabled:opacity-70 disabled:cursor-not-allowed`}
                        >
                          <Check weight="bold" /> 提交验证
                        </button>
                        <button
                          onClick={() => setIsFlipped(true)}
                          className="px-4 py-2.5 rounded-md font-medium text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition"
                        >
                          跳过，看答案
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setIsFlipped(true)}
                        className="w-full py-3 rounded-md bg-white border border-blue-100 text-blue-600 font-bold hover:bg-blue-50 hover:shadow-md transition-all flex items-center justify-center gap-2"
                      >
                        <Eye weight="bold" /> 点击查看答案 (Space)
                      </button>
                    )}
                  </div>
                </div>

                {/* --- Back --- */}
                <div className="absolute inset-0 classic-answer text-white rounded-lg backface-hidden rotate-y-180 flex flex-col overflow-hidden" inert={isFlipped ? undefined : ''}>
                  <div className="p-6 text-center border-b border-white/10 bg-slate-900/50 flex-shrink-0">
                    <h2 className="text-2xl font-bold text-blue-300 mb-1">{currentCard.cn}</h2>
                    <p className="text-slate-400 font-mono text-sm">{currentCard.en}</p>
                  </div>

                  <div className="flex-grow flex items-center justify-center p-6 bg-white mx-4 my-4 rounded-md shadow-inner overflow-hidden">
                    <img
                      src={currentCard.image}
                      alt="答案结构图"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="px-6 pb-2 text-center text-slate-400 text-sm flex-shrink-0">
                    {currentCard.type === "master" && <p className="mb-2">仔细观察与您画的有何不同？</p>}
                    <p className="opacity-60 text-xs mt-4">← 左键忘 / 右键记 →</p>

                    <button
                      onClick={(e) => { e.stopPropagation(); setShowKeyPoints(!showKeyPoints); }}
                      className={`mt-4 px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 justify-center transition mx-auto ${showKeyPoints ? 'bg-blue-600 text-white shadow-md' : 'bg-blue-500/20 hover:bg-blue-500/30 text-blue-200 hover:text-white'}`}
                    >
                      <BookOpen weight="bold" /> {showKeyPoints ? "关闭考点要求" : "查看考点要求"}
                    </button>
                  </div>

                  <button
                    onClick={() => setIsFlipped(false)}
                    aria-label="翻回卡片正面"
                    className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white/70 hover:text-white transition"
                  >
                    <ArrowCounterClockwise weight="bold" />
                  </button>

                  <div className="p-4 grid grid-cols-2 gap-4 bg-slate-900/50 flex-shrink-0">
                    <button
                      onClick={() => markResult('unknown')}
                      className="flex flex-col items-center justify-center py-3 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/20 transition group"
                    >
                      <XCircle weight="fill" className="text-2xl mb-1 group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-bold">不认识 / 错了</span>
                    </button>
                    <button
                      onClick={() => markResult('known')}
                      className="flex flex-col items-center justify-center py-3 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 border border-emerald-500/20 transition group"
                    >
                      <CheckCircle weight="fill" className="text-2xl mb-1 group-hover:scale-110 transition-transform" />
                      <span className="text-xs font-bold">记住了 / 正确</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Side Panel for Key Points */}
            {showKeyPoints && (
              <div className="w-full lg:w-96 ui-panel flex flex-col overflow-hidden animate-slide-in-right h-auto self-stretch max-h-[80vh] lg:max-h-auto flex-shrink-0 transition-all duration-500">
                <div className="p-5 border-b border-slate-100 bg-white/50 flex justify-between items-center">
                  <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <BookOpen className="text-blue-600" weight="fill" /> 考点要求
                  </h3>
                  <button onClick={() => setShowKeyPoints(false)} aria-label="关闭考点" className="text-slate-500 hover:text-slate-600 p-1.5 hover:bg-black/5 rounded-full transition">
                    <X size={20} weight="bold" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto custom-scrollbar flex-grow space-y-4">
                  <div className="bg-slate-50/80 rounded-md p-3 border border-slate-100 mb-2">
                    <h4 className="text-sm font-bold text-slate-700 mb-1">{currentCard.cn}</h4>
                    <p className="text-xs text-slate-500 font-mono">{currentCard.en}</p>
                  </div>

                  {keyPoints.map((point, idx) => (
                    <div key={idx} className="flex gap-3 items-start group">
                      <span className="text-blue-400 font-bold text-lg mt-0 leading-none group-hover:text-blue-600 transition-colors">•</span>
                      <p className="text-slate-600 text-sm leading-relaxed font-medium border-b border-slate-50 pb-2 w-full group-hover:text-slate-800 transition-colors">
                        {point}
                      </p>
                    </div>
                  ))}

                  <div className="pt-4 mt-2 border-t border-dashed border-slate-200">
                    <p className="text-xs text-slate-500 text-center">
                      {currentCard.type === 'master' ? '重点掌握药物，请结合教材深入复习' : '熟悉药物，主要掌握结构特征与用途'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 text-xs text-slate-500 hidden md:flex gap-6">
            <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-sans shadow-sm">Space</kbd> 翻页</span>
            <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-sans shadow-sm">←</kbd> 不认识</span>
            <span className="flex items-center gap-1"><kbd className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-sans shadow-sm">→</kbd> 认识</span>
          </div>
        </main>
      </div>
    );

  };

  return (
    <Workspace
      currentView={currentView}
      currentMajor={currentMajor}
      onNavigate={navigate}
      onSwitchMajor={setCurrentMajor}
      realisticMode={realisticMode}
      onToggleRealisticMode={() => setRealisticMode(prev => !prev)}
      onOpenSettings={() => setShowSettingsModal(true)}
      summary={summary}
    >
      {renderView()}
      {showSettingsModal && (
        <DataManagementModal
          onClose={() => setShowSettingsModal(false)}
          onExport={handleExportData}
          onImport={handleImportData}
          enableBreaks={enableBreaks}
          onToggleBreak={() => setEnableBreaks(prev => !prev)}
        />
      )}
    </Workspace>
  );
}

export default App;
