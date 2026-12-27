import test from 'node:test';
import assert from 'node:assert/strict';
import { imageOptions, structureImage } from '../src/imageOptions.js';
import { createExam, readExam } from '../src/questions.js';
import { colorLabels } from '../scripts/color-rotations.mjs';

const cards = [{ id: 'a', type: 'master' }, { id: 'b', type: 'master' }];
const counts = { nameQuestionCount: 1, structureQuestionCount: 1 };

test('all four combinations work in both decks and survive exam resume', t => {
  t.mock.method(Math, 'random', () => 0.6);
  for (const monochrome of [true, false]) {
    for (const randomRotation of [true, false]) {
      const options = { monochrome, randomRotation };
      const draft = createExam(cards, { ...counts, imageOptions: options });
      const resumed = readExam(JSON.stringify(draft), cards, []);
      assert.deepEqual(resumed, draft);
      const [{ rotation }] = resumed.name;
      assert.equal(rotation, randomRotation ? 180 : 0);
      for (const dir of ['images', 'images_non_med']) {
        const image = `/assets/${dir}/test.svg`;
        assert.equal(structureImage(image, rotation, monochrome),
          `/assets/${dir}${monochrome ? '_mono' : ''}/test${randomRotation ? '_r180' : ''}.svg`);
      }
    }
  }
});

test('legacy exam flags map to both switches without redrawing the paper', () => {
  for (const useRealisticMode of [true, false]) {
    const { imageOptions: _, ...paper } = createExam(cards, { ...counts, useRealisticMode });
    paper.name[0].rotation = useRealisticMode ? 270 : 0;
    paper.answers.name[0] = 'saved answer';
    const resumed = readExam(JSON.stringify({ ...paper, useRealisticMode }), cards, []);
    assert.deepEqual(resumed, { ...paper, imageOptions: imageOptions(useRealisticMode) });
  }
});

test('rotated labels keep their RDKit geometry and use the original atom colors', () => {
  const original = "<path class='atom-1' d='M 3 5' fill='#E51919'/><path class='atom-2' d='M 4 6' fill='#1919E5'/>";
  const rotated = "<path class='atom-2' d='M 8 4' fill='#000000'/><path class='atom-1' d='M 9 3' fill='#000000'/>";
  assert.equal(colorLabels(original, rotated, 'sample'),
    "<path class='atom-2' d='M 8 4' fill='#1919E5'/><path class='atom-1' d='M 9 3' fill='#E51919'/>");
});

test('renumbered RDKit atoms require an unambiguous label color', () => {
  const original = "<path class='atom-1' d='M 3 5 Q 2 5 4 6' fill='#E51919'/>";
  const rotated = "<path class='atom-8' d='M 8 4 Q 2 3 5 2' fill='#000000'/>";
  assert.equal(colorLabels(original, rotated, 'sample'), rotated.replace('#000000', '#E51919'));
  assert.throws(() => colorLabels(original, rotated.replace('Q', 'L'), 'sample'), /Cannot match/);
});
