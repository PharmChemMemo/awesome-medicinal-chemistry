// Positions are in drawing units. Atom indices, including the narrow end of a
// stereobond (a), are retained until a deletion explicitly remaps them.
export const LENGTH = 44;
export const emptyGraph = () => ({ atoms: [], bonds: [] });
export const elements = [
  'C',
  'N',
  'O',
  'S',
  'F',
  'Cl',
  'Br',
  'I',
  'P',
  'H',
  'B',
  'Na',
  'K',
  'Si',
  'Pt',
  'Mg',
  'Ca',
  'Li',
  'Zn',
  'Se',
];
export const bondTools = ['single', 'double', 'triple', 'up', 'down', 'cross'];
export const rings = { benzene: 6, hexagon: 6, pentagon: 5, square: 4, triangle: 3, heptagon: 7, octagon: 8 };
// Each step specifies the parent step (-1 = attachment atom), element,
// angular offset from the attachment vector, bond and formal charge.
export const groups = {
  OH: ['羟基', [[-1, 'O']]],
  NH2: ['氨基', [[-1, 'N']]],
  OMe: [
    '甲氧基',
    [
      [-1, 'O'],
      [0, 'C', 60],
    ],
  ],
  CN: [
    '氰基',
    [
      [-1, 'C'],
      [0, 'N', 0, 'triple'],
    ],
  ],
  COOH: [
    '羧基',
    [
      [-1, 'C'],
      [0, 'O', 60, 'double'],
      [0, 'O', -60],
    ],
  ],
  COOMe: [
    '甲酯基',
    [
      [-1, 'C'],
      [0, 'O', 60, 'double'],
      [0, 'O', -60],
      [2, 'C'],
    ],
  ],
  NO2: [
    '硝基',
    [
      [-1, 'N', 0, 'single', 1],
      [0, 'O', 60, 'double'],
      [0, 'O', -60, 'single', -1],
    ],
  ],
  CF3: [
    '三氟甲基',
    [
      [-1, 'C'],
      [0, 'F', 90],
      [0, 'F'],
      [0, 'F', -90],
    ],
  ],
  Ac: [
    '乙酰基',
    [
      [-1, 'C'],
      [0, 'O', 60, 'double'],
      [0, 'C', -60],
    ],
  ],
  NHAc: [
    '乙酰氨基',
    [
      [-1, 'N'],
      [0, 'C', 60],
      [1, 'O', 120, 'double'],
      [1, 'C'],
    ],
  ],
  OAc: [
    '乙酰氧基',
    [
      [-1, 'O'],
      [0, 'C', 60],
      [1, 'O', 120, 'double'],
      [1, 'C'],
    ],
  ],
  SO2NH2: [
    '磺酰胺基',
    [
      [-1, 'S'],
      [0, 'O', 90, 'double'],
      [0, 'O', -90, 'double'],
      [0, 'N'],
    ],
  ],
};
export const order = (kind) => (kind === 'triple' ? 3 : kind === 'double' || kind === 'cross' ? 2 : 1);
export const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export const midpoint = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
export const offset = (p, angle, length = LENGTH) => ({
  x: p.x + length * Math.cos(angle),
  y: p.y + length * Math.sin(angle),
});
export const angle = (p, q) => Math.atan2(q.y - p.y, q.x - p.x);
const turn = 2 * Math.PI;
const snap = (a, step) => Math.round(a / step) * step;
const touches = (b, i) => b.a === i || b.b === i;
export const neighbors = (g, i) => g.bonds.filter((b) => touches(b, i)).map((b) => (b.a === i ? b.b : b.a));

export function validGraph(g) {
  if (!Array.isArray(g?.atoms) || !Array.isArray(g.bonds) || g.atoms.length > 512 || g.bonds.length > 768)
    return false;
  if (
    !g.atoms.every(
      (a) =>
        a &&
        elements.includes(a.el) &&
        Number.isInteger(a.charge) &&
        Math.abs(a.charge) <= 4 &&
        [a.x, a.y].every((n) => Number.isFinite(n) && Math.abs(n) < 1e6),
    )
  )
    return false;
  const pairs = new Set();
  return g.bonds.every((b) => {
    if (
      !b ||
      !bondTools.includes(b.kind) ||
      ![b.a, b.b].every((i) => Number.isInteger(i) && g.atoms[i]) ||
      b.a === b.b
    )
      return false;
    const key = [b.a, b.b].sort().join(':');
    if (pairs.has(key)) return false;
    pairs.add(key);
    return true;
  });
}

function nearest(g, p, radius, skip = -1) {
  let found = -1;
  g.atoms.forEach((a, i) => {
    const d = distance(a, p);
    if (i !== skip && d < radius) {
      found = i;
      radius = d;
    }
  });
  return found;
}

