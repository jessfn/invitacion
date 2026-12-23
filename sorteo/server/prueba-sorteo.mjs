// Prueba del sorteo: simula miles de sorteos completos con giros en orden aleatorio y comprueba que
// nadie se toca a sí mismo, que nadie se repite y que nunca queda un callejón sin salida.
// Uso: npm run prueba
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirBase } from './db.js';
import { PARTICIPANTES } from './participantes.js';

const dir = mkdtempSync(join(tmpdir(), 'sorteo-'));
const db = await abrirBase({ dirDatos: dir, participantes: PARTICIPANTES });
const RONDAS = Number(process.argv[2]) || 150;
let fallos = 0;
for (let ronda = 0; ronda < RONDAS; ronda++) {
  const enlaces = await db.enlaces();
  const orden = [...enlaces].sort(() => Math.random() - 0.5);
  const tocados = new Set();
  for (const p of orden) {
    const r = await db.girar(p.clave);
    if (!r.ok) { console.log('FALLO', ronda, p.nombre, r.motivo); fallos++; break; }
    if (r.nombre === p.nombre) { console.log('SE TOCÓ A SÍ MISMO', p.nombre); fallos++; }
    if (tocados.has(r.nombre)) { console.log('REPETIDO', r.nombre); fallos++; }
    tocados.add(r.nombre);
    const otra = await db.girar(p.clave);
    if (otra.ok || otra.motivo !== 'usado') { console.log('DEJÓ GIRAR DOS VECES', p.nombre); fallos++; }
  }
  if (tocados.size !== PARTICIPANTES.length) { console.log('NO TODOS FUERON ELEGIDOS', ronda); fallos++; }
  await db.reiniciarParaPruebas();
}
rmSync(dir, { recursive: true, force: true });
console.log(fallos ? `\n${fallos} fallos` : `\nOK: ${RONDAS} sorteos completos sin errores`);
process.exit(fallos ? 1 : 0);
