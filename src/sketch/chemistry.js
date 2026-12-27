import { Molecule as M } from 'openchemlib';
import { gradeDrawing, withoutWater } from '../grade.js';
import { LENGTH, validGraph } from './graph.js';

const types = {
  single: M.cBondTypeSingle,
  double: M.cBondTypeDouble,
  triple: M.cBondTypeTriple,
  up: M.cBondTypeUp,
  down: M.cBondTypeDown,
  cross: M.cBondTypeCross,
};

export function molecule(g) {
  if (!validGraph(g)) throw Error('结构数据异常');
  const mol = new M(0, 0);
  for (const { el, x, y, charge } of g.atoms) {
    const id = mol.addAtom(M.getAtomicNoFromLabel(el));
    mol.setAtomX(id, x / LENGTH);
    mol.setAtomY(id, y / LENGTH);
    mol.setAtomCharge(id, charge);
  }
  for (const { a, b, kind } of g.bonds) {
    const edge = mol.addBond(a, b);
    mol.setBondType(edge, types[kind]);
  }
  mol.ensureHelperArrays(M.cHelperCIP);
  return mol;
}

function graphFromMol(mol) {
  mol.ensureHelperArrays(M.cHelperCIP);
  const scale = LENGTH / (mol.getAverageBondLength() || 1);
  const atoms = Array.from({ length: mol.getAllAtoms() }, (_, i) => ({
    el: mol.getAtomLabel(i),
    charge: mol.getAtomCharge(i),
    x: mol.getAtomX(i) * scale,
    y: mol.getAtomY(i) * scale,
  }));
  const bonds = Array.from({ length: mol.getAllBonds() }, (_, i) => ({
    a: mol.getBondAtom(0, i),
    b: mol.getBondAtom(1, i),
    kind: Object.keys(types).find((k) => types[k] === mol.getBondType(i)),
  }));
  const graph = { atoms, bonds };
  if (!validGraph(graph)) throw Error('暂不支持这个结构');
  return graph;
}

export function parseDrawing(text) {
  const smiles = text.trim();
  if (!smiles || smiles.length > 1500 || /[\s*>]/.test(smiles)) throw Error('请粘贴一条 SMILES');
  const mol = M.fromSmiles(smiles);
  const graph = graphFromMol(mol);
  if (!graph.atoms.length || molecule(graph).getIDCode() !== mol.getIDCode()) throw Error('无法完整保留该结构');
  return graph;
}

export function cleanDrawing(graph) {
  const mol = molecule(graph);
  const before = mol.getIDCode();
  mol.inventCoordinates();
  const next = graphFromMol(mol);
  if (molecule(next).getIDCode() !== before) throw Error('整理会改变构型，已保留原图');
  return next;
}

// Compare only after the canonical grader has rejected the answer. Hints
// describe measurable differences and never override the result.
function difference(input, target) {
  const a = M.fromSmiles(withoutWater(input)),
    b = M.fromSmiles(withoutWater(target));
  const inventory = (m) => {
    const atoms = {};
    for (let i = 0; i < m.getAllAtoms(); i++) {
      const el = m.getAtomLabel(i);
      if (el !== 'H') atoms[el] = (atoms[el] || 0) + 1;
    }
    return atoms;
  };
  const left = inventory(a),
    right = inventory(b);
  const labels = [...new Set([...Object.keys(right), ...Object.keys(left)])];
  const delta = labels
    .filter((el) => left[el] !== right[el])
    .map((el) => {
      const d = (left[el] || 0) - (right[el] || 0);
      return (d > 0 ? '多' : '少') + Math.abs(d) + ' 个 ' + el;
    });
  if (delta.length) return delta.slice(0, 3).join('，') + (delta.length > 3 ? ' 等' : '');
  a.stripStereoInformation();
  b.stripStereoInformation();
  if (a.getIDCode() === b.getIDCode()) return '连接一致，请检查楔形键或双键构型';
  if (a.getRingSet().getSize() !== b.getRingSet().getSize()) return '请检查环的数量与闭合位置';
  return '元素数量一致，请检查连接位置、键级和电荷';
}

export function assess(graph, target) {
  if (!graph.atoms.length) return { result: 'empty', hint: '先在画布上画出结构' };
  if (target.includes('[Pt')) return { result: 'error', hint: '含铂配位构型需对照自评' };
  try {
    const mol = molecule(graph);
    for (let i = 0; i < mol.getAllAtoms(); i++) {
      if (mol.getOccupiedValence(i) > mol.getMaxValence(i))
        return { result: 'invalid', hint: mol.getAtomLabel(i) + ' 的成键数过多，请检查键级或电荷' };
    }
    const input = mol.toIsomericSmiles();
    const result = gradeDrawing(input, target);
    return { result, hint: result === 'incorrect' ? difference(input, target) : '' };
  } catch {
    return { result: 'error', hint: '请检查结构或对照自评' };
  }
}
