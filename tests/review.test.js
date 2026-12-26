import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DefaultScheduler, Rating } from 'ts-fsrs';
import { classicKey, due, intervalLabel, migrate, recordAnswer, reviewKey, reviewQueue, selectCards, startOfDay } from '../src/review.js';
import { mergeProgress, validateImport } from '../src/studyStorage.js';

const now = new Date(2026, 2, 7, 15).getTime();
const answer = (prev, grade, at = prev?.nextReviewAt ?? now) =>
  recordAnswer(prev, { status: 'mastered', grade }, at);

test('all four grades match the FSRS-7 preset, including sub-day reviews after JSON round trips', async () => {
  const reference = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9,
    enableShortTerm: false, enableFuzz: false, maximumInterval: 3650 });
  let record;
  let card = reference.newCard({ now: new Date(now) });
  for (const grade of [Rating.Good, Rating.Again, Rating.Hard, Rating.Good, Rating.Easy, Rating.Easy, Rating.Again]) {
    const time = card.dueAt;
    card = reference.review({ card, grade, now: time }).card;
    record = JSON.parse(JSON.stringify(answer(record, grade, time.getTime())));
    validateImport({ progress: { a: record } });
    for (const key of ['stability', 'stabilityFast', 'difficulty', 'state', 'lapses', 'reps']) {
      assert.equal(record.fsrs[key], card[key]);
    }
    assert.equal(record.fsrs.lastReviewAt, time.getTime());
    assert.equal(record.nextReviewAt, card.dueAt.getTime());
    assert.equal(record.intervalDays, card.scheduledDays);
    assert.equal(record.history.length, card.reps);
    assert.deepEqual(record.history.at(-1), [time.getTime(), grade]);
    assert.equal(due(record, record.nextReviewAt - 1), false);
    assert.equal(due(record, record.nextReviewAt), true);
  }
});

test('difficulty and elapsed time affect the interval, practice does not move the FSRS clock', () => {
  const first = answer(undefined, Rating.Good);
  const early = answer(first, Rating.Easy, now + 60000);
  assert.deepEqual(early, { ...first, lastReviewed: now + 60000 });
  const hard = answer(early, Rating.Hard);
  const easy = answer(first, Rating.Easy);
  assert.ok(hard.intervalDays < easy.intervalDays);
  assert.deepEqual(hard, answer(first, Rating.Hard));
  assert.ok(answer(first, Rating.Easy, first.nextReviewAt + 86400000).intervalDays > easy.intervalDays);
  const lapse = answer(first, Rating.Again, now + 86400000);
  assert.equal(lapse.correctStreak, 0);
  assert.ok(lapse.intervalDays < 1);
  const practice = recordAnswer(lapse, { reviewTempStage: 1 }, lapse.nextReviewAt + 5000);
  assert.deepEqual(practice.fsrs, lapse.fsrs);
  assert.equal(practice.nextReviewAt, lapse.nextReviewAt);
  assert.equal(practice.history.length, 2);
  assert.equal(intervalLabel(now + 3000, now), '3 秒');
  assert.equal(intervalLabel(now + 120000, now), '2 分钟');
});

test('legacy progress, lapses, due dates and partially learned cards migrate without fabricating reviews', () => {
  const old = {
    name: { status: 'mastered', learningStage: 3, lastReviewed: now - 500, easeFactor: 2.4,
      intervalDays: 15, correctStreak: 4, nextReviewAt: startOfDay(now, 9) },
    active: { status: 'learning', learningStage: 2 },
    retry: { status: 'mastered', reviewTempStage: 1, nextReviewAt: startOfDay(now, 1) },
    legacy: 'known',
  };
  const migrated = migrate(old, now);
  assert.deepEqual(migrated.name, old.name);
  assert.deepEqual(migrated.active, old.active);
  assert.equal(migrated.legacy.nextReviewAt, startOfDay(now));
  assert.equal(due(migrated.retry, now), true);
  assert.equal(due(migrated.name, now), false);
  assert.deepEqual(migrate(migrated, now + 86400000), migrated);
  const updated = answer(migrated.name, Rating.Good);
  assert.equal(updated.correctStreak, 5);
  assert.deepEqual(updated.history, [[old.name.nextReviewAt, Rating.Good]]);
  assert.equal(updated.easeFactor, undefined);
  assert.deepEqual(migrate({ updated }, now), { updated });
});

test('name and drawing schedules stay separate across majors, filters, old IDs and backup merges', () => {
  const a = { id: 'mas-A', en: 'A', type: 'master' };
  const other = { id: 'mas-Ch1-A', en: 'A', type: 'master' };
  const b = { id: 'fam-B', en: 'B', type: 'familiarize' };
  const c = { id: 'mas-C', en: 'C', type: 'master' };
  const cards = [a, other, b, c];
  const draw = { direction: 'draw' };
  assert.equal(classicKey(a), 'draw:mas-A');
  assert.equal(classicKey(b), b.id);
  const progress = migrate({
    'mas-A': 'known', 'old-B': { status: 'mastered', lastReviewed: 42 },
    [reviewKey(c, 'draw')]: answer(undefined, Rating.Good),
  }, now, cards);
  assert.equal(progress[b.id].lastReviewed, 42);
  assert.equal(progress[other.id], undefined);
  assert.equal(progress[c.id], undefined);
  assert.deepEqual(selectCards(cards, progress, [a.id], 'review', now), [b]);
  assert.deepEqual(selectCards(cards, progress, [], 'learning', now), [other, c]);
  assert.deepEqual(selectCards(cards, progress, [], 'review', now, draw), []);
  assert.deepEqual(selectCards(cards, progress, [], 'review', now, { ...draw, includeNew: true }), [a, other]);
  assert.deepEqual(selectCards(cards, progress, [], 'review', now, { ...draw, includeFuture: true }), [c]);
  const saved = mergeProgress(progress, { [classicKey(a)]: answer(undefined, Rating.Again) });
  const at = saved[classicKey(a)].nextReviewAt;
  assert.deepEqual(selectCards(cards, saved, [], 'review', at, draw), [a]);
  assert.deepEqual(selectCards(cards, saved, [a.id], 'review', at, draw), []);
  assert.equal(saved[a.id].fsrs, undefined);
  assert.deepEqual(reviewQueue(cards, saved, [], at, { ...draw, includeNew: true }).map(q => q.id), [a.id, other.id]);
  const merged = mergeProgress(saved, { [a.id]: answer(undefined, Rating.Hard, at) });
  assert.deepEqual(merged[classicKey(a)], saved[classicKey(a)]);
  assert.equal(merged[a.id].history.length, 1);
  validateImport({ progress: merged });
});

test('damaged FSRS records are rejected before import', () => {
  const original = answer(undefined, Rating.Good);
  for (const change of [
    { fsrs: null }, { fsrs: { ...original.fsrs, stabilityFast: 0 } },
    { fsrs: { ...original.fsrs, lastReviewAt: 'bad' } }, { intervalDays: -1 },
    { history: [[now, 9]] }, { history: [] }, { nextReviewAt: undefined },
  ]) {
    assert.throws(() => validateImport({ progress: { a: { ...original, ...change } } }), /progress/);
  }
});
