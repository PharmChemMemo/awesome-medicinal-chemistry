import { Molecule } from 'openchemlib';

// Canonical graph identity includes connectivity, bond orders, charges and stereochemistry.
// Never infer correctness from a molecular formula, an incomplete InChI or a parser failure.
function identity(smiles) {
  if (!smiles?.trim() || /[\s*>]/.test(smiles.trim())) return null;
  const molecule = Molecule.fromSmiles(smiles.trim());
  return molecule.getAllAtoms() ? molecule.getIDCode() : null;
}

export function gradeDrawing(input, target) {
  try {
    // A flat SMILES graph cannot distinguish cis/trans coordination around Pt.
    if (target?.includes('[Pt')) return 'error';
    const expected = identity(target);
    const actual = identity(input);
    if (!expected || !actual) return 'error';
    if (expected === actual) return 'correct';
    // The non-medical deck illustrates the parent without these counterions or water.
    // Only omit explicitly listed fragments from a reference, never from the answer.
    const parent = target.split('.').filter(s => !['O', '[Na]', '[H+]', '[Cl-]', 'C[S](O)(=O)=O', 'O[P](O)(O)=O'].includes(s));
    if (parent.length === 1 && target.includes('.') && identity(parent[0]) === actual) return 'correct';
    return 'incorrect';
  } catch {
    return 'error';
  }
}
