import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { structureImage } from '../src/imageOptions.js';

// RDKit has already rotated the molecular coordinates and laid out upright
// labels. Restore the element colors without rotating the SVG or its text.
const label = /<path class='atom-(\d+)' d='([^']+)' fill='(#[\da-fA-F]{6})'/g;

export function colorLabels(original, rotated, file) {
  const colors = new Map();
  for (const [, id, , fill] of original.matchAll(label)) colors.set(id, fill);
  const seen = new Set();
  const result = rotated.replace(label, (path, id, _, fill) => {
    if (!colors.has(id)) throw Error(`Unknown atom ${id} in ${file}`);
    seen.add(id);
    return path.replace(fill, colors.get(id));
  });
  if (seen.size !== colors.size) throw Error(`Mismatched atom labels in ${file}`);
  return result;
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
