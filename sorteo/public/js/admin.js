const $ = (id) => document.getElementById(id);
let enlaces = [];
const mensaje = (e) => `¡Hola ${e.nombre}! 🎄 Este es tu enlace PERSONAL para girar la ruleta del sorteo navideño de pantuflas: ${e.url}\nSolo se puede usar una vez y es secreto. Cuando salga tu resultado, ¡guárdalo! (captura de pantalla o anótalo), porque después ya no se puede volver a ver. 🤫`;

async function cargar(clave) {
  const r = await fetch('/api/admin/enlaces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? 'Error');
  return d;
}

function pintar(d) {
  enlaces = d.enlaces;
  $('resumen').textContent = `${d.giraron} de ${d.total} ya giraron`;
  $('barra').style.width = `${(d.giraron / d.total) * 100}%`;
  $('lista').replaceChildren(...d.enlaces.map((e, i) => {
    const li = document.createElement('li');
    li.className = e.giro ? 'listo' : '';
    li.innerHTML = '<div class="quien"><b></b><small></small></div><span class="estado"></span><button type="button" data-copiar>Copiar enlace</button><a target="_blank" rel="noopener">WhatsApp</a>';
    li.querySelector('b').textContent = e.nombre;
    li.querySelector('small').textContent = `talla ${e.talla}`;
    li.querySelector('.estado').textContent = e.giro ? '✓ Ya giró' : 'Pendiente';
    li.querySelector('a').href = `https://wa.me/?text=${encodeURIComponent(mensaje(e))}`;
    li.querySelector('[data-copiar]').dataset.i = i;
    return li;
  }));
}

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('error').hidden = true;
  try {
    const d = await cargar($('clave').value);
    $('acceso').hidden = true; $('panel').hidden = false;
    pintar(d);
    const clave = $('clave').value;
    setInterval(() => cargar(clave).then(pintar).catch(() => {}), 10_000);
  } catch (e) { $('error').textContent = e.message; $('error').hidden = false; }
});

$('lista').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-copiar]');
  if (!b) return;
  await navigator.clipboard.writeText(enlaces[b.dataset.i].url).catch(() => {});
  b.textContent = '¡Copiado!'; setTimeout(() => { b.textContent = 'Copiar enlace'; }, 1500);
});
$('copiar-todos').addEventListener('click', async (ev) => {
  await navigator.clipboard.writeText(enlaces.map((e) => `${e.nombre}: ${e.url}`).join('\n')).catch(() => {});
  ev.target.textContent = '¡Copiados!'; setTimeout(() => { ev.target.textContent = 'Copiar todos'; }, 1500);
});
