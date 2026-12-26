import { bounds, distance, midpoint, order, neighbors, validGraph } from './graph.js';

export const ink = {
  N: '#2459cd',
  O: '#d83247',
  F: '#087947',
  Cl: '#087947',
  Br: '#a74222',
  I: '#8242bd',
  S: '#a16b00',
  P: '#c55210',
  B: '#b34776',
  Na: '#7452aa',
  H: '#46566c',
};
const charcoal = '#202b41';

function hydrogenCount(atom, used) {
  const { el, charge } = atom;
  const valences = { N: [3], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1], B: [3], Si: [4] };
  const valence = valences[el]?.map((n) => n + (el === 'B' ? -charge : charge)).find((n) => n >= used);
  return valence ? valence - used : 0;
}

// A shortest path around the opposite side puts the secondary line inside
// the ring, regardless of the order in which the user drew its edges.
function inside(g, edge, nx, ny) {
  const { a, b } = edge;
  const queue = [[a]],
    seen = new Set([a]);
  for (const path of queue) {
    const last = path[path.length - 1];
    for (const next of neighbors(g, last)) {
      if (seen.has(next) || (last === a && next === b)) continue;
      if (next === b) {
        const start = g.atoms[a];
        return Math.sign(
          path.reduce((sum, i) => sum + (g.atoms[i].x - start.x) * nx + (g.atoms[i].y - start.y) * ny, 0),
        );
      }
      seen.add(next);
      queue.push([...path, next]);
    }
  }
  return 0;
}

function Edge({ g, bond, color }) {
  const { a, b, kind } = bond;
  const p = g.atoms[a],
    q = g.atoms[b];
  const len = Math.max(1, distance(p, q));
  const dx = (q.x - p.x) / len,
    dy = (q.y - p.y) / len;
  const nx = -dy,
    ny = dx;
  const point = (t, d) => [p.x + dx * t + nx * d, p.y + dy * t + ny * d].join(',');
  const line = (d = 0, end = d, pad = 0) => <path d={'M' + point(pad, d) + ' L' + point(len - pad, end)} />;
  const side = kind === 'double' && inside(g, bond, nx, ny);
  return (
    <g stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" data-bond={kind}>
      {kind === 'up' ? (
        <polygon
          points={[point(0, -0.65), point(len, -5), point(len, 5), point(0, 0.65)].join(' ')}
          fill={color}
          stroke="none"
        />
      ) : kind === 'down' ? (
        Array.from({ length: 8 }, (_, i) => {
          const d = 0.45 + 0.6 * i,
            t = (len * (i + 0.5)) / 8;
          return <path key={i} strokeWidth="1.7" d={'M' + point(t, -d) + ' L' + point(t, d)} />;
        })
      ) : kind === 'triple' ? (
        <>
          {line(-5)}
          {line()}
          {line(5)}
        </>
      ) : kind === 'cross' ? (
        <>
          {line(-3, 3)}
          {line(3, -3)}
        </>
      ) : kind === 'double' ? (
        side ? (
          <>
            {line()}
            {line(side * 5.6, side * 5.6, 5)}
          </>
        ) : (
          <>
            {line(-2.7)}
            {line(2.7)}
          </>
        )
      ) : (
        line()
      )}
    </g>
  );
}

function Label({ g, atom, index, color }) {
  const { x, y, el, charge } = atom;
  const ns = neighbors(g, index);
  if (el === 'C' && ns.length && !charge) return null;
  const used = g.bonds.reduce((s, b) => s + (b.a === index || b.b === index ? order(b.kind) : 0), 0);
  const h = hydrogenCount(atom, used);
  const sign = charge ? (Math.abs(charge) > 1 ? Math.abs(charge) : '') + (charge > 0 ? '⁺' : '⁻') : '';
  const left = ns.length && ns.reduce((s, i) => s + g.atoms[i].x - x, 0) > 2;
  const above = ns.reduce((s, i) => s + g.atoms[i].y - y, 0) > 0;
  const vertical =
    ns.length > 1 && ns.some((i) => g.atoms[i].x - x > 12) && ns.some((i) => g.atoms[i].x - x < -12);
  const dir = left ? -1 : 1;
  const extra = h > 1 ? 4 : 0;
  const hx = vertical ? 0 : dir * ((el.length === 1 ? 13 : 18) + (left ? extra : 0));
  return (
    <g
      transform={'translate(' + x + ',' + y + ')'}
      textAnchor="middle"
      fontSize="17"
      fontFamily="Arial, sans-serif"
      fontWeight="600"
      fill={color || ink[el] || charcoal}
      stroke="white"
      strokeWidth="4"
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      <rect
        x={el.length === 1 ? -7 : -10}
        width={el.length === 1 ? 14 : 20}
        y="-8"
        height="16"
        fill="white"
        stroke="none"
      />
      <text y="6">{el}</text>
      {h > 0 && (
        <text x={hx} y={vertical ? (above ? -10 : 22) : 6}>
          H
          {h > 1 && (
            <tspan dy="4" fontSize="11">
              {h}
            </tspan>
          )}
        </text>
      )}
      {charge !== 0 && (
        <text fontSize="17" x={(h && !left && !vertical ? 22 + extra * 2 : 11) + (el.length - 1) * 5} y="-3">
          {sign}
        </text>
      )}
    </g>
  );
}

export function Structure({ g, selected = [], hover, preview = false }) {
  const hot = hover?.bond >= 0 ? g.bonds[hover.bond] : null;
  const accent = '#5456e9';
  return (
    <g pointerEvents="none">
      {hot && (
        <line
          x1={g.atoms[hot.a].x}
          x2={g.atoms[hot.b].x}
          y1={g.atoms[hot.a].y}
          y2={g.atoms[hot.b].y}
          stroke="#dadaff"
          strokeWidth="13"
          strokeLinecap="round"
        />
      )}
      {g.atoms.map(
        (a, i) =>
          (selected.includes(i) || i === hover?.atom) && (
            <circle key={i} cx={a.x} cy={a.y} r="11" stroke="#8588fc" fill="#e5e7ff" />
          ),
      )}
      {g.bonds.map((b, i) => (
        <Edge
          key={i}
          g={g}
          bond={b}
          color={preview || hot === b || (selected.includes(b.a) && selected.includes(b.b)) ? accent : charcoal}
        />
      ))}
      {g.atoms.map((a, i) => (
        <Label key={i} g={g} atom={a} index={i} color={preview ? accent : null} />
      ))}
    </g>
  );
}

export function Snapshot({ graph }) {
  if (!validGraph(graph) || !graph.atoms.length)
    return <span className="text-sm text-slate-400">未在画板作答</span>;
  const { x, y, width, height } = bounds(graph, 38);
  const center = midpoint({ x, y }, { x: x + width, y: y + height });
  const w = Math.max(width, 200),
    h = Math.max(height, 145);
  return (
    <svg
      className="w-full h-full"
      role="img"
      aria-label="你画的结构"
      viewBox={[center.x - w / 2, center.y - h / 2, w, h].join(' ')}
    >
      <Structure g={graph} />
    </svg>
  );
}
