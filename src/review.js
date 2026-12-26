import {
  dateChrono, defineScheduler, Rating, schedulerDesiredRetentionMiddleware,
  schedulerLearningStepsMiddleware, schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware, schedulerScheduledDaysMiddleware, schedulerStatsMiddleware,
} from 'ts-fsrs';
import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';

// Static imports keep just the FSRS-7 model in the offline bundle. The app owns
// the initial three quizzes and immediate retries, FSRS owns timed reviews.
const scheduler = defineScheduler({ model: FSRS7Model, chrono: dateChrono })
  .use(schedulerDesiredRetentionMiddleware, schedulerStatsMiddleware,
    schedulerScheduledDaysMiddleware, schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware, schedulerMonotonicIntervalMiddleware)
  .create({ config: {
    weights: FSRS7_DEFAULT_WEIGHTS, desiredRetention: 0.9, fractionalDays: true,
    maximumInterval: 3650, allowModelOverride: true,
    enableShortTerm: false, learningSteps: [], relearningSteps: [],
  } });

export { Rating };

// Keep the old ID for name recall so backups and per-ID merges remain compatible.
const DRAW_PREFIX = 'draw:';
export function reviewKey(card, direction) {
  return direction === 'draw' ? DRAW_PREFIX + card.id : card.id;
}

export function classicKey(card) {
  return reviewKey(card, card.type === 'master' ? 'draw' : 'name');
}

export function startOfDay(now, days = 0) {
  const day = new Date(now);
  day.setDate(day.getDate() + days);
  return day.setHours(0, 0, 0, 0);
}

export function learned(record) {
  return record?.status === 'mastered' || record?.status === 'known';
}

export function due(record, now) {
  return learned(record) ? (record.reviewTempStage != null || !record.nextReviewAt || record.nextReviewAt <= now)
    : record?.status === 'unknown' && record.nextReviewAt != null && record.nextReviewAt <= now;
}

function schedule(previous, grade, now) {
  const memory = previous.fsrs;
  // lastReviewed also tracks practice and merge recency. Only a scheduled
  // observation changes lastReviewAt, which determines elapsed time in FSRS.
  const time = new Date(Math.max(now, memory?.lastReviewAt ?? 0));
  const card = memory ? {
    ...memory, lastReviewAt: new Date(memory.lastReviewAt),
    dueAt: new Date(previous.nextReviewAt), scheduledDays: previous.intervalDays,
  } : scheduler.newCard({ now: time });
  const { dueAt, lastReviewAt, scheduledDays, ...state } = scheduler.review({ card, grade, now: time }).card;
  return {
    fsrs: { ...state, lastReviewAt: lastReviewAt.getTime() },
    intervalDays: scheduledDays,
    nextReviewAt: dueAt.getTime(),
    correctStreak: grade === Rating.Again ? 0 : (previous.correctStreak ?? 0) + 1,
    history: [...(previous.history ?? []), [lastReviewAt.getTime(), grade]],
  };
}

export function recordAnswer(previous = {}, updates, now) {
  const { grade, ...changes } = updates;
  const record = { ...previous, ...changes, lastReviewed: now };
  if (grade != null && (grade === Rating.Again || !previous.nextReviewAt || previous.nextReviewAt <= now)) {
    Object.assign(record, schedule(previous, grade, now));
    delete record.easeFactor;
  }
  return record;
}

export function intervalLabel(at, now) {
  const seconds = (at - now) / 1000;
  if (seconds < 60) return Math.max(1, Math.round(seconds)) + ' 秒';
  if (seconds < 3600) return Math.round(seconds / 60) + ' 分钟';
  if (seconds < 86400) return Math.round(seconds / 3600) + ' 小时';
  return Math.round(seconds / 86400) + ' 天';
}

export function migrate(records, now, cards = []) {
  const migrated = Object.fromEntries(Object.entries(records).map(([id, raw]) => {
    const record = typeof raw === 'string' ? { status: raw } : { ...raw };
    // Keep legacy due dates, stages and streaks until a real review. SM-2
    // summaries cannot reconstruct the ratings or the direction of old answers.
    if (!record.fsrs && (learned(record) || record.nextReviewAt != null)) {
      record.nextReviewAt ??= startOfDay(now);
      record.intervalDays ??= 0;
      record.easeFactor ??= 2.5;
      record.correctStreak ??= 0;
    }
    return [id, record];
  }));
  const ids = new Set(cards.map(c => c.id));
  for (const [id, record] of Object.entries(migrated)) {
    if (ids.has(id) || id.startsWith(DRAW_PREFIX)) continue;
    const candidates = cards.filter(c => id.endsWith('-' + c.en) || id.endsWith('-' + c.en.replaceAll(' ', '-')));
    if (candidates.length === 1) migrated[candidates[0].id] ??= { ...record };
  }
  return migrated;
}

export function selectCards(cards, progress, disabled, mode, now, options = {}) {
  const { direction = 'name', includeFuture, includeNew } = options;
  return cards.filter(card => {
    if (disabled.includes(card.id)) return false;
    if (mode === 'learning') return !learned(progress[card.id]);
    if (direction === 'draw' && card.type !== 'master') return false;
    const record = progress[reviewKey(card, direction)];
    if (!record) return direction === 'draw' && !!includeNew;
    return due(record, now) || (includeFuture && (learned(record) || record.status === 'unknown'));
  });
}

export function reviewQueue(cards, progress, disabled, now, options) {
  const key = card => reviewKey(card, options.direction);
  const get = card => progress[key(card)];
  return selectCards(cards, progress, disabled, 'review', now, options)
    .sort((a, b) => Number(get(b)?.reviewTempStage != null) - Number(get(a)?.reviewTempStage != null)
      || (get(a)?.nextReviewAt ?? Infinity) - (get(b)?.nextReviewAt ?? Infinity))
    .map(card => ({ ...card, direction: options.direction, learningStage: 3,
      reviewTempStage: get(card)?.reviewTempStage ?? 'check' }));
}

export function difficulty(record) {
  if (record.fsrs) return record.fsrs.difficulty.toFixed(1) + ' / 10';
  return record.easeFactor < 2.5 ? '较难' : record.easeFactor > 2.5 ? '轻松' : '适中';
}
