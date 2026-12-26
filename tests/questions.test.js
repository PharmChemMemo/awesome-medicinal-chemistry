import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeDrawing } from '../src/grade.js';
import { examPool, createExam, generateOptions, readExam, gradeName } from '../src/questions.js';

const [med, other] = ['data', '非药化专业'].map(f => JSON.parse(readFileSync('src/' + f + '.json')));
test('molecular graph, not atom counts, decides the grade', () => {
  for (const [a, b] of [['CCO', 'COC'], ['CC(C)C','CCCC'], ['C1CCCCC1','c1ccccc1'],
    ['C[C@H](O)F','C[C@@H](O)F'], ['C/C=C/C','C/C=C\\C'], ['CCO.C', 'CCO']]) {
    assert.equal(gradeDrawing(a,b),'incorrect',a);
  }
  for (const [a,b] of [['OCC','CCO'], ['C1=CC=CC=C1','c1ccccc1'], ['NCC','O.CCN']]) {
    assert.equal(gradeDrawing(a,b),'correct',a);
  }
  for (const a of ['', 'C1CC', 'N[Pt](Cl)(Cl)N']) assert.equal(gradeDrawing(a,a), 'error');
});

test('all drawing targets parse or explicitly require self-marking', () => {
  const cards = [...med,...other];
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
  for (const c of cards.filter(c => c.type === 'master')) {
    assert.equal(gradeDrawing(c.smiles,c.smiles), c.smiles.includes('[Pt') ? 'error' : 'correct', c.cn);
  }
  assert.equal(other.find(c => c.cn === '艾瑞昔布').en,'Imrecoxib');
  assert.equal(gradeDrawing(other.find(c => c.cn === '艾瑞昔布').smiles, med.find(c => c.cn === '艾瑞昔布').smiles),'correct');
});

test('distinct, enabled questions and stable exam resume', () => {
  for (const cards of [med,other]) {
    const disabled = [cards[0].id];
    const pool = examPool(cards, disabled, [...new Set(cards.map(c => c.chapter))], false);
    assert(!pool.some(c => disabled.includes(c.id)));
    const quiz = generateOptions(pool[0], [...pool,...pool]);
    assert.equal(new Set(quiz.map(c => c.cn)).size,4);
    const draft = createExam(pool, {nameQuestionCount:20, structureQuestionCount:10, useRealisticMode:true});
    assert.equal(new Set([...draft.name.map(q => q.id),...draft.structure]).size,30);
    assert(draft.structure.every(id => cards.find(c => c.id === id).type === 'master'));
    draft.answers.name[0] = '测试';
    const raw = JSON.stringify(draft);
    assert.deepEqual(readExam(raw,cards,disabled),draft);
    assert.equal(readExam(raw,cards,[draft.name[0].id]),null);
    assert.equal(readExam('{',cards,disabled),null);
    assert.throws(() => createExam(pool.slice(0,3), {nameQuestionCount:3,structureQuestionCount:1}));
  }
  assert(gradeName(' 阿 司匹林 ', '阿司匹林'));
  assert(!gradeName('阿司', '阿司匹林'));
});
