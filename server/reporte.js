// Reporte PDF musical para el DJ: géneros ganadores, canciones pedidas y géneros escritos en «Otro».

// Artistas que no se incluyen en la lista de canciones (se compara sin acentos ni mayúsculas).
const ARTISTAS_EXCLUIDOS = ['grupo marrano', 'marrano'];
const normalizar = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const excluida = (cancion) => {
  const artista = normalizar(String(cancion).split('—')[0]);
  return ARTISTAS_EXCLUIDOS.some((x) => artista.includes(x));
};
import PDFDocument from 'pdfkit';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ICONO = join(RAIZ, 'public', 'assets', 'icono-192.png');

const VERDE = '#0a3a2b';
const VERDE_2 = '#106244';
const ORO = '#f5b700';
const ORO_SUAVE = '#fff3cf';
const TEXTO = '#1d2a24';
const GRIS = '#6b7c74';
const LINEA = '#e3e9e5';

const pct = (n, base) => (base ? Math.round((n / base) * 100) : 0);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export function crearReportePDF(d) {
  return new Promise((ok, fallo) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 50, bottom: 60, left: 50, right: 50 },
      bufferPages: true,
      info: { Title: 'Lista musical para el DJ · Fiesta de Fin de Año DGTIC 2026', Author: 'DGTIC' }
    });
    const partes = [];
    doc.on('data', (p) => partes.push(p));
    doc.on('end', () => ok(Buffer.concat(partes)));
    doc.on('error', fallo);

    const W = doc.page.width;
    const X = doc.page.margins.left;
    const ANCHO = W - X - doc.page.margins.right;
    const limiteY = () => doc.page.height - doc.page.margins.bottom;
    const asegurar = (alto) => { if (doc.y + alto > limiteY()) doc.addPage(); };
    const cortar = (texto, ancho) => {
      let t = String(texto);
      if (doc.widthOfString(t) <= ancho) return t;
      while (t.length > 1 && doc.widthOfString(`${t}…`) > ancho) t = t.slice(0, -1);
      return `${t}…`;
    };

    // ---------- portada ----------
    doc.rect(0, 0, W, 150).fill(VERDE);
    doc.rect(0, 150, W, 5).fill(ORO);
    if (existsSync(ICONO)) doc.image(ICONO, X, 32, { width: 86 });
    doc.fillColor(ORO).font('Helvetica-Bold').fontSize(11).text('FIESTA DE FIN DE AÑO DGTIC 2026', X + 104, 42, { characterSpacing: 1.5 });
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(26).text('Lista musical para el DJ', X + 104, 60);
    const fecha = new Date(d.generado).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Mexico_City' });
    doc.fillColor('#cfe3da').font('Helvetica').fontSize(10).text(`Generado el ${fecha}`, X + 104, 96);
    doc.text('Lo que votaron y pidieron los invitados en la encuesta', X + 104, 110);
    doc.y = 180;

    // ---------- tarjetas ----------
    const canciones = (d.textos.find((t) => t.id === 'cancion')?.respuestas ?? []).filter((c) => !excluida(c.valor));
    const totalCanciones = canciones.reduce((a, c) => a + c.n, 0);
    const otrosBaile = (d.textos.find((t) => t.id === 'musica-baile_otro')?.respuestas ?? []).filter((c) => !excluida(c.valor));
    const otrosComida = (d.textos.find((t) => t.id === 'musica-comida_otro')?.respuestas ?? []).filter((c) => !excluida(c.valor));
    const tarjetas = [
      ['Invitados que votaron', String(d.total), 'respuestas en la encuesta'],
      ['Canciones pedidas', String(canciones.length), plural(totalCanciones, 'petición', 'peticiones')],
      ['Géneros extra', String(otrosBaile.length + otrosComida.length), 'escritos en «Otro»']
    ];
    const tw = (ANCHO - 20) / 3;
    const yTarjetas = doc.y;
    tarjetas.forEach(([titulo, valor, sub], i) => {
      const x = X + i * (tw + 10);
      const y = yTarjetas;
      doc.roundedRect(x, y, tw, 70, 8).fill(i === 0 ? ORO_SUAVE : '#f4f7f5');
      doc.fillColor(GRIS).font('Helvetica-Bold').fontSize(8).text(titulo.toUpperCase(), x + 12, y + 12, { width: tw - 24, characterSpacing: 0.8 });
      doc.fillColor(TEXTO).font('Helvetica-Bold').fontSize(22).text(valor, x + 12, y + 26, { width: tw - 24 });
      doc.fillColor(GRIS).font('Helvetica').fontSize(8.5).text(sub, x + 12, y + 52, { width: tw - 24 });
    });
    doc.y = yTarjetas + 92;

    // ---------- bloques ----------
    function titulo(texto, sub) {
      asegurar(60);
      doc.moveDown(0.4);
      const y = doc.y;
      doc.rect(X, y + 2, 4, 18).fill(ORO);
      doc.fillColor(VERDE).font('Helvetica-Bold').fontSize(15).text(texto, X + 12, y);
      if (sub) doc.fillColor(GRIS).font('Helvetica').fontSize(9).text(sub, X + 12, doc.y + 1);
      doc.y += 10;
    }

    function ranking(opciones, base, tope = 10, colEtiqueta = 170) {
      const ordenadas = opciones.filter((o) => o.votos > 0).sort((a, b) => b.votos - a.votos);
      // Se respeta el tope, pero sin dejar fuera a quien empata con el último lugar.
      const corte = ordenadas[tope - 1]?.votos;
      const lista = ordenadas.filter((o, i) => i < tope || o.votos === corte);
      if (!lista.length) {
        doc.fillColor(GRIS).font('Helvetica-Oblique').fontSize(10).text('Aún no hay votos.', X + 12);
        doc.y += 8;
        return;
      }
      const max = lista[0].votos;
      const colRank = 26;
      const colDato = 90;
      const anchoBarra = ANCHO - colRank - colEtiqueta - colDato - 16;
      lista.forEach((o, i) => {
        asegurar(24);
        // Empates comparten lugar (1, 1, 3...)
        const lugar = lista.findIndex((x) => x.votos === o.votos) + 1;
        const y = doc.y;
        if (lugar === 1) doc.roundedRect(X, y - 3, ANCHO, 22, 5).fill(ORO_SUAVE);
        doc.fillColor(lugar <= 3 ? VERDE_2 : GRIS).font('Helvetica-Bold').fontSize(11).text(`${lugar}`, X + 6, y + 2, { width: colRank - 6 });
        doc.font(lugar === 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10.5).fillColor(TEXTO);
        doc.text(cortar(o.id === 'otro' ? 'Otro (ver géneros escritos)' : o.label, colEtiqueta - 8), X + colRank, y + 2, { width: colEtiqueta - 8, lineBreak: false });
        const bx = X + colRank + colEtiqueta;
        doc.roundedRect(bx, y + 3, anchoBarra, 10, 5).fill('#eef2ef');
        doc.roundedRect(bx, y + 3, Math.max(6, (o.votos / max) * anchoBarra), 10, 5).fill(lugar === 1 ? ORO : VERDE_2);
        doc.fillColor(TEXTO).font('Helvetica-Bold').fontSize(10)
          .text(`${o.votos}`, bx + anchoBarra + 10, y + 2, { width: 34, align: 'right', lineBreak: false });
        doc.fillColor(GRIS).font('Helvetica').fontSize(9)
          .text(`${pct(o.votos, base)}%`, bx + anchoBarra + 48, y + 3, { width: 36, align: 'right', lineBreak: false });
        doc.y = y + 22;
      });
      doc.y += 6;
    }

    function listaTextos(items, vacio, tope) {
      if (!items.length) {
        doc.fillColor(GRIS).font('Helvetica-Oblique').fontSize(10).text(vacio, X + 12);
        doc.y += 8;
        return;
      }
      items.slice(0, tope).forEach((r, i) => {
        asegurar(20);
        const y = doc.y;
        if (i % 2 === 0) doc.rect(X, y - 3, ANCHO, 19).fill('#f6f9f7');
        doc.fillColor(GRIS).font('Helvetica-Bold').fontSize(9.5).text(`${i + 1}.`, X + 8, y + 1, { width: 24 });
        doc.fillColor(TEXTO).font('Helvetica').fontSize(10.5).text(cortar(r.valor, ANCHO - 110), X + 34, y, { width: ANCHO - 110, lineBreak: false });
        doc.fillColor(r.n > 1 ? VERDE_2 : GRIS).font('Helvetica-Bold').fontSize(10)
          .text(plural(r.n, 'vez', 'veces'), X + ANCHO - 70, y, { width: 62, align: 'right', lineBreak: false });
        doc.y = y + 19;
      });
      if (items.length > tope) {
        doc.fillColor(GRIS).font('Helvetica-Oblique').fontSize(9).text(`… y ${items.length - tope} más.`, X + 12, doc.y + 2);
      }
      doc.y += 8;
    }

    const preg = (id) => d.preguntas.find((p) => p.id === id);
    const baile = preg('musica-baile');
    const comida = preg('musica-comida');

    if (baile) {
      titulo('Top 10 · Música para bailar', `Cada persona eligió hasta ${baile.max ?? 3} géneros. El porcentaje es sobre ${plural(d.total, 'participante', 'participantes')}.`);
      ranking(baile.opciones, d.total);
    }
    if (comida) {
      titulo('Top 10 · Música para la comida', 'Una opción por persona.');
      ranking(comida.opciones, d.total);
    }

    titulo('Canciones pedidas', `Todas las canciones que pidieron (${canciones.length}), primero las más pedidas. Artista — canción.`);
    listaTextos(canciones, 'Aún nadie ha pedido una canción.', Infinity);

    if (otrosBaile.length || otrosComida.length) {
      titulo('Géneros escritos en «Otro»', 'Lo que la gente escribió cuando su género no estaba en la lista.');
      if (otrosBaile.length) {
        doc.fillColor(VERDE_2).font('Helvetica-Bold').fontSize(10).text('Para bailar', X + 12);
        doc.y += 4;
        listaTextos(otrosBaile, '', 10);
      }
      if (otrosComida.length) {
        doc.fillColor(VERDE_2).font('Helvetica-Bold').fontSize(10).text('Para la comida', X + 12);
        doc.y += 4;
        listaTextos(otrosComida, '', 10);
      }
    }

    // ---------- pie con número de página ----------
    const rango = doc.bufferedPageRange();
    for (let i = rango.start; i < rango.start + rango.count; i++) {
      doc.switchToPage(i);
      // Se quita el margen inferior para escribir el pie sin que PDFKit abra otra página.
      const margen = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const y = doc.page.height - 38;
      doc.moveTo(X, y - 8).lineTo(W - doc.page.margins.right, y - 8).lineWidth(0.5).strokeColor(LINEA).stroke();
      doc.fillColor(GRIS).font('Helvetica').fontSize(8)
        .text('Fiesta de Fin de Año DGTIC 2026 · Lista musical para el DJ', X, y, { width: ANCHO / 2, lineBreak: false });
      doc.text(`Página ${i + 1} de ${rango.count}`, X + ANCHO / 2, y, { width: ANCHO / 2, align: 'right', lineBreak: false });
      doc.page.margins.bottom = margen;
    }
    doc.end();
  });
}
