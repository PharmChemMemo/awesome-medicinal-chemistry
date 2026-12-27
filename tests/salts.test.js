import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gradeDrawing } from '../src/grade.js';
import { structureImage } from '../src/imageOptions.js';
import { assess, cleanDrawing, parseDrawing } from '../src/sketch/chemistry.js';

const decks = ['data', '非药化专业'].map(name => JSON.parse(readFileSync('src/' + name + '.json')));
const saltName = /sodium|chloride|bromide|maleate|oxalate|tartrate|sulfate|citrate|besilate|phosphate|mesylate| nitrate/i;
const salts = decks.flat().filter(card => saltName.test(card.en));

test('ignore only disconnected neutral water on either side of the comparison', () => {
  const salt = 'CC(=O)[O-].[Na+]';
  for (const water of ['O', 'O.O.O', '[OH2]', '[H]O[H]']) {
    assert.equal(gradeDrawing(water + '.' + salt, salt), 'correct');
    assert.equal(gradeDrawing(salt, salt + '.' + water), 'correct');
  }
  for (const input of ['CC(=O)[O-]', 'CC(=O)O', 'CC(=O)O.[Na+]', 'CC(=O)[O-].[K+]', salt + '.[OH-]', salt + '.[Na+]']) {
    assert.equal(gradeDrawing(input, salt), 'incorrect', input);
  }
  assert.equal(gradeDrawing('CC', 'CCO'), 'incorrect');
  assert.equal(gradeDrawing('NCC', 'NCC.[Cl-]'), 'incorrect');
  assert.equal(gradeDrawing('CN.[Cl-]', 'C[NH3+].[Cl-]'), 'incorrect');
  assert.equal(gradeDrawing('[Cl-].C[NH3+]', 'C[NH3+].[Cl-]'), 'correct');
  assert.equal(assess(parseDrawing('O.CC(=O)[O-]'), salt).hint, '少1 个 Na');
});

test('both decks retain the sodium salts, with no water fragments in card data', () => {
  for (const deck of decks) {
    for (const card of deck) {
      assert.ok(!card.smiles.split('.').includes('O'), card.cn);
      if (card.cn.includes('钠')) assert.match(card.smiles, /\[Na\+\]/, card.cn);
    }
    for (const cn of ['阿仑膦酸钠', '利塞膦酸钠', '双氯芬酸钠']) {
      const { smiles } = deck.find(card => card.cn === cn);
      assert.match(smiles, /\[O-\]/);
      assert.match(smiles, /\[Na\+\]/);
    }
  }
});

test('salts are balanced, require every component and survive drawing cleanup', () => {
  assert.ok(salts.length >= 73);
  for (const { cn, smiles } of salts) {
    const parts = smiles.split('.');
    const charges = parts.map(part => parseDrawing(part).atoms.reduce((q, atom) => q + atom.charge, 0));
    assert.ok(charges.some(q => q > 0) && charges.some(q => q < 0), cn);
    assert.equal(charges.reduce((sum, q) => sum + q, 0), 0, cn);
    for (const [i] of parts.entries()) {
      assert.equal(gradeDrawing(parts.filter((_, j) => j !== i).join('.'), smiles), 'incorrect', cn);
    }
    assert.equal(assess(cleanDrawing(parseDrawing(smiles)), smiles).result, 'correct', cn);
  }
});

// In the outlined font a minus is a wide rectangle and a plus is a
// square cross. The H glyph uses the same path commands but is taller.
function chargeSigns(svg) {
  const signs = [];
  for (const [, path] of svg.matchAll(/<path class='atom-\d+' d='([^']+)'/g)) {
    const shape = path.replace(/[^A-Z]/g, '');
    const points = [...path.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)];
    const span = i => Math.max(...points.map(p => +p[i])) - Math.min(...points.map(p => +p[i]));
    if (shape === 'MLLLL' && span(1) > 2 * span(2)) signs.push('-');
    if (shape === 'MLLLLLLLLLLLL' && span(1) > 0.9 * span(2)) signs.push('+');
  }
  return signs.sort().join('');
}

test('all five source views show the ion charges, including bracketed 2:1 salts', () => {
  for (const { image, smiles } of salts) {
    const parts = smiles.split('.');
    const pair = parts[0] === parts[1];
    for (const angle of [null, 0, 90, 180, 270]) {
      const file = 'public' + structureImage(image, angle, angle !== null);
      const svg = readFileSync(file, 'utf8');
      // A repeated cation may be shown once with a bracket and subscript 2.
      const grouped = pair && svg.includes("class='atom-990'");
      const charges = parts.slice(grouped ? 1 : 0).join('').match(/[+-](?=\])/g);
      assert.equal(chargeSigns(svg), charges.sort().join(''), file);
    }
  }
});