export function hitTest(g, p, tolerance = 11) {
  const atom = nearest(g, p, Math.min(LENGTH * 0.41, tolerance));
  let bond = -1;
  if (atom === -1)
    g.bonds.forEach(({ a, b }, i) => {
      const start = g.atoms[a],
        end = g.atoms[b];
      const dx = end.x - start.x,
        dy = end.y - start.y;
      const t = ((p.x - start.x) * dx + (p.y - start.y) * dy) / (dx * dx + dy * dy);
      if (!(t >= 0 && t <= 1)) return;
      const d = distance(p, { x: start.x + t * dx, y: start.y + t * dy });
      if (d < tolerance * 0.78) {
        bond = i;
        tolerance = d / 0.78;
      }
    });
  return { atom, bond };
}

function addAtom(g, point, el = 'C') {
  return g.atoms.push({ x: point.x, y: point.y, el, charge: 0 }) - 1;
}

function connect(g, a, b, kind, preserve = false) {
  if (a === b) return;
  const i = g.bonds.findIndex((bond) => touches(bond, a) && touches(bond, b));
  if (i < 0) g.bonds.push({ a, b, kind });
  else if (!preserve) g.bonds[i] = { a, b, kind };
}

// Grow a zigzag at 120 degrees, then bisect the widest free sector for branches.
function direction(g, index) {
  if (index < 0) return -turn / 12;
  const center = g.atoms[index];
  const ns = neighbors(g, index);
  const angles = ns.map((i) => angle(center, g.atoms[i])).sort((a, b) => a - b);
  if (!angles.length) return -turn / 12;
  if (angles.length === 1) {
    if (g.bonds.some((b) => touches(b, index) && b.kind === 'triple')) return angles[0] + Math.PI;
    const options = [angles[0] + turn / 3, angles[0] - turn / 3];
    const score = (a) => {
      const q = offset(center, a);
      return Math.abs(Math.sin(a)) + g.atoms.reduce((s, p) => s + Math.max(0, 1.6 - distance(q, p) / LENGTH), 0);
    };
    return score(options[0]) <= score(options[1]) ? options[0] : options[1];
  }
  let biggest = 0,
    best = 0;
  angles.forEach((a, i) => {
    const gap = (angles[i + 1] ?? angles[0] + turn) - a;
    if (gap > biggest + 0.0001) {
      biggest = gap;
      best = a + gap / 2;
    }
  });
  return best;
}

function ringPoints(g, hit, start, pointer, size) {
  const step = turn / size,
    radius = LENGTH / (2 * Math.sin(step / 2));
  if (hit.bond >= 0) {
    const { a, b } = g.bonds[hit.bond];
    const p = g.atoms[a],
      q = g.atoms[b],
      mid = midpoint(p, q);
    const normal = angle(p, q) + Math.PI / 2;
    const side = (pt) => (pt.x - mid.x) * Math.cos(normal) + (pt.y - mid.y) * Math.sin(normal);
    const crowd = [...neighbors(g, a), ...neighbors(g, b)].reduce((s, i) => s + side(g.atoms[i]), 0);
    const sign = pointer && Math.abs(side(pointer)) > 4 ? Math.sign(side(pointer)) : crowd > 0.01 ? -1 : 1;
    const center = offset(mid, normal, (sign * distance(p, q)) / (2 * Math.tan(step / 2)));
    return Array.from({ length: size }, (_, i) =>
      offset(center, angle(center, p) + sign * i * step, distance(center, p)),
    );
  }
  if (hit.atom >= 0) {
    const p = g.atoms[hit.atom];
    const dir = pointer ? snap(angle(p, pointer), turn / 24) : direction(g, hit.atom);
    const center = offset(p, dir, radius);
    return Array.from({ length: size }, (_, i) => offset(center, dir + Math.PI + i * step, radius));
  }
  const first = pointer ? snap(angle(start, pointer), turn / 24) : size === 4 ? -turn / 8 : -turn / 4;
  return Array.from({ length: size }, (_, i) => offset(start, first + i * step, radius));
}

function addRing(g, hit, start, pointer, tool) {
  // Attaching to an aromatic carbon must not create a five-valent spiro atom.
  // Extend by one bond when the current vertex cannot be shared.
  if (hit.atom >= 0) {
    const valence = g.bonds.reduce((n, b) => n + (touches(b, hit.atom) ? order(b.kind) : 0), 0);
    if (valence + (tool === 'benzene' ? 3 : 2) > 4) {
      const p = g.atoms[hit.atom];
      const dir = pointer ? snap(angle(p, pointer), turn / 24) : direction(g, hit.atom);
      const id = addAtom(g, offset(p, dir));
      connect(g, hit.atom, id, 'single');
      hit = { atom: id, bond: -1 };
      pointer = offset(g.atoms[id], dir);
    }
  }
  const points = ringPoints(g, hit, start, pointer, rings[tool]);
  const ids = points.map((pt) => {
    const i = nearest(g, pt, LENGTH * 0.29);
    return i < 0 ? addAtom(g, pt) : i;
  });
  // A fused aromatic ring may share either a single or double Kekulé bond.
  // Keep the existing edge and avoid giving its carbons a second double bond.
  const fused = hit.bond >= 0;
  const unsaturated = (id) => g.bonds.some((b) => touches(b, id) && order(b.kind) > 1);
  const conjugated = fused && (unsaturated(ids[0]) || unsaturated(ids[1]));
  if (fused && tool === 'benzene' && !conjugated) {
    g.bonds[hit.bond] = { ...g.bonds[hit.bond], kind: 'double' };
  }
  ids.forEach((id, i) => {
    const double = tool === 'benzene' && (fused ? i === 2 || i === 4 : i % 2 === 0);
    connect(g, id, ids[(i + 1) % ids.length], double ? 'double' : 'single', true);
  });
}

