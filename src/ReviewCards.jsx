import { useRef, useState } from 'react';
import { intervalLabel, Rating, recordAnswer } from './review';

const ratings = [
  [Rating.Again, '忘记了', 'bg-rose-50 text-rose-700 hover:bg-rose-100'],
  [Rating.Hard, '困难', 'bg-amber-50 text-amber-800 hover:bg-amber-100'],
  [Rating.Good, '熟悉', 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'],
  [Rating.Easy, '轻松', 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'],
];

export function RatingButtons({ record, onRate }) {
  const now = Date.now();
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
      {ratings.map(([grade, label, color]) => {
        const preview = recordAnswer(record, { grade }, now);
        return (
          <button key={grade} aria-label={label} onClick={() => onRate(grade)}
            className={`px-2 py-3 rounded-xl font-bold transition ${color}`}>
            {label}
            <span className="block text-xs font-normal mt-1">{intervalLabel(preview.nextReviewAt, now)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function DrawingReview({ card, record, Editor, image, onRate }) {
  const editor = useRef(null);
  const [result, setResult] = useState(null);
  const checking = result === 'checking';
  const revealed = result && !checking;
  const check = async () => {
    setResult('checking');
    try {
      const input = editor.current?.smiles();
      const { gradeDrawing } = await import('./grade.js');
      setResult(gradeDrawing(input, card.smiles));
    } catch {
      setResult('error');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-3 py-5 sm:p-6">
      <div className="bg-white rounded-3xl shadow-lg border border-indigo-50 p-4 sm:p-6 text-center space-y-4">
        <p className="text-sm font-bold text-purple-700">画结构 · {card.chapter.split(' ')[0]}</p>
        <h2 className="text-2xl font-bold text-slate-800">{card.cn}</h2>
        <p className="text-sm text-slate-500">{revealed ? '画错或没想起来，选「忘记了」。' : '根据药名画出结构，也可以在纸上默写后核对。'}</p>
        <div className={revealed ? 'grid gap-3 sm:grid-cols-2' : ''}>
          <div className={`border border-slate-200 rounded-xl overflow-hidden ${revealed ? 'h-64 pointer-events-none' : 'h-80 sm:h-96'}`}>
            <Editor id={`draw_${card.id}`} onReady={applet => { editor.current = applet; }} />
          </div>
          {revealed && <img src={image} alt="参考结构" className="h-64 w-full object-contain p-3 bg-slate-50 rounded-xl" />}
        </div>
        {revealed ? (
          <>
            <p role="status" className={`font-bold ${result === 'correct' ? 'text-emerald-700' : 'text-indigo-700'}`}>
              {{ correct: '结构匹配', incorrect: '结构不匹配，请核对参考结构', error: '无法自动判定，请对照自评', paper: '请核对参考结构' }[result]}
            </p>
            <RatingButtons record={record} onRate={onRate} />
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button disabled={checking} onClick={() => setResult('paper')} className="rounded-xl bg-indigo-50 text-indigo-700 font-bold py-3">对照自评</button>
            <button disabled={checking} onClick={check} className="rounded-xl bg-indigo-600 text-white font-bold py-3">{checking ? '验证中…' : '提交验证'}</button>
          </div>
        )}
      </div>
    </div>
  );
}
