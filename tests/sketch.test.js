import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { draw, emptyGraph, hitTest, remove, move, validGraph, LENGTH, midpoint } from '../src/sketch/graph.js';
import { molecule, parseDrawing, assess, cleanDrawing } from '../src/sketch/chemistry.js';

const free = { atom: -1, bond: -1 },
  center = { x: 0, y: 0 };
const benzene = () => draw(emptyGraph(), 'benzene', free, center);
const at = (g, tool, i, end) => draw(g, tool, { atom: i, bond: -1 }, g.atoms[i], end);
const edge = (g, tool, i) => draw(g, tool, { atom: -1, bond: i }, center);
const correct = (g, smiles) => assert.equal(assess(g, smiles).result, 'correct', smiles);

test('a ring can be fused from either Kekulé bond, extended, and edited immutably', () => {
  const base = benzene();
  correct(base, 'c1ccccc1');
  for (let i = 0; i < 6; i++) {
    const next = edge(base, 'benzene', i);
    assert.equal(next.atoms.length, 10);
    assert.equal(next.bonds.length, 11);
    correct(next, 'c1ccc2ccccc2c1');
    assert.equal(hitTest(base, midpoint(base.atoms[i], base.atoms[(i + 1) % 6]), 17).bond, i);
  }
  const phenol = at(at(base, 'single', 0), 'O', 6);
  correct(phenol, 'Oc1ccccc1');
  assert.equal(phenol.atoms[6].y, -2 * LENGTH);
  correct(remove(phenol, [], 6), 'c1ccccc1');
  correct(at(base, 'N', 1), 'c1ccncc1');
  correct(at(base, 'benzene', 0), 'c1ccccc1-c2ccccc2');
  correct(base, 'c1ccccc1');
});

test('snapping, chain growth, closure, charge, deletion and selection', () => {
  let chain = draw(emptyGraph(), 'chain', free, center);
  correct(chain, 'CCCC');
  chain = at(chain, 'single', 3, chain.atoms[0]);
  correct(chain, 'C1CCC1');
  const opened = remove(chain, [1]);
  correct(move(opened, [0, 1, 2], 120, -12), 'CCC');
  const salt = at(at(opened, 'O', 0), 'minus', 0);
  correct(salt, 'CC[O-]');
  correct(edge(edge(opened, 'single', 0), 'single', 0), 'C#CC');
  assert.equal(validGraph({ ...chain, bonds: [...chain.bonds, chain.bonds[0]] }), false);
  assert.equal(validGraph({ atoms: [{ el: 'N', x: 1e10, y: 0, charge: 0 }], bonds: [] }), false);
  assert.equal(validGraph({ atoms: [], bonds: [{ a: 0, b: 1, kind: 'single' }] }), false);
});

test('stereobond direction, E/Z, mismatched counts, invalid inputs and arrangement', () => {
  const original = parseDrawing('C[C@H](O)F');
  const i = original.bonds.findIndex((b) => b.kind === 'up');
  assert.ok(i >= 0);
  const inverse = edge(original, 'down', i);
  correct(inverse, 'C[C@@H](O)F');
  assert.match(assess(inverse, 'C[C@H](O)F').hint, /构型/);
  const flipped = edge(inverse, 'down', i);
  assert.equal(flipped.bonds[i].b, inverse.bonds[i].a);
  assert.equal(assess(parseDrawing('C/C=C/C'), 'C/C=C\\C').result, 'incorrect');
  assert.match(assess(benzene(), 'Oc1ccccc1').hint, /少1 个 O/);
  assert.throws(() => parseDrawing('C1CC'));
  assert.equal(assess(emptyGraph(), 'C').result, 'empty');
  const invalid = at(at(parseDrawing('COC'), 'single', 1), 'single', 1);
  assert.equal(assess(invalid, 'CC').result, 'invalid');
  assert.equal(molecule(original).getIDCode(), molecule(cleanDrawing(original)).getIDCode());
});

test('both decks retain their graph and grading after import, export and 2D layout', () => {
  for (const name of ['data', '非药化专业']) {
    const deck = JSON.parse(readFileSync('src/' + name + '.json'));
    for (const card of deck.filter((c) => c.type === 'master')) {
      const graph = parseDrawing(card.smiles);
      for (const answer of [graph, cleanDrawing(graph)]) {
        assert.equal(
          assess(answer, card.smiles).result,
          card.smiles.includes('[Pt') ? 'error' : 'correct',
          card.cn,
        );
      }
    }
  }
});

test('functional group shortcuts create editable atoms and correctly charged bonds', () => {
  const base = benzene();
  correct(at(base, 'NO2', 0), 'O=[N+]([O-])c1ccccc1');
  correct(at(base, 'CF3', 0), 'FC(F)(F)c1ccccc1');
  correct(at(base, 'SO2NH2', 0), 'NS(=O)(=O)c1ccccc1');
  correct(at(at(base, 'OH', 0), 'NHAc', 3), 'CC(=O)Nc1ccc(O)cc1');
  correct(at(at(base, 'COOH', 1), 'OAc', 2), 'CC(=O)Oc1ccccc1C(=O)O');
});
