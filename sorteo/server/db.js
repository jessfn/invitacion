import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';

// PostgreSQL en producción (DATABASE_URL). Sin DATABASE_URL se usa PGlite (PostgreSQL embebido
// en data/pgdata) para desarrollar sin instalar nada.
async function conectar({ url, dirDatos }) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
    return {
      motor: 'postgres',
      consulta: (sql, params) => pool.query(sql, params),
      async transaccion(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const r = await fn((sql, params) => c.query(sql, params));
          await c.query('COMMIT');
          return r;
        } catch (err) {
          await c.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          c.release();
        }
      }
    };
  }
  const { PGlite } = await import('@electric-sql/pglite');
  mkdirSync(dirDatos, { recursive: true });
  const local = new PGlite(join(dirDatos, 'pgdata'));
  await local.waitReady;
  return {
    motor: 'pglite',
    consulta: (sql, params) => local.query(sql, params),
    transaccion: (fn) => local.transaction((t) => fn((sql, params) => t.query(sql, params)))
  };
}

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS participantes (
    id        SERIAL PRIMARY KEY,
    nombre    TEXT   NOT NULL UNIQUE,
    talla     TEXT   NOT NULL,
    clave     TEXT   NOT NULL UNIQUE,
    le_toco_a INT    REFERENCES participantes (id),
    giro_en   BIGINT
  );
`;

export async function abrirBase({ url, dirDatos, participantes }) {
  const base = await conectar({ url, dirDatos });
  await base.consulta(ESQUEMA);

  // Da de alta a cada participante con su clave única. Si ya existe conserva su clave (el enlace no cambia).
  for (const p of participantes) {
    await base.consulta(
      `INSERT INTO participantes (nombre, talla, clave) VALUES ($1, $2, $3)
       ON CONFLICT (nombre) DO UPDATE SET talla = EXCLUDED.talla`,
      [p.nombre, p.talla, randomBytes(16).toString('base64url')]
    );
  }

  return {
    motor: base.motor,

    // Nombres en orden fijo: es el orden de los gajos de la ruleta.
    async nombres() {
      const { rows } = await base.consulta('SELECT nombre FROM participantes ORDER BY id');
      return rows.map((r) => r.nombre);
    },

    async porClave(clave) {
      const { rows } = await base.consulta(
        'SELECT id, nombre, le_toco_a IS NOT NULL AS giro FROM participantes WHERE clave = $1',
        [clave]
      );
      return rows[0] ?? null;
    },

    // Para la persona que organiza: quién ya giró, sin revelar a quién le tocó cada quien.
    async enlaces() {
      const { rows } = await base.consulta(
        'SELECT nombre, talla, clave, le_toco_a IS NOT NULL AS giro FROM participantes ORDER BY id'
      );
      return rows;
    },

    // Solo para recuperar un nombre perdido desde la terminal del servidor.
    async asignaciones() {
      const { rows } = await base.consulta(
        `SELECT a.nombre AS quien, b.nombre AS le_toco, b.talla
           FROM participantes a LEFT JOIN participantes b ON b.id = a.le_toco_a ORDER BY a.id`
      );
      return rows;
    },

    // Solo para la prueba automática: deja a todos sin girar.
    async reiniciarParaPruebas() {
      await base.consulta('UPDATE participantes SET le_toco_a = NULL, giro_en = NULL');
    },

    // El giro. Todo ocurre dentro de una transacción con la tabla bloqueada, así que dos giros
    // simultáneos nunca se pisan y un enlace nunca puede girar dos veces.
    async girar(clave) {
      return base.transaccion(async (q) => {
        await q('LOCK TABLE participantes IN EXCLUSIVE MODE');
        const { rows: [yo] } = await q(
          'SELECT id, nombre, le_toco_a FROM participantes WHERE clave = $1',
          [clave]
        );
        if (!yo) return { ok: false, motivo: 'noexiste' };
        if (yo.le_toco_a) return { ok: false, motivo: 'usado' };

        const { rows: todos } = await q('SELECT id, le_toco_a FROM participantes ORDER BY id');
        const tomados = new Set(todos.filter((p) => p.le_toco_a).map((p) => p.le_toco_a));
        const sinGirar = todos.filter((p) => !p.le_toco_a).map((p) => p.id); // incluye a quien gira
        const libres = todos.map((p) => p.id).filter((id) => !tomados.has(id)); // nadie les ha tocado

        // Candidatos: quien aún no le ha tocado a nadie y que no sea uno mismo.
        // Además se descarta cualquier opción que deje un callejón sin salida: que al final
        // sobre una sola persona por girar y el único nombre libre sea el suyo.
        const candidatos = libres.filter((c) => {
          if (c === yo.id) return false;
          const restoSinGirar = sinGirar.filter((id) => id !== yo.id);
          const restoLibres = libres.filter((id) => id !== c);
          return !(restoSinGirar.length === 1 && restoLibres.length === 1 && restoSinGirar[0] === restoLibres[0]);
        });
        if (!candidatos.length) return { ok: false, motivo: 'sin-opciones' };

        const elegido = candidatos[randomInt(candidatos.length)];
        await q('UPDATE participantes SET le_toco_a = $1, giro_en = $2 WHERE id = $3', [elegido, Date.now(), yo.id]);
        const { rows: [dest] } = await q('SELECT nombre, talla FROM participantes WHERE id = $1', [elegido]);
        return { ok: true, nombre: dest.nombre, talla: dest.talla };
      });
    }
  };
}
