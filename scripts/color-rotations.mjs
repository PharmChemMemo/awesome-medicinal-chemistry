import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureImage } from '../src/imageOptions.js';

// RDKit has already rotated the molecular coordinates and laid out upright
// labels. Restore the element colors without rotating the SVG or its text.
const label = /<path class='atom-(\d+)' d='([^']+)' fill='(#[\da-fA-F]{6})'/g;

// RDKit may renumber atoms between exports (e.g. naproxen). Match an
// alternate index only if the glyphs have a single unambiguous color.
function labels(svg) {
  const atoms = new Map();
  for (const [, id, path, fill] of svg.matchAll(label)) {
    if (!atoms.has(id)) atoms.set(id, { fill, glyphs: [] });
    atoms.get(id).glyphs.push(path.replace(/[^A-Za-z]/g, ''));
  }
  for (const atom of atoms.values()) atom.shape = atom.glyphs.sort().join('/');
  return atoms;
}

export function colorLabels(original, rotated, file) {
  const source = labels(original);
  const target = labels(rotated);
  const colors = new Map();
  if (source.size !== target.size) throw Error(`Mismatched atom labels in ${file}`);
  for (const [id, { shape }] of target) {
    const same = source.get(id);
    if (same?.shape === shape) {
      colors.set(id, same.fill);
    } else {
      const matches = [...source.values()].filter(atom => atom.shape === shape);
      const fills = new Set(matches.map(atom => atom.fill));
      if (fills.size !== 1) throw Error(`Cannot match atom ${id} in ${file}`);
      colors.set(id, matches[0].fill);
    }
  }
  return rotated.replace(label, (path, id, _, fill) => path.replace(fill, colors.get(id)));
}

export function colorRotations() {
  const variants = new Map();
  const read = file => readFileSync(join('public', file), 'utf8');
  return {
    name: 'color-rotations',
    configResolved() {
      for (const file of ['data', '非药化专业']) {
        const cards = JSON.parse(readFileSync(`src/${file}.json`, 'utf8'));
        for (const { image } of cards) {
          for (const angle of [90, 180, 270]) {
            const mono = structureImage(image, angle, true);
            variants.set(structureImage(image, angle, false), () => colorLabels(read(image), read(mono), mono));
          }
        }
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const render = variants.get(req.url.split('?')[0]);
        if (!render) return next();
        res.setHeader('Content-Type', 'image/svg+xml');
        res.end(render());
      });
    },
    generateBundle() {
      const errors = [];
      for (const [path, render] of variants) {
        try {
          this.emitFile({ type: 'asset', fileName: path.slice(1), source: render() });
        } catch (error) {
          errors.push(error.message);
        }
      }
      if (errors.length) throw Error(errors.join('\n'));
    },
  };
}
