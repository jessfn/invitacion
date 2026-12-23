// Ruleta dibujada en canvas. Siempre muestra a todos; el servidor decide dónde cae.
const DOS_PI = Math.PI * 2;
const COLORES = [
  { f: ['#e0204a', '#a30d2b'], t: '#fff6e5' },
  { f: ['#17855a', '#0a4c33'], t: '#fff6e5' },
  { f: ['#ffe2a0', '#eeaa3e'], t: '#5a1220' },
  { f: ['#fffaf0', '#ecdfc6'], t: '#8f0b27' }
];
const mod = (a, n) => ((a % n) + n) % n;

export function crearRuleta(canvas, nombres, { alCambiarGajo, propio = -1 } = {}) {
  const ctx = canvas.getContext('2d');
  const n = nombres.length;
  const gajo = DOS_PI / n;
  let tam = 0, dpr = 1, angulo = 0, ganador = -1, girando = false;

  function ajustar() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2.5);
    tam = r.width;
    canvas.width = canvas.height = Math.round(tam * dpr);
  }

  function dibujar(t = 0) {
    if (!tam) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, tam, tam);
    const c = tam / 2, R = c - 2, Rc = R * 0.9, Rh = R * 0.17;

    // Marco dorado con focos que parpadean
    const marco = ctx.createLinearGradient(0, 0, tam, tam);
    marco.addColorStop(0, '#fff0c4'); marco.addColorStop(.5, '#e5a73f'); marco.addColorStop(1, '#fff0c4');
    ctx.beginPath(); ctx.arc(c, c, R, 0, DOS_PI); ctx.fillStyle = marco; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, R * 0.935, 0, DOS_PI); ctx.fillStyle = '#5c0c1f'; ctx.fill();
    const focos = n * 2;
    for (let i = 0; i < focos; i++) {
      const a = (i / focos) * DOS_PI - Math.PI / 2;
      const encendido = girando ? ((i + Math.floor(t / 90)) % 2 === 0) : ((i + Math.floor(t / 600)) % 2 === 0);
      const x = c + Math.cos(a) * R * 0.967, y = c + Math.sin(a) * R * 0.967;
      ctx.beginPath(); ctx.arc(x, y, R * 0.021, 0, DOS_PI);
      ctx.fillStyle = encendido ? '#fff7d6' : '#b57b25';
      if (encendido) { ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 12; }
      ctx.fill(); ctx.shadowBlur = 0;
    }

    // Gajos
    ctx.save(); ctx.translate(c, c);
    for (let i = 0; i < n; i++) {
      const col = COLORES[i % COLORES.length];
      const centro = angulo + (i + 0.5) * gajo - Math.PI / 2;
      const g = ctx.createRadialGradient(0, 0, Rh, 0, 0, Rc);
      g.addColorStop(0, col.f[0]); g.addColorStop(1, col.f[1]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, Rc, centro - gajo / 2, centro + gajo / 2); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
      // El gajo de quien abrió el enlace va apagado: nunca le puede tocar.
      const soyYo = i === propio;
      if (soyYo) { ctx.fillStyle = 'rgba(22, 30, 28, .8)'; ctx.fill(); }
      ctx.strokeStyle = 'rgba(255, 246, 229, .55)'; ctx.lineWidth = 1.4; ctx.stroke();

      // Nombre en vertical hacia el borde
      ctx.save(); ctx.rotate(centro);
      // El nombre cabe entre el botón central y el borde; en el propio, el candado ocupa la punta.
      const borde = Rc - R * 0.05;
      const sitioCandado = soyYo ? R * 0.11 : 0;
      const texto = nombres[i];
      const disponible = borde - sitioCandado - (R * 0.26 + 16); // botón central y su aro
      let fuente = Math.min(R * 0.1, 22);
      ctx.font = `700 ${fuente}px "Bricolage Grotesque", system-ui, sans-serif`;
      const ancho = ctx.measureText(texto).width;
      if (ancho > disponible) { fuente *= disponible / ancho; ctx.font = `700 ${fuente}px "Bricolage Grotesque", system-ui, sans-serif`; }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillStyle = soyYo ? '#ffd98a' : col.t;
      ctx.shadowColor = soyYo || col.t === '#fff6e5' ? 'rgba(0,0,0,.45)' : 'transparent'; ctx.shadowBlur = 3;
      ctx.fillText(texto, borde - sitioCandado, 0);
      if (soyYo) candado(borde - R * 0.04, R * 0.085);
      ctx.restore();
    }

    // Brillo del ganador
    if (ganador >= 0) {
      const centro = angulo + (ganador + 0.5) * gajo - Math.PI / 2;
      const pulso = 0.5 + 0.5 * Math.sin(t / 220);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, Rc, centro - gajo / 2, centro + gajo / 2); ctx.closePath();
      ctx.fillStyle = `rgba(255, 244, 200, ${0.18 + pulso * 0.22})`; ctx.fill();
      ctx.strokeStyle = `rgba(255, 233, 160, ${0.7 + pulso * 0.3})`; ctx.lineWidth = 4; ctx.stroke();
    }

    // Sombra interior y centro
    const sombra = ctx.createRadialGradient(0, 0, Rc * 0.7, 0, 0, Rc);
    sombra.addColorStop(0, 'rgba(0,0,0,0)'); sombra.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.beginPath(); ctx.arc(0, 0, Rc, 0, DOS_PI); ctx.fillStyle = sombra; ctx.fill();
    ctx.restore();
  }

  // Candado vectorial (sin emojis), centrado en (x, 0)
  function candado(x, s) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ctx.fillStyle = '#ffd98a';
    ctx.lineWidth = s * 0.14;
    ctx.beginPath(); ctx.arc(x, -s * 0.12, s * 0.23, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.rect(x - s * 0.36, -s * 0.12, s * 0.72, s * 0.52); ctx.fill();
  }

  let ultimoGajo = -1;
  function gajoBajoPuntero() { return Math.floor(mod(-angulo, DOS_PI) / gajo) % n; }

  // Gira hasta dejar el gajo `indice` bajo el puntero (arriba). Devuelve una promesa al detenerse.
  function girarA(indice, { duracion = 5600 } = {}) {
    return new Promise((resolver) => {
      girando = true; ganador = -1;
      const desde = angulo;
      const desviacion = (Math.random() - 0.5) * gajo * 0.62; // cae en cualquier parte del gajo, no siempre al centro
      const meta = mod(-(indice + 0.5) * gajo + desviacion - desde, DOS_PI) + (6 + Math.floor(Math.random() * 2)) * DOS_PI;
      const inicio = performance.now();
      ultimoGajo = gajoBajoPuntero();
      const paso = (ahora) => {
        const p = Math.min(1, (ahora - inicio) / duracion);
        // Arranque con impulso y frenada larga y suave
        const e = 1 - Math.pow(1 - p, 4.2);
        angulo = desde + meta * e;
        const actual = gajoBajoPuntero();
        if (actual !== ultimoGajo) { ultimoGajo = actual; alCambiarGajo?.(1 - p); }
        dibujar(ahora);
        if (p < 1) requestAnimationFrame(paso);
        else { girando = false; ganador = indice; resolver(); }
      };
      requestAnimationFrame(paso);
    });
  }

  function marcarGanador(indice) { ganador = indice; }

  ajustar();
  let parpadeo = -1;
  addEventListener('resize', () => { ajustar(); parpadeo = -1; });
  // En reposo solo se repinta cuando cambian los focos (o brilla el ganador): no gasta batería.
  const bucle = (t) => {
    const paso = Math.floor(t / (ganador >= 0 ? 50 : 600));
    if (!girando && paso !== parpadeo) { parpadeo = paso; dibujar(t); }
    requestAnimationFrame(bucle);
  };
  requestAnimationFrame(bucle);
  // Primer cuadro sin esperar a que cargue la tipografía; se repinta solo cuando ya está lista.
  document.fonts?.ready.then(() => dibujar());

  return { girarA, marcarGanador, ajustar };
}
