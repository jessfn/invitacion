import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { abrirBase } from './db.js';
import { PARTICIPANTES, SALUDOS } from './participantes.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(RAIZ, 'public');
const PUERTO = Number(process.env.PORT) || 3200;
const CONFIAR_PROXY = process.env.TRUST_PROXY === '1';
const ADMIN_CLAVE = process.env.ADMIN_CLAVE ?? '';
const URL_PUBLICA = (process.env.URL_PUBLICA ?? '').replace(/\/$/, '');

const db = await abrirBase({ url: process.env.DATABASE_URL, dirDatos: join(RAIZ, 'data'), participantes: PARTICIPANTES });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const CABECERAS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY'
};

const json = (res, estado, cuerpo) => {
  res.writeHead(estado, { ...CABECERAS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(cuerpo));
};

// Límite simple por red: { max } intentos cada { ventanaMs }.
function limitador(max, ventanaMs) {
  const golpes = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, v] of golpes) if (v.fin < t) golpes.delete(k); }, 60_000).unref();
  return (clave) => {
    const ahora = Date.now();
    const g = golpes.get(clave);
    if (!g || g.fin < ahora) { golpes.set(clave, { n: 1, fin: ahora + ventanaMs }); return true; }
    return ++g.n <= max;
  };
}
const limitaLectura = limitador(120, 60_000);
const limitaGiro = limitador(15, 10 * 60_000);
const limitaAdmin = limitador(8, 15 * 60_000);

function ipDe(req) {
  if (CONFIAR_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff) return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'desconocida';
}

const CLAVE_VALIDA = /^[A-Za-z0-9_-]{16,64}$/;
const huella = (t) => createHash('sha256').update(t).digest();
const mismaClave = (a, b) => timingSafeEqual(huella(a), huella(b));

function leerCuerpo(req, max = 2048) {
  return new Promise((resolver, rechazar) => {
    let tam = 0; const trozos = [];
    req.on('data', (t) => { tam += t.length; if (tam > max) { rechazar(new Error('grande')); req.destroy(); } else trozos.push(t); });
    req.on('end', () => { try { resolver(JSON.parse(Buffer.concat(trozos).toString() || '{}')); } catch { rechazar(new Error('json')); } });
    req.on('error', rechazar);
  });
}

function urlBase(req) {
  if (URL_PUBLICA) return URL_PUBLICA;
  const proto = CONFIAR_PROXY && req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  return `${proto}://${req.headers.host}`;
}

async function api(req, res, ruta) {
  const ip = ipDe(req);

  if (req.method === 'GET' && ruta === '/api/salud') return json(res, 200, { ok: true });

  if (req.method === 'POST' && ruta === '/api/admin/enlaces') {
    if (!ADMIN_CLAVE) return json(res, 503, { error: 'El panel no está activado (falta ADMIN_CLAVE).' });
    if (!limitaAdmin(ip)) return json(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
    const { clave } = await leerCuerpo(req).catch(() => ({}));
    if (typeof clave !== 'string' || !mismaClave(clave, ADMIN_CLAVE)) return json(res, 401, { error: 'Clave incorrecta.' });
    const base = urlBase(req);
    const filas = await db.enlaces();
    return json(res, 200, {
      total: filas.length,
      giraron: filas.filter((f) => f.giro).length,
      enlaces: filas.map((f) => ({ nombre: f.nombre, talla: f.talla, giro: f.giro, url: `${base}/s/${f.clave}` }))
    });
  }

  const m = ruta.match(/^\/api\/(estado|girar)\/([^/]+)$/);
  if (!m) return json(res, 404, { error: 'No encontrado.' });
  const [, accion, clave] = m;
  if (!limitaLectura(ip)) return json(res, 429, { error: 'Demasiadas solicitudes.' });
  if (!CLAVE_VALIDA.test(clave)) return json(res, 404, { error: 'Enlace no válido.' });

  if (req.method === 'GET' && accion === 'estado') {
    const yo = await db.porClave(clave);
    if (!yo) return json(res, 404, { error: 'Enlace no válido.' });
    // Un enlace ya usado no revela nada: ni el nombre de su dueño ni a quién le tocó.
    if (yo.giro) return json(res, 200, { usado: true });
    return json(res, 200, { usado: false, nombre: yo.nombre, saludo: SALUDOS[yo.nombre] ?? null, nombres: await db.nombres() });
  }

  if (req.method === 'POST' && accion === 'girar') {
    if (!limitaGiro(ip)) return json(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
    const origen = req.headers.origin;
    if (origen && new URL(origen).host !== req.headers.host) return json(res, 403, { error: 'Origen no permitido.' });
    const r = await db.girar(clave);
    if (!r.ok && r.motivo === 'noexiste') return json(res, 404, { error: 'Enlace no válido.' });
    if (!r.ok && r.motivo === 'usado') return json(res, 409, { usado: true });
    if (!r.ok) return json(res, 500, { error: 'No se pudo completar el sorteo. Avísale a quien lo organiza.' });
    return json(res, 200, { nombre: r.nombre, talla: r.talla });
  }
  return json(res, 405, { error: 'Método no permitido.' });
}

async function estatico(req, res, ruta) {
  let rel = ruta;
  if (rel === '/' || /^\/s\/[^/]*\/?$/.test(rel)) rel = '/index.html';
  if (rel === '/admin' || rel === '/admin/') rel = '/admin.html';
  const archivo = normalize(join(PUBLICO, rel));
  if (archivo !== PUBLICO && !archivo.startsWith(PUBLICO + sep)) { res.writeHead(403); return res.end(); }
  try {
    const tipo = MIME[extname(archivo)] ?? 'application/octet-stream';
    // El audio se sirve con Range: Safari y iOS lo exigen para reproducir y repetir un mp3.
    if (archivo.endsWith('.mp3')) {
      const { size } = await stat(archivo);
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      const base = { ...CABECERAS, 'Content-Type': tipo, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
      if (r) {
        const ini = r[1] === '' ? Math.max(0, size - Number(r[2])) : Number(r[1]);
        const fin = r[1] === '' || r[2] === '' ? size - 1 : Math.min(Number(r[2]), size - 1);
        if (ini > fin || ini >= size) { res.writeHead(416, { ...base, 'Content-Range': `bytes */${size}` }); return res.end(); }
        res.writeHead(206, { ...base, 'Content-Range': `bytes ${ini}-${fin}/${size}`, 'Content-Length': fin - ini + 1 });
        return req.method === 'HEAD' ? res.end() : createReadStream(archivo, { start: ini, end: fin }).pipe(res);
      }
      res.writeHead(200, { ...base, 'Content-Length': size });
      return req.method === 'HEAD' ? res.end() : createReadStream(archivo).pipe(res);
    }
    const datos = await readFile(archivo);
    const esPagina = archivo.endsWith('.html');
    res.writeHead(200, { ...CABECERAS, 'Content-Type': tipo, 'Cache-Control': esPagina ? 'no-store' : 'public, max-age=3600' });
    res.end(req.method === 'HEAD' ? undefined : datos);
  } catch {
    res.writeHead(404, { ...CABECERAS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  }
}

createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (ruta.startsWith('/api/')) return await api(req, res, ruta);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return await estatico(req, res, ruta);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'Error interno.' });
    else res.end();
  }
}).listen(PUERTO, () => {
  console.log(`Sorteo navideño (${db.motor}) en http://localhost:${PUERTO}`);
  console.log(ADMIN_CLAVE ? `Panel del organizador: http://localhost:${PUERTO}/admin` : 'Panel desactivado: define ADMIN_CLAVE o usa `npm run enlaces`.');
});
