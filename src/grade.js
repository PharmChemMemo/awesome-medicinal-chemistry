import { Molecule } from 'openchemlib';

// Drop only standalone, neutral water. Every other fragment and its
// multiplicity are part of the salt, including organic counterions.
export function withoutWater(smiles) {
  const fragments = smiles.split('.').filter(s => !['O', '[OH2]', '[H]O[H]', '[H][O][H]'].includes(s));
  return fragments.join('.') || smiles;
}

// Canonical graph identity includes connectivity, bond orders, charges and stereochemistry.
// Never infer correctness from a molecular formula, an incomplete InChI or a parser failure.
function identity(smiles) {
  if (!smiles?.trim() || /[\s*>]/.test(smiles.trim())) return null;
  const molecule = Molecule.fromSmiles(withoutWater(smiles.trim()));
  return molecule.getAllAtoms() ? molecule.getIDCode() : null;
}

export function gradeDrawing(input, target) {
  try {
    // A flat SMILES graph cannot distinguish cis/trans coordination around Pt.
    if (target?.includes('[Pt')) return 'error';
    const expected = identity(target);
    const actual = identity(input);
    if (!expected || !actual) return 'error';
    return expected === actual ? 'correct' : 'incorrect';
  } catch {
    return 'error';
  }
}
