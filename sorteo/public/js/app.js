import { iniciarLuces, iniciarNieve, lanzarConfeti } from './fondo.js?v=2';
import { crearRuleta } from './ruleta.js?v=4';

const $ = (id) => document.getElementById(id);
const clave = location.pathname.match(/^\/s\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1];
const GUARDADO = clave ? `sorteo:${clave}` : null;

iniciarLuces($('luces'));
addEventListener('resize', () => iniciarLuces($('luces')));
iniciarNieve($('nieve'));

function ver(id) {
  for (const v of document.querySelectorAll('.vista')) v.hidden = v.id !== id;
}

// ----- Música de fondo (siempre, en bucle) y efectos -----
// La música no se puede apagar desde la página. Los navegadores exigen un toque para dejarla sonar:
// por eso hay una portada con un botón. El volumen bajo va grabado en el mp3 (iPhone ignora el del código).
const musica = new Audio(new URL('../assets/musica/mix-navideno.mp3?v=2', import.meta.url).href);
musica.loop = true;
musica.preload = 'auto';
const VOLUMEN = 0.7;
musica.volume = VOLUMEN;

let audio = null;

function contexto() {
  try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* sin audio */ }
  return audio;
}
function volumenMusica(v, ms = 400) {
  const desde = musica.volume, t0 = performance.now();
  const paso = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    musica.volume = Math.max(0, Math.min(1, desde + (v - desde) * p));
    if (p < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}
function arrancarMusica() {
  if (musica.paused) musica.play().catch(() => {});
}
// Si el teléfono la interrumpe (llamada, cambio de app), vuelve con el siguiente toque o al regresar.
for (const g of ['pointerdown', 'keydown']) addEventListener(g, () => { contexto(); arrancarMusica(); }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && entro) arrancarMusica(); });

// Portada: aparece al instante mientras lo demás carga por detrás.
let entro = false;
const entrada = new Promise((ok) => {
  if (!clave) return ok();
  $('portada').hidden = false;
  $('entrar').addEventListener('click', () => {
    entro = true;
    contexto();
    arrancarMusica();
    $('portada').hidden = true;
    ok();
  });
});
const fuentes = $('fuentes');
if (fuentes) fuentes.media = 'all';

function tic(fuerza) {
  if (!audio) return;
  try {
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(900 + fuerza * 500, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.08);
  } catch { /* sin audio */ }
}

// Sonido de sorpresa feliz: "pop", arpegio brillante ascendente, acorde final y chispitas.
function sorpresa() {
  if (!audio) return;
  const ctx = audio, ahora = ctx.currentTime + 0.02;
  const salida = ctx.createGain(); salida.gain.value = 0.9; salida.connect(ctx.destination);
  const nota = (f, t, dur, tipo = 'triangle', vol = 0.2) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, ahora + t);
    g.gain.setValueAtTime(0.0001, ahora + t);
    g.gain.exponentialRampToValueAtTime(vol, ahora + t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, ahora + t + dur);
    o.connect(g).connect(salida); o.start(ahora + t); o.stop(ahora + t + dur + 0.05);
  };
  // pop inicial
  const pop = ctx.createOscillator(), gp = ctx.createGain();
  pop.frequency.setValueAtTime(700, ahora); pop.frequency.exponentialRampToValueAtTime(140, ahora + 0.12);
  gp.gain.setValueAtTime(0.4, ahora); gp.gain.exponentialRampToValueAtTime(0.0001, ahora + 0.14);
  pop.connect(gp).connect(salida); pop.start(ahora); pop.stop(ahora + 0.16);
  // arpegio de Do mayor subiendo: C5 E5 G5 C6 E6
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { nota(f, 0.1 + i * 0.085, 0.5, 'triangle', 0.2); nota(f * 2, 0.1 + i * 0.085, 0.3, 'sine', 0.06); });
  // acorde final alegre
  [523.25, 659.25, 783.99, 1046.5, 1567.98].forEach((f) => nota(f, 0.58, 1.6, 'triangle', 0.11));
  nota(2093, 0.58, 1.2, 'sine', 0.05);
  // chispitas
  for (let i = 0; i < 9; i++) nota(1800 + Math.random() * 2400, 0.75 + i * 0.075 + Math.random() * 0.04, 0.18, 'sine', 0.05);
  // la música baja un momento para que se oiga la sorpresa
  volumenMusica(VOLUMEN * 0.22, 200);
  setTimeout(() => volumenMusica(VOLUMEN, 1800), 2300);
}

// ----- Resultado -----
function mostrarResultado(r) {
  $('res-nombre').textContent = r.nombre;
  $('res-talla').textContent = r.talla;
  $('resultado').hidden = false;
  lanzarConfeti($('confeti'));
  sorpresa();
  $('guardado').focus({ preventScroll: true });
}

