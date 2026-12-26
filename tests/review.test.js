import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrate, recordAnswer, selectCards, startOfDay } from '../src/review.js';

const now = new Date(2026, 2, 7, 15).getTime();
const grade = (prev, quality, time = prev?.nextReviewAt ?? now) =>
  recordAnswer(prev, { status: 'mastered', quality }, time);

test('SM-2 advances by local calendar days, ignores early practice and resets after a lapse', () => {
  const first = grade(undefined, 4);
  assert.equal(first.nextReviewAt, new Date(2026, 2, 8).getTime());
  const early = grade(first, 5, now + 1);
  assert.equal(early.correctStreak, 1);
  assert.equal(early.nextReviewAt, first.nextReviewAt);
  const second = grade(early, 4);
  assert.equal(second.nextReviewAt, new Date(2026, 2, 14).getTime());
  const third = grade(second, 5);
  assert.deepEqual([third.correctStreak, third.intervalDays, third.easeFactor], [3, 15, 2.6]);
  let lapse = grade(third, 2);
  assert.deepEqual([lapse.correctStreak, lapse.intervalDays], [0, 1]);
  for (let i = 0; i < 8; i++) lapse = grade(lapse, 2);
  assert.equal(lapse.easeFactor, 1.3);
  assert.equal(grade(lapse, 3).intervalDays, 1);
  assert.ok(grade(first, 3).easeFactor < grade(first, 5).easeFactor);
});

test('legacy records are due once, migrations are idempotent and majors stay separate', () => {
  const cards = [{id:'mas-A', en:'A'}, {id:'mas-Ch1-A', en:'A'}, {id:'fam-B', en:'B'}];
  const records = migrate({'mas-A':'known', 'old-B':{status:'mastered',lastReviewed:42}}, now, cards);
  assert.equal(records['fam-B'].lastReviewed, 42);
  assert.equal(records['mas-Ch1-A'], undefined);
  assert.deepEqual(migrate(records, startOfDay(now, 2), cards), records);
  assert.deepEqual(selectCards(cards, records, ['mas-A'], 'review', now), [cards[2]]);
  assert.deepEqual(selectCards(cards, records, [], 'learning', now), [cards[1]]);
  records['mas-A'] = grade(records['mas-A'], 4, now);
  assert.equal(selectCards(cards, records, [], 'review', now).length, 1);
  assert.equal(selectCards(cards, records, [], 'review', startOfDay(now, 3)).length, 2);
});
