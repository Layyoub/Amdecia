import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const required = [
  '../reference/synoptique-capot-ar.seed.json',
  '../reference/synoptique-reference-render.png',
  '../reference/Synoptique_-_Capot_AR_DN-15_V2.xls',
];
const missing = required.filter(path => !existsSync(new URL(path, import.meta.url)));
const available = (command) => spawnSync(command, ['--version'], { stdio: 'ignore' }).status === 0;
if (missing.length) {
  console.log('Fidelity checks not run: missing reference inputs:');
  for (const path of missing) console.log(`  ${path}`);
  process.exit(0);
}
console.log('Reference inputs found. Pixel/Excel fidelity comparison is not implemented in this scaffold yet.');
console.log(`LibreOffice available: ${available('soffice') ? 'yes' : 'no'}`);
console.log(`Poppler available: ${available('pdftoppm') ? 'yes' : 'no'}`);
