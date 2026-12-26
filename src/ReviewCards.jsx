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
