// Imprime los 16 enlaces personales (uno por participante). Uso: npm run enlaces
// Define URL_PUBLICA para que salgan con el dominio real, p. ej. https://sorteonavidad.minvitacion.cloud
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirBase } from './db.js';
import { PARTICIPANTES } from './participantes.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.env.URL_PUBLICA ?? 'http://localhost:3200').replace(/\/$/, '');
const db = await abrirBase({ url: process.env.DATABASE_URL, dirDatos: join(RAIZ, 'data'), participantes: PARTICIPANTES });
const filas = await db.enlaces();
const ancho = Math.max(...filas.map((f) => f.nombre.length));
console.log(`\n${filas.length} enlaces distintos (uno por persona):\n`);
for (const f of filas) console.log(`${f.nombre.padEnd(ancho)}  ${f.giro ? '[YA GIRÓ] ' : ''}${base}/s/${f.clave}`);
console.log('\nManda a cada persona SOLO su enlace.');
process.exit(0);
