import { imageOptions, pickRotation } from './imageOptions.js';

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// Some chapters share a drug or show the same free base under different names.
function distinct(cards, exclude = []) {
  const names = new Set(), structures = new Set();
  const take = card => {
    if (names.has(card.cn) || structures.has(card.smiles)) return false;
    names.add(card.cn);
    structures.add(card.smiles);
    return true;
  };
  exclude.forEach(take);
  return cards.filter(take);
}

export function generateOptions(correct, pool, count = 3) {
  const candidates = shuffle([...pool]).sort((a, b) =>
    Number(b.chapter === correct.chapter) - Number(a.chapter === correct.chapter));
  return shuffle([correct, ...distinct(candidates, [correct]).slice(0, count)]);
}

export function examPool(cards, disabled, chapters, onlyMaster) {
  const eligible = cards.filter(c => chapters.includes(c.chapter) &&
    !disabled.includes(c.id) && (!onlyMaster || c.type === 'master'));
  return distinct(eligible.sort((a, b) => Number(b.type === 'master') - Number(a.type === 'master')));
}

export function createExam(pool, config) {
  const { nameQuestionCount: names, structureQuestionCount: drawings } = config;
  const options = imageOptions(config.imageOptions ?? config.useRealisticMode);
  if (!options) throw Error('Invalid exam image options');
  const structures = shuffle(pool.filter(c => c.type === 'master')).slice(0, drawings);
  const questions = shuffle(pool.filter(c => !structures.includes(c))).slice(0, names);
  if (structures.length !== drawings || questions.length !== names) throw Error('Insufficient questions');
  return {
    imageOptions: options, part: 'name', index: 0,
    name: questions.map(c => ({ id: c.id, rotation: pickRotation(options.randomRotation) })),
    structure: structures.map(c => c.id),
    answers: { name: Array(names).fill(''), structure: Array(drawings).fill(false) },
  };
}

export function readExam(raw, cards, disabled) {
  try {
    const draft = JSON.parse(raw);
    const { useRealisticMode, ...rest } = draft;
    const { name, structure, part, index, answers } = rest;
    const options = imageOptions(rest.imageOptions ?? useRealisticMode);
    const enabled = new Map(cards.filter(c => !disabled.includes(c.id)).map(c => [c.id, c]));
    if (!['name', 'structure'].includes(part) || !Number.isInteger(index) || index < 0 ||
      !Array.isArray(name) || !Array.isArray(structure) || !draft[part][index] ||
      !name.length || !structure.length || name.length > 20 || structure.length > 10 ||
      !options ||
      !name.every(q => enabled.has(q.id) && [0, 90, 180, 270].includes(q.rotation)) ||
      !structure.every(id => enabled.get(id)?.type === 'master') ||
      new Set([...name.map(q => q.id), ...structure]).size !== name.length + structure.length ||
      !Array.isArray(answers.name) || answers.name.length !== name.length ||
      !Array.isArray(answers.structure) || answers.structure.length !== structure.length ||
      !answers.name.every(a => typeof a === 'string') || !answers.structure.every(a => typeof a === 'boolean')) return null;
    return { ...rest, imageOptions: options };
  } catch { return null; }
}

export function gradeName(answer, expected) {
  const clean = value => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  return !!clean(answer) && clean(answer) === clean(expected);
}
