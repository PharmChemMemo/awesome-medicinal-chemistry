import { readFileSync, readdirSync, statSync } from 'node:fs';
import { audit } from './audit-structures.mjs';

const datasets = [
  { file: 'data.json', directory: 'images' },
  { file: '非药化专业.json', directory: 'images_non_med' },
];
const rotations = ['', '_r90', '_r180', '_r270'];
const dist = new URL('../dist/', import.meta.url);
const errors = [];
let cardCount = 0;

function checkAsset(path, source) {
  const file = new URL(`.${path}`, dist);
  if (!file.href.startsWith(dist.href) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
    errors.push(`Missing ${path} for ${source}`);
  } else if (path.endsWith('.svg')) {
    try {
      const { contacts, crossings } = audit(readFileSync(file, 'utf8'));
      if (contacts.length || crossings.length) {
        errors.push(`${path} (${source}): review ${[...contacts, ...crossings].join(', ')}`);
      }
    } catch (error) {
      errors.push(`${path} (${source}): ${error.message}`);
    }
  }
}

for (const { file, directory } of datasets) {
  const cards = JSON.parse(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'));
  const prefix = `/assets/${directory}/`;

  for (const card of cards) {
    const source = `card ${card.id} in ${file}`;
    const image = typeof card.image === 'string' ? card.image.split(/[?#]/, 1)[0] : '';
    cardCount++;

    if (!image.startsWith(prefix) || !image.endsWith('.svg')) {
      errors.push(`Expected an SVG under ${prefix} for ${source}`);
      continue;
    }

    const name = image.slice(prefix.length).replace(/\.svg$/, '');
    for (const rotation of rotations) {
      checkAsset(`${prefix}${name}${rotation}.svg`, source);
      checkAsset(`/assets/${directory}_mono/${name}${rotation}.svg`, source);
    }
  }
}

const files = readdirSync(new URL('assets/', dist));
for (const ext of ['js','css']) {
  if (!files.some(name => name.startsWith('DrawingTask-') && name.endsWith('.' + ext))) {
    errors.push('Missing offline drawing editor .' + ext);
  }
}
checkAsset('/licenses/OpenChemLib.txt', 'the chemistry library');

for (const icon of ['amc-butterfly.webp', 'favicon.ico', 'apple-touch-icon.png']) {
  checkAsset(`/${icon}`, 'site branding');
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Verified production assets for ${cardCount} cards and the offline drawing editor.`);
}
