// Recupera a quién le tocó a alguien que perdió su resultado. Solo para quien organiza.
// Uso: npm run recuperar -- Sofi      (o sin nombre para ver todas las asignaciones)
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirBase } from './db.js';
import { PARTICIPANTES } from './participantes.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = await abrirBase({ url: process.env.DATABASE_URL, dirDatos: join(RAIZ, 'data'), participantes: PARTICIPANTES });
const buscado = process.argv[2]?.toLowerCase();
for (const a of await db.asignaciones()) {
  if (buscado && a.quien.toLowerCase() !== buscado) continue;
  console.log(`${a.quien} → ${a.le_toco ? `${a.le_toco} (talla ${a.talla})` : 'aún no gira'}`);
}
process.exit(0);
