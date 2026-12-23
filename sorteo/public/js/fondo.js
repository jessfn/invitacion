// Nieve, guirnalda y confeti. Todo en canvas / CSS, sin librerías.
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function iniciarLuces(contenedor) {
  const n = Math.max(10, Math.round(innerWidth / 34));
  contenedor.replaceChildren();
  for (let i = 0; i < n; i++) {
    const foco = document.createElement('i');
    // La guirnalda cuelga en arco: los focos del centro bajan más.
    foco.style.marginTop = `${Math.sin((i / (n - 1)) * Math.PI) * 18 - 4}px`;
    contenedor.append(foco);
  }
}

export function iniciarNieve(canvas) {
  if (reducido) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, copos = [];
  const crear = () => {
    const cantidad = Math.min(60, Math.round((w * h) / 18000));
    copos = Array.from({ length: cantidad }, () => {
      const z = Math.random(); // profundidad: más lejos = más pequeño y lento
      return { x: Math.random() * w, y: Math.random() * h, r: 0.8 + z * 3.2, v: 18 + z * 55, fase: Math.random() * 6.28, z };
    });
  };
  const ajustar = () => { w = canvas.width = innerWidth; h = canvas.height = innerHeight; crear(); };
  addEventListener('resize', ajustar);
  ajustar();
  let antes = performance.now();
  const cuadro = (t) => {
    const dt = Math.min(0.05, (t - antes) / 1000); antes = t;
    ctx.clearRect(0, 0, w, h);
    for (const c of copos) {
      c.y += c.v * dt;
      c.x += Math.sin(t / 1400 + c.fase) * 14 * dt * (0.4 + c.z);
      if (c.y > h + 6) { c.y = -6; c.x = Math.random() * w; }
      ctx.globalAlpha = 0.35 + c.z * 0.6;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.fill();
    }
    requestAnimationFrame(cuadro);
  };
  requestAnimationFrame(cuadro);
}

const COLORES = ['#d4143a', '#ffd98a', '#3de0a4', '#fff6e5', '#f0b24a', '#7ab8ff', '#ff7a93'];
export function lanzarConfeti(canvas) {
  if (reducido) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = (canvas.width = innerWidth * dpr), h = (canvas.height = innerHeight * dpr);
  const piezas = [];
  const rafaga = (x, y, ang, cuantas) => {
    for (let i = 0; i < cuantas; i++) {
      const a = ang + (Math.random() - 0.5) * 1.1, v = (9 + Math.random() * 13) * dpr;
      piezas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: (0.3 + Math.random() * 0.2) * dpr, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, ancho: (6 + Math.random() * 7) * dpr, alto: (3 + Math.random() * 5) * dpr, color: COLORES[(Math.random() * COLORES.length) | 0], redondo: Math.random() < 0.25, giro: Math.random() * 6.28 });
    }
  };
  rafaga(0, h * 0.85, -1.05, 70);
  rafaga(w, h * 0.85, -2.1, 70);
  setTimeout(() => rafaga(w / 2, h * 0.55, -1.57, 90), 450);
  setTimeout(() => { rafaga(w * 0.2, h * 0.9, -1.3, 50); rafaga(w * 0.8, h * 0.9, -1.85, 50); }, 1300);
  let vivo = true;
  const cuadro = () => {
    ctx.clearRect(0, 0, w, h);
    let quedan = 0;
    for (const p of piezas) {
      p.vy += p.g; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.giro += 0.12;
      if (p.y > h + 40) continue;
      quedan++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.giro));
      ctx.fillStyle = p.color;
      if (p.redondo) { ctx.beginPath(); ctx.arc(0, 0, p.alto, 0, 6.2832); ctx.fill(); } else ctx.fillRect(-p.ancho / 2, -p.alto / 2, p.ancho, p.alto);
      ctx.restore();
    }
    if (quedan && vivo) requestAnimationFrame(cuadro); else ctx.clearRect(0, 0, w, h);
  };
  requestAnimationFrame(cuadro);
  setTimeout(() => { vivo = false; }, 9000);
}
