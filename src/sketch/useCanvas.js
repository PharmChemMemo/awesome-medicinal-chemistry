import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  bounds,
  distance,
  draw,
  elements,
  emptyGraph,
  hitTest,
  midpoint,
  move,
  remove,
  validGraph,
} from './graph.js';
import { cleanDrawing, molecule, parseDrawing } from './chemistry.js';

const identity = { x: 0, y: 0, k: 1 };
const clamp = (k) => Math.min(4, Math.max(0.18, k));
const world = (p, v) => ({ x: (p.x - v.x) / v.k, y: (p.y - v.y) / v.k });
function zoomAt(v, anchor, scale, next = anchor) {
  const fixed = world(anchor, v);
  const k = clamp(v.k * scale);
  return { x: next.x - fixed.x * k, y: next.y - fixed.y * k, k };
}

const shortcuts = {
  1: 'single',
  2: 'double',
  3: 'triple',
  4: 'up',
  5: 'down',
  6: 'benzene',
  7: 'hexagon',
  8: 'pentagon',
  v: 'select',
  e: 'erase',
  z: 'chain',
  '+': 'plus',
  '=': 'plus',
  '-': 'minus',
  l: 'Cl',
  r: 'Br',
};
export function useCanvas({ initial, onEdit, enabled, message, close }) {
  const [g, setGraph] = useState(() => (validGraph(initial) ? initial : emptyGraph()));
  const [tool, setTool] = useState('single');
  const [selected, setSelected] = useState([]);
  const [hover, setHover] = useState(null);
  const [draft, setDraft] = useState(null);
  const [box, setBox] = useState(null);
  const [view, setView] = useState(identity);
  const svg = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const undoStack = useRef([]),
    redoStack = useRef([]);
  const space = useRef(false);
  const [panning, setPanning] = useState(false);

  function fit(graph = g) {
    if (!graph.atoms.length || !svg.current) return setView(identity);
    const { width, height } = svg.current.getBoundingClientRect();
    const b = bounds(graph, 40);
    const k = Math.min(1.35, clamp(Math.min(width / b.width, (height - 38) / b.height)));
    setView({ x: -(b.x + b.width / 2) * k, y: -(b.y + b.height / 2) * k - 8, k });
  }
  const latest = useRef(g);
  const lastSize = useRef(null);
  useLayoutEffect(() => {
    latest.current = g;
  }, [g]);
  useLayoutEffect(() => {
    if (!svg.current || !enabled) return;
    const observer = new ResizeObserver(() => {
      // Refit after a rotation, expansion or split-screen resize.
      const node = svg.current;
      if (!node || gesture.current || !node.clientWidth) return;
      const { clientWidth: w, clientHeight: h } = node;
      const prev = lastSize.current;
      if (!prev || prev.w !== w || Math.abs(prev.h - h) > 64) fit(latest.current);
      lastSize.current = { w, h };
    });
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, [enabled]);

  function cancel() {
    pointers.current.clear();
    gesture.current = null;
    setHover(null);
    setDraft(null);
    setBox(null);
  }
  function choose(next) {
    cancel();
    setTool(next);
    if (next !== 'select') setSelected([]);
  }
  function replace(graph) {
    cancel();
    setGraph(graph);
    setSelected([]);
    onEdit(graph);
  }
  function commit(graph) {
    if (!validGraph(graph)) {
      message('结构过大或格式异常');
      return;
    }
    if (graph === g || JSON.stringify(g) === JSON.stringify(graph)) return;
    undoStack.current.push(g);
    if (undoStack.current.length > 80) undoStack.current.shift();
    redoStack.current = [];
    replace(graph);
  }
  function history(redo) {
    const from = redo ? redoStack : undoStack,
      to = redo ? undoStack : redoStack;
    if (!from.current.length) return;
    to.current.push(g);
    const next = from.current.pop();
    replace(next);
    if (next.atoms.length && !g.atoms.length) fit(next);
  }
  function clean() {
    try {
      const graph = cleanDrawing(g);
      commit(graph);
      fit(graph);
    } catch {
      message('无法在保留构型的情况下整理，请检查结构');
    }
  }
  function reset() {
    commit(emptyGraph());
    setView(identity);
    choose('single');
  }
  function point(e) {
    const rect = svg.current.getBoundingClientRect();
    return { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 };
  }
  function hit(p, touch) {
    return hitTest(g, p, Math.min(19, (touch ? 17 : 11) / view.k));
  }
  function down(e) {
    if (!enabled || ![0, 1, 2].includes(e.button)) return;
    e.preventDefault();
    svg.current.focus({ preventScroll: true });
    svg.current.setPointerCapture(e.pointerId);
    const pos = point(e),
      pts = pointers.current;
    pts.set(e.pointerId, pos);
    if (pts.size >= 2) {
      const [a, b] = pts.values();
      gesture.current = { mode: 'pinch', anchor: midpoint(a, b), dist: Math.max(1, distance(a, b)), view };
      setDraft(null);
      setBox(null);
      setHover(null);
      return;
    }
    const touch = e.pointerType === 'touch',
      start = world(pos, view);
    const at = hit(start, touch);
    const mode = e.button === 1 || space.current ? 'pan' : e.button === 2 ? 'erase' : tool;
    let ids = [];
    if (mode === 'select') {
      if (at.atom >= 0) ids = selected.includes(at.atom) ? selected : [at.atom];
      if (at.bond >= 0) {
        const { a, b } = g.bonds[at.bond];
        ids = selected.includes(a) && selected.includes(b) ? selected : [a, b];
      }
      if (e.shiftKey) ids = [...new Set([...selected, ...ids])];
      setSelected(ids);
    }
    gesture.current = { mode, start, pos, view, at, ids, touch };
    setHover(at);
  }

  function motion(e, finish = false) {
    if (!enabled) return;
    const pos = point(e),
      pts = pointers.current,
      s = gesture.current;
    if (!pts.has(e.pointerId) || !s) {
      if (!finish && !s && e.pointerType !== 'touch') setHover(hit(world(pos, view), false));
      return;
    }
    pts.set(e.pointerId, pos);
    if (s.mode === 'pinch') {
      const [a, b] = pts.values();
      if (b) setView(zoomAt(s.view, s.anchor, distance(a, b) / s.dist, midpoint(a, b)));
      return;
    }
    const { mode, start, at, ids } = s;
    const p = world(pos, s.view);
    const moved = distance(pos, s.pos) > (s.touch ? 8 : 4);
    if (mode === 'pan') {
      setView({ ...s.view, x: s.view.x + pos.x - s.pos.x, y: s.view.y + pos.y - s.pos.y });
      return;
    }
    if (mode === 'select') {
      if (!moved) return;
      if (ids.length) {
        const next = move(g, ids, p.x - start.x, p.y - start.y);
        if (finish) {
          commit(next);
          setSelected(ids);
        } else setDraft(next);
      } else {
        const x = Math.min(start.x, p.x),
          y = Math.min(start.y, p.y);
        const width = Math.abs(p.x - start.x),
          height = Math.abs(p.y - start.y);
        setBox({ x, y, width, height });
        setSelected(
          g.atoms.flatMap((a, i) => (a.x >= x && a.y >= y && a.x <= x + width && a.y <= y + height ? [i] : [])),
        );
      }
      return;
    }
    if (!finish && !moved) {
      setDraft(null);
      return;
    }
    if (at.atom >= 0 && moved && distance(g.atoms[at.atom], p) < 10 / view.k) {
      setDraft(null);
      return;
    }
    const next = draw(g, mode, at, start, moved ? p : null, e.altKey);
    if (finish) commit(next);
    else {
      setDraft(next);
      setHover(null);
    }
  }
  function up(e) {
    if (!pointers.current.has(e.pointerId)) return;
    motion(e, true);
    // Lifting either finger ends the entire pinch. A remaining finger cannot
    // accidentally place an atom or finish the interrupted pen stroke.
    cancel();
  }

  useEffect(() => {
    if (!enabled) {
      cancel();
      space.current = false;
      setPanning(false);
    }
  }, [enabled]);

  useEffect(() => {
    const surface = svg.current;
    if (!enabled || !surface) return;
    function wheel(e) {
      e.preventDefault();
      if (!gesture.current) setView(zoomAt(view, point(e), Math.exp(-e.deltaY * 0.002)));
    }
    function keys(e) {
      if (e.target.closest?.('select, input, textarea, [contenteditable]') || e.isComposing) return;
      const key = e.key.toLowerCase();
      const meta = e.ctrlKey || e.metaKey;
      if (key === 'escape') {
        cancel();
        close();
        choose('single');
        return;
      }
      if (key === ' ' && !e.target.closest?.('button')) {
        space.current = true;
        setPanning(true);
        e.preventDefault();
        return;
      }
      if (gesture.current) return;
      if (meta && (key === 'z' || key === 'y')) history(e.shiftKey || key === 'y');
      else if (meta && key === 'a') {
        choose('select');
        setSelected(g.atoms.map((_, i) => i));
      } else if (meta) return;
      else if (key === 'delete' || key === 'backspace') {
        if (selected.length) commit(remove(g, selected));
        else if (hover) commit(draw(g, 'erase', hover, { x: 0, y: 0 }));
      } else if (key === '0') fit();
      else {
        const next = shortcuts[key] || elements.find((el) => el.toLowerCase() === key);
        if (!next) return;
        if (
          hover &&
          ((hover.atom >= 0 && (elements.includes(next) || ['plus', 'minus'].includes(next))) ||
            (hover.bond >= 0 && ['single', 'double', 'triple', 'up', 'down'].includes(next)))
        ) {
          commit(draw(g, next, hover, { x: 0, y: 0 }));
          setHover(hover);
        } else choose(next);
      }
      e.preventDefault();
    }
    function release(e) {
      if (!e || e.key === ' ') {
        space.current = false;
        setPanning(false);
      }
    }
    function blur() {
      release();
      cancel();
    }
    function paste(e) {
      if (e.target.closest?.('input,textarea,[contenteditable]')) return;
      e.preventDefault();
      try {
        const next = parseDrawing(e.clipboardData.getData('text/plain'));
        commit(next);
        fit(next);
      } catch {
        message('无法读取这条 SMILES，已保留原图');
      }
    }
    function copy(e) {
      if (!g.atoms.length || window.getSelection()?.toString()) return;
      try {
        e.clipboardData.setData('text/plain', molecule(g).toIsomericSmiles());
        e.preventDefault();
        message('已复制结构的 SMILES');
      } catch {
        message('无法复制，请检查结构');
      }
    }
    surface.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', keys);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', blur);
    window.addEventListener('paste', paste);
    window.addEventListener('copy', copy);
    return () => {
      surface.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', keys);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', blur);
      window.removeEventListener('paste', paste);
      window.removeEventListener('copy', copy);
    };
  });
  return {
    g,
    tool,
    choose,
    view,
    hover,
    draft,
    box,
    selected,
    panning,
    canUndo: !!undoStack.current.length,
    canRedo: !!redoStack.current.length,
    undo: () => history(false),
    redo: () => history(true),
    fit: () => fit(),
    reset,
    clean,
    zoom: (n) => setView(zoomAt(view, { x: 0, y: 0 }, n)),
    deleteSelection: () => commit(remove(g, selected)),
    handlers: {
      ref: svg,
      onPointerDown: down,
      onPointerMove: (e) => motion(e),
      onPointerUp: up,
      onPointerCancel: cancel,
      onPointerLeave: () => setHover(null),
      onContextMenu: (e) => e.preventDefault(),
    },
  };
}