export function remove(g, ids, edge = -1) {
  const drop = new Set(ids);
  const keep = g.bonds.filter((b, i) => i !== edge && !drop.has(b.a) && !drop.has(b.b));
  // Deleting a terminal bond should not leave a hidden methane behind.
  if (edge >= 0) {
    const { a, b } = g.bonds[edge];
    for (const id of [a, b]) if (!keep.some((e) => touches(e, id))) drop.add(id);
  }
  const map = new Map();
  const atoms = g.atoms.filter((_, i) => {
    if (drop.has(i)) return false;
    map.set(i, map.size);
    return true;
  });
  return { atoms, bonds: keep.map((b) => ({ ...b, a: map.get(b.a), b: map.get(b.b) })) };
}

export function move(g, ids, dx, dy) {
  const chosen = new Set(ids);
  return { ...g, atoms: g.atoms.map((a, i) => (chosen.has(i) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) };
}

// A drag previews the very same operation that pointer-up commits. All
// operations are immutable so gesture cancellation never needs an inverse.
export function draw(original, tool, hit, start, pointer = null, free = false) {
  const g = { atoms: [...original.atoms], bonds: [...original.bonds] };
  const { atom, bond } = hit;
  if (tool === 'erase') return remove(g, atom < 0 ? [] : [atom], bond);
  if (tool in groups) {
    const root = atom < 0 ? addAtom(g, start) : atom;
    const dir = pointer ? snap(angle(g.atoms[root], pointer), turn / 24) : direction(g, root);
    const ids = [];
    for (const [parent, el, degrees = 0, kind = 'single', charge = 0] of groups[tool][1]) {
      const anchor = parent < 0 ? root : ids[parent];
      const idx = addAtom(g, offset(g.atoms[anchor], dir + (degrees * turn) / 360), el);
      g.atoms[idx].charge = charge;
      connect(g, anchor, idx, kind);
      ids.push(idx);
    }
    return g;
  }
  if (tool in rings) {
    addRing(g, hit, start, pointer, tool);
    return g;
  }
  if (tool === 'plus' || tool === 'minus') {
    if (atom >= 0) {
      const a = g.atoms[atom];
      g.atoms[atom] = { ...a, charge: Math.max(-4, Math.min(4, a.charge + (tool === 'plus' ? 1 : -1))) };
    }
    return g;
  }
  const element = elements.includes(tool);
  if (element && !pointer) {
    if (atom < 0) addAtom(g, start, tool);
    else g.atoms[atom] = { ...g.atoms[atom], el: tool };
    return g;
  }
  if (bond >= 0 && !element) {
    const old = g.bonds[bond];
    let kind = tool;
    if (tool === 'single' && ['single', 'double', 'triple'].includes(old.kind)) {
      kind = { single: 'double', double: 'triple', triple: 'single' }[old.kind];
    }
    const flip = (tool === 'up' || tool === 'down') && old.kind === tool;
    g.bonds[bond] = flip ? { a: old.b, b: old.a, kind } : { ...old, kind };
    return g;
  }
  const origin = atom < 0 ? start : g.atoms[atom];
  const a = atom < 0 ? addAtom(g, origin) : atom;
  const dir = pointer ? angle(origin, pointer) : direction(g, atom);
  if (tool === 'chain') {
    const n = pointer ? Math.min(32, Math.max(1, Math.round(distance(origin, pointer) / (LENGTH * 0.866)))) : 3;
    const axis = pointer ? snap(dir, turn / 12) : dir + turn / 12;
    let prev = a,
      point = origin;
    for (let i = 0; i < n; i++) {
      point = offset(point, axis + ((i % 2 ? 1 : -1) * turn) / 12);
      const next = nearest(g, point, LENGTH * 0.28, prev);
      const id = next < 0 ? addAtom(g, point) : next;
      connect(g, prev, id, 'single', true);
      prev = id;
    }
    return g;
  }
  const end = free && pointer ? pointer : offset(origin, pointer ? snap(dir, turn / 24) : dir);
  let b = pointer ? nearest(g, pointer, LENGTH * 0.38, a) : -1;
  if (b < 0) b = nearest(g, end, LENGTH * 0.3, a);
  if (b < 0) b = addAtom(g, end, element ? tool : 'C');
  connect(g, a, b, element ? 'single' : tool);
  return g;
}

export function bounds(g, padding = 30) {
  if (!g.atoms.length) return { x: -80, y: -60, width: 160, height: 120 };
  const xs = g.atoms.map((a) => a.x),
    ys = g.atoms.map((a) => a.y);
  const x = Math.min(...xs) - padding,
    y = Math.min(...ys) - padding;
  return { x, y, width: Math.max(...xs) + padding - x, height: Math.max(...ys) + padding - y };
}