$('copiar').addEventListener('click', async (e) => {
  const r = JSON.parse(sessionStorage.getItem(GUARDADO) ?? 'null');
  if (!r) return;
  const texto = `Me tocó regalarle pantuflas a ${r.nombre} (talla ${r.talla})`;
  const etiqueta = e.currentTarget.querySelector('span');
  try { await navigator.clipboard.writeText(texto); etiqueta.textContent = '¡Copiado!'; } catch { etiqueta.textContent = 'Anótalo'; }
  setTimeout(() => { etiqueta.textContent = 'Copiar'; }, 1800);
});

let porConfirmar = 0;
$('guardado').addEventListener('click', (e) => {
  const etiqueta = e.currentTarget.querySelector('span');
  if (!porConfirmar) {
    etiqueta.textContent = '¿Seguro? Toca otra vez';
    porConfirmar = setTimeout(() => { porConfirmar = 0; etiqueta.textContent = 'Ya lo guardé'; }, 3500);
    return;
  }
  clearTimeout(porConfirmar);
  sessionStorage.removeItem(GUARDADO);
  $('resultado').hidden = true;
  $('saludo').hidden = true;
  ver('v-usado');
  $('v-usado').querySelector('h2').textContent = '¡Listo! Feliz Navidad';
  $('v-usado').querySelector('p').textContent = 'Tu resultado se eliminó de este enlace y nadie más puede verlo. Guarda el secreto hasta el día del intercambio.';
});

// ----- Flujo principal -----
async function iniciar() {
  if (!clave) return ver('v-invalido');

  // Si ya giró en esta pestaña y la recargó antes de guardar el resultado, se lo mostramos otra vez.
  const previo = JSON.parse(sessionStorage.getItem(GUARDADO) ?? 'null');
  if (previo) { ver('v-usado'); $('v-usado').hidden = true; await entrada; mostrarResultado(previo); return; }

  let estado;
  try {
    const r = await fetch(`/api/estado/${clave}`, { cache: 'no-store' });
    if (r.status === 404) return ver('v-invalido');
    estado = await r.json();
  } catch {
    $('v-invalido').querySelector('h2').textContent = 'Sin conexión';
    $('v-invalido').querySelector('p').textContent = 'No pudimos cargar el sorteo. Revisa tu internet e intenta de nuevo.';
    return ver('v-invalido');
  }
  if (estado.usado) return ver('v-usado');

  // Bienvenida con su nombre, en la portada y arriba de la ruleta
  const hola = estado.saludo ?? 'Qué alegría verte';
  $('portada-saludo').textContent = `¡${hola}!`;
  $('portada-nombre').textContent = estado.nombre;
  $('saludo').innerHTML = '<span></span>, <b></b>';
  $('saludo').querySelector('span').textContent = hola;
  $('saludo').querySelector('b').textContent = estado.nombre;
  $('saludo').hidden = false;
  ver('v-ruleta');

  const ruleta = crearRuleta($('ruleta'), estado.nombres, {
    propio: estado.nombres.indexOf(estado.nombre),
    alCambiarGajo(fuerza) {
      tic(fuerza);
      $('puntero').animate(
        [{ transform: 'translateX(-50%) rotate(0)' }, { transform: `translateX(-50%) rotate(${-8 - fuerza * 22}deg)` }, { transform: 'translateX(-50%) rotate(0)' }],
        { duration: 90 + (1 - fuerza) * 140, easing: 'ease-out' }
      );
    }
  });

  let ocupado = false;
  $('girar').addEventListener('click', async () => {
    if (ocupado) return;
    ocupado = true;
    $('girar').disabled = true;
    $('ayuda').style.opacity = '0';
    contexto();
    let r;
    try {
      const resp = await fetch(`/api/girar/${clave}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (resp.status === 409) return ver('v-usado');
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).error ?? 'Error');
      r = await resp.json();
    } catch (err) {
      ocupado = false; $('girar').disabled = false;
      $('ayuda').style.opacity = '1';
      $('ayuda').textContent = `${err.message === 'Failed to fetch' ? 'Sin conexión' : err.message}. Intenta de nuevo.`;
      return;
    }
    // El resultado ya quedó guardado en el servidor: lo respaldamos en esta pestaña por si se recarga.
    sessionStorage.setItem(GUARDADO, JSON.stringify(r));
    await ruleta.girarA(estado.nombres.indexOf(r.nombre));
    await new Promise((ok) => setTimeout(ok, 900));
    mostrarResultado(r);
  });
}
iniciar();
