import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => JSON.parse(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'));
const { chapters, drugPointsById: notes, reviewById: reviews } = read('nonMedCourse.json');
const catalog = new Map(read('非药化专业.json').map(card => [card.id, card]));

test('course notes belong to a single non-med chapter and the correct card', () => {
  const ids = chapters.flatMap(c => c.drugIds);
  assert.deepEqual(ids.sort(), Object.keys(notes).sort());
  assert.ok(read('data.json').every(card => !notes[card.id]));
  for (const chapter of chapters) {
    assert.ok(chapter.topics.length);
    for (const id of chapter.drugIds) {
      const card = catalog.get(id);
      assert.ok(card, id);
      for (const key of ['cn', 'en', 'type', 'chapter']) assert.equal(notes[id][key], card[key], id);
      assert.equal(card.chapter.split(' ')[0], chapter.chapter);
    }
  }
});

test('notes retain source pages and unresolved records are explicitly flagged', () => {
  for (const id of Object.keys(reviews)) assert.ok(notes[id] && reviews[id].trim());
  for (const [id, note] of Object.entries(notes)) {
    assert.ok(note.points.length || reviews[id], id);
    if (note.coverage === 'review') assert.ok(reviews[id], id);
  }
  for (const item of [...chapters.flatMap(c => c.topics), ...Object.values(notes)]) {
    if (item.coverage !== 'review') assert.ok(item.sources.length);
    for (const source of item.sources) assert.ok(source.chapter && source.display && source.pages.length);
  }
});
