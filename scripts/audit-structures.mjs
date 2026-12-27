// Audit RDKit SVG geometry. Bond crossings are review candidates, not evidence
// that the underlying molecule is wrong (e.g. a projected bridged ring).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const point = (x, y) => ({ x, y });
function contours(d) {
  // Paths from RDKit's outlined font use absolute coordinates. Reject other
  // commands so that a renderer change can't turn into a false all-clear.
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/g);
  let i = 0, current;
  const output = [];
  const read = () => point(Number(tokens[i++]), Number(tokens[i++]));
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M') {
      current = [read()];
      output.push(current);
    } else if (command === 'L') current.push(read());
    else if (command === 'Q') {
      const a = current.at(-1), b = read(), c = read();
      for (let k = 1; k <= 8; k++) {
        const t = k / 8, u = 1 - t;
        current.push(point(u*u*a.x + 2*u*t*b.x + t*t*c.x, u*u*a.y + 2*u*t*b.y + t*t*c.y));
      }
    } else if (command !== 'Z' && command !== 'z') throw Error('Unsupported path command ' + command);
  }
  return output;
}

function shape(rings, id, atoms) {
  const points = rings.flat();
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const bounds = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (!bounds.every(Number.isFinite)) throw Error('Invalid SVG coordinates');
  return { id, atoms, rings, bounds };
}

// The thin crossbars of a dashed wedge are separate paths. Keep their
// actual widths and gaps instead of testing the entire wedge bounding box.
function stroke(a, b, width) {
  const length = Math.hypot(b.x-a.x, b.y-a.y);
  const dx = (b.y-a.y) * width / (2 * length), dy = (a.x-b.x) * width / (2 * length);
  return [point(a.x+dx,a.y+dy), point(b.x+dx,b.y+dy), point(b.x-dx,b.y-dy), point(a.x-dx,a.y-dy)];
}

function side(a, b, p) {
  return (b.x-a.x) * (p.y-a.y) - (b.y-a.y) * (p.x-a.x);
}
function inside(p, rings) {
  let odd = false;
  for (const ring of rings) {
    let a = ring.at(-1);
    for (const b of ring) {
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y) + a.x) odd = !odd;
      a = b;
    }
  }
  return odd;
}
function overlaps(a, b) {
  const [l,r,t,d] = a.bounds, [x,y,u,v] = b.bounds;
  if (l >= y || x >= r || t >= v || u >= d) return false;
  for (const ring of a.rings) {
    if (inside(ring[0], b.rings)) return true;
    let p = ring.at(-1);
    for (const q of ring) {
      for (const other of b.rings) {
        let s = other.at(-1);
        for (const e of other) {
          if (side(p,q,s)*side(p,q,e) < 0 && side(s,e,p)*side(s,e,q) < 0) return true;
          s = e;
        }
      }
      p = q;
    }
  }
  return b.rings.some(ring => inside(ring[0], a.rings));
}

export function audit(svg) {
  const labels = [], bonds = [], annotations = [];
  if (/<text\b/i.test(svg)) throw Error('Expected outlined RDKit labels');
  for (const [, name, d, style] of svg.matchAll(/<path class='([^']+)' d='([^']+)'([^>]*)>/g)) {
    if (/^atom-\d+$/.test(name)) {
      if (style.includes('stroke:#FF0000')) throw Error('RDKit flagged close contacts at ' + name);
      labels.push(shape(contours(d), name));
    } else if (name === 'CIP_Code' || name === 'note') {
      // RDKit writes (E)/(Z) as three separate outlined glyphs. Only
      // parentheses, E and Z are expected in the shipped structures.
      annotations.push(d.replace(/[^A-Za-z]/g, ''));
      labels.push(shape(contours(d), name));
    } else if (name.startsWith('bond-')) {
      const [id, ...atoms] = name.split(' ');
      const rings = contours(d);
      const width = Number(/stroke-width:([\d.]+)/.exec(style)?.[1]);
      for (const ring of rings) {
        if (!style.includes('fill:none')) bonds.push(shape([ring], id, atoms));
        if (!width) continue;
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i-1], b = ring[i];
          if (a.x !== b.x || a.y !== b.y) bonds.push(shape([stroke(a,b,width)], id, atoms));
        }
      }
    }
  }
  for (let i = 0; i < annotations.length; i += 3) {
    const paren = 'MQQLQQQQLQQ';
    const letter = annotations[i + 1];
    if (annotations[i] !== paren || annotations[i + 2] !== paren ||
        !['MLLLLLLLLLLLL', 'MLLLLLLLLLL'].includes(letter)) {
      throw Error('Unexpected stereochemical annotation (check R/S)');
    }
  }
  if (!bonds.length) throw Error('No RDKit bonds');
  const contacts = new Set(), crossings = new Set();
  for (const [i, label] of labels.entries()) {
    for (const b of bonds) if (overlaps(label,b)) contacts.add(label.id + '/' + b.id);
    for (const b of labels.slice(i+1)) if (overlaps(label,b)) contacts.add(label.id + '/' + b.id);
  }
  for (const [i, a] of bonds.entries()) {
    for (let j = i+1; j < bonds.length; j++) {
      const b = bonds[j];
      if (a.id === b.id || a.atoms.some(id => b.atoms.includes(id))) continue;
      if (overlaps(a,b)) crossings.add(a.id + '/' + b.id);
    }
  }
  return { contacts: [...contacts], crossings: [...crossings] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] || 'public/assets';
  let count = 0, failures = 0;
  for (const name of readdirSync(root, { recursive: true }).sort()) {
    if (!name.endsWith('.svg') || /^butterfly-[^/]+\.svg$/.test(name)) continue;
    try {
      const result = audit(readFileSync(join(root, name), 'utf8'));
      count++;
      if (result.contacts.length || result.crossings.length) {
        console.error(JSON.stringify({ name, ...result }));
        failures++;
      }
    } catch (error) {
      console.error(name, error.message);
      failures++;
    }
  }
  console.error({ count, failures });
  if (!count || failures) process.exitCode = 1;
}
