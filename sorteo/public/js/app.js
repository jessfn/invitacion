import { iniciarLuces, iniciarNieve, lanzarConfeti } from './fondo.js';
import { crearRuleta } from './ruleta.js';

const $ = (id) => document.getElementById(id);
const clave = location.pathname.match(/^\/s\/([A-Za-z0-9_-]{16,64})\/?$/)?.[1];
const GUARDADO = clave ? `sorteo:${clave}` : null;

iniciarLuces($('luces'));
addEventListener('resize', () => iniciarLuces($('luces')));
iniciarNieve($('nieve'));

function ver(id) {
  for (const v of document.querySelectorAll('.vista')) v.hidden = v.id !== id;
}

// ----- Sonido (opcional): un "tic" por cada gajo que pasa bajo el puntero -----
let audio = null;
let sonando = true;
const botonSonido = $('sonido');
botonSonido.addEventListener('click', () => {
  sonando = !sonando;
  botonSonido.setAttribute('aria-pressed', String(sonando));
  botonSonido.textContent = sonando ? '🔊' : '🔇';
});
function tic(fuerza) {
  if (!sonando) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(900 + fuerza * 500, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.08);
  } catch { /* sin audio, no pasa nada */ }
}
function campana() {
  if (!sonando || !audio) return;
  [880, 1318, 1760].forEach((f, i) => {
    const t = audio.currentTime + i * 0.13, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1.3);
  });
}

// ----- Resultado -----
function mostrarResultado(r) {
  $('res-nombre').textContent = r.nombre;
  $('res-talla').textContent = r.talla;
  $('resultado').hidden = false;
  lanzarConfeti($('confeti'));
  campana();
  $('guardado').focus({ preventScroll: true });
}

$('copiar').addEventListener('click', async (e) => {
  const r = JSON.parse(sessionStorage.getItem(GUARDADO) ?? 'null');
  if (!r) return;
  const texto = `Me tocó regalarle pantuflas a ${r.nombre} (talla ${r.talla}) 🎁`;
  try { await navigator.clipboard.writeText(texto); e.target.textContent = '¡Copiado!'; } catch { e.target.textContent = 'Anótalo ✍️'; }
  setTimeout(() => { e.target.textContent = 'Copiar'; }, 1800);
});

$('guardado').addEventListener('click', () => {
  if (!confirm('¿Seguro que ya lo guardaste? Después ya no podrás volver a verlo.')) return;
  sessionStorage.removeItem(GUARDADO);
  $('resultado').hidden = true;
  $('saludo').hidden = true;
  ver('v-usado');
  $('v-usado').querySelector('h2').textContent = '¡Listo! Feliz Navidad 🎄';
  $('v-usado').querySelector('p').textContent = 'Tu resultado se eliminó de este enlace y nadie más puede verlo. Guarda el secreto hasta el día del intercambio. 🤫';
});

// ----- Flujo principal -----
async function iniciar() {
  if (!clave) return ver('v-invalido');

  // Si ya giró en esta pestaña y la recargó antes de guardar el resultado, se lo mostramos otra vez.
  const previo = JSON.parse(sessionStorage.getItem(GUARDADO) ?? 'null');
  if (previo) { ver('v-usado'); $('v-usado').hidden = true; mostrarResultado(previo); return; }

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

  $('saludo').innerHTML = `Hola, <b></b> 👋`;
  $('saludo').querySelector('b').textContent = estado.nombre;
  $('saludo').hidden = false;
  ver('v-ruleta');

  const ruleta = crearRuleta($('ruleta'), estado.nombres, {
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
    try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* sin audio */ }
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
