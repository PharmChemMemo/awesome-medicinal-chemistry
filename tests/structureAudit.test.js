import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { audit } from '../scripts/audit-structures.mjs';

const line = (id, a, b, d) =>
  `<path class='bond-${id} atom-${a} atom-${b}' d='${d}' style='fill:none;stroke-width:2.5px;' />`;
const glyph = (id, x) =>
  `<path class='atom-${id}' d='M ${x} 9 L ${x+2} 9 L ${x+2} 16 L ${x} 16 Z' fill='#000000'/>`;

test('detect a label over an individual wedge hatch, but not a clear gap', () => {
  const hatch = line(1, 3, 4, 'M 12,8 L 12,18');
  assert.deepEqual(audit(hatch + glyph(5, 13)).contacts, ['atom-5/bond-1']);
  assert.deepEqual(audit(hatch + glyph(5, 16)).contacts, []);
});

test('detect a solid wedge crossing a label and two overlapping glyphs', () => {
  const wedge = "<path class='bond-6 atom-5 atom-7' d='M 0,12 L 20,4 L 20,20 Z' style='fill:#000000;stroke-width:0.6px;' />";
  assert.deepEqual(audit(wedge + glyph(2, 14) + glyph(3, 15)).contacts,
    ['atom-2/bond-6', 'atom-2/atom-3', 'atom-3/bond-6']);
});

test('report projected crossings separately and ignore shared endpoints', () => {
  const a = line(1, 3, 4, 'M 0,10 L 20,10');
  const b = line(2, 5, 6, 'M 10,0 L 10,20');
  const c = line(3, 4, 7, 'M 20,10 L 20,25');
  assert.deepEqual(audit(a + b + c), { contacts: [], crossings: ['bond-1/bond-2'] });
});

test('a gap at a projected bridge is clear', () => {
  const under = line(1, 3, 4, 'M 0,10 L 6,10 M 14,10 L 20,10');
  const over = line(2, 5, 6, 'M 10,0 L 10,20');
  assert.deepEqual(audit(under + over).crossings, []);
});

test('reject R/S outlines and RDKit close-contact markers', () => {
  const bond = line(1, 3, 4, 'M 0,10 L 20,10');
  for (const name of ['CIP_Code', 'note']) {
    const path = commands => {
      const d = [...commands].map(c => c === 'Q' ? 'Q 1 2 3 4' : c + ' 1 2').join(' ');
      return `<path class='${name}' d='${d}' fill='#000000'/>`;
    };
    const paren = path('MQQLQQQQLQQ');
    for (const letter of ['MLLLLLLLQQQQLLMLQQQQLL', 'MQQQQQQQQQQQQQQLQQQQQQQQQQQQQL']) {
      assert.throws(() => audit(bond + paren + path(letter) + paren), /R\/S/);
    }
  }
  const marker = "<path class='atom-2' d='M 1,2 L 3,4' style='fill:none;stroke:#FF0000;'/>";
  assert.throws(() => audit(bond + marker), /close contacts/);
});

test('both decks retain wedges and alkene annotations in the shipped drawings', () => {
  const read = path => readFileSync(new URL('../public/assets/' + path, import.meta.url), 'utf8');
  for (const name of ['images/Morphine-hydrochloride.svg', 'images_mono/Morphine-hydrochloride_r90.svg']) {
    const svg = read(name);
    assert.match(svg, /class='bond-[^']+' d='[^']+ Z' style='fill:#/);
    assert.match(svg, /class='bond-[^']+' [^>]*stroke-width:1\.2px/);
    assert.deepEqual(audit(svg), { contacts: [], crossings: [] });
  }
  for (const name of ['images_non_med/mas-Ch10-Ceftriaxone.svg', 'images_non_med_mono/mas-Ch10-Ceftriaxone_r180.svg']) {
    const svg = read(name);
    assert.match(svg, /class='(?:CIP_Code|note)'/);
    assert.deepEqual(audit(svg), { contacts: [], crossings: [] });
  }
});
