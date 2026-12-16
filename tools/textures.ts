// Prepara le texture PBR scaricate da ambientCG (zip 1K-JPG estratti) per il gioco.
// Uso: node tools/textures.ts <cartella-con-gli-asset-estratti>
// Colore 1024 px, normal e roughness 512 px (memoria contenuta su iPhone).
import sharp from 'sharp';
import { mkdirSync, existsSync } from 'node:fs';

const src = process.argv[2];
if (!src) throw new Error('indica la cartella sorgente');
const OUT = 'public/assets/tex';
mkdirSync(OUT, { recursive: true });

// nome nel gioco -> asset ambientCG
const SET: Record<string, string> = {
  asphalt: 'Asphalt031',
  plaster: 'Plaster002',
  roof: 'RoofingTiles006',
  paving: 'PavingStones070',
  grass: 'Grass004',
  concrete: 'Concrete034',
  soil: 'Ground048',
};

// per il suolo basta il colore (il materiale del terreno mescola solo le tinte)
const COLOR_ONLY = new Set(['grass', 'concrete', 'soil']);

for (const [name, id] of Object.entries(SET)) {
  const base = `${src}/${id}/${id}_1K-JPG`;
  const jobs: [string, string, number][] = [
    ['Color', 'c', 1024],
    ['NormalGL', 'n', 512],
    ['Roughness', 'r', 512],
  ];
  for (const [map, suf, size] of jobs) {
    if (COLOR_ONLY.has(name) && suf !== 'c') continue;
    const f = `${base}_${map}.jpg`;
    if (!existsSync(f)) { console.warn('manca', f); continue; }
    await sharp(f).resize(size, size).jpeg({ quality: suf === 'n' ? 90 : 82, mozjpeg: true }).toFile(`${OUT}/${name}_${suf}.jpg`);
  }
  console.log('ok', name, '<-', id);
}
