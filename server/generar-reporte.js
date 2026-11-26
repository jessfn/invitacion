// Genera el reporte PDF directamente desde la base de datos (útil en el VPS).
// Uso:  node server/generar-reporte.js [archivo.pdf] [--sin-dudosos]
// En el VPS:  set -a; . /etc/invitacion.env; set +a; node server/generar-reporte.js /root/resultados.pdf
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirDb } from './db.js';
import { construirDatos } from './admin.js';
import { crearReportePDF } from './reporte.js';

const args = process.argv.slice(2);
const sinDudosos = args.includes('--sin-dudosos');
const dia = new Date().toISOString().slice(0, 10);
const salida = args.find((a) => !a.startsWith('--')) ?? `resultados-encuesta-${dia}.pdf`;
const raiz = fileURLToPath(new URL('..', import.meta.url));

const db = await abrirDb({ url: process.env.DATABASE_URL, dirDatos: join(raiz, 'data') });
const datos = await construirDatos(db, { sinDudosos });
writeFileSync(salida, await crearReportePDF(datos));
console.log(`Reporte guardado en ${salida} (${datos.total} participantes, base: ${db.motor})`);
process.exit(0);
