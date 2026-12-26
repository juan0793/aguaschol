// Dibuja la ciudad por manzanas en un canvas 2D, como una maqueta vista desde arriba y de
// lado. No sabe de mora ni de entregas: recibe por barrio una altura (metros) y un color.
// Solo dibuja cuando algo cambia; en reposo no gasta.
import { css, mezclar, SIN_DATO } from "./ciudadDatos.js";

const INCLINACION = 0.58;
const ELEVACION = 0.815;
const GIRO = -0.42;
const ZOOM = [0.7, 6];
const ZOOM_BARRIO = 2.3;
const LENTO_MS = 60;
const ZOOM_MOVER = 1.3; // desde aquí, arrastrar mueve en vez de girar
const [SOMBRA, SUELO] = [[20, 44, 72], [230, 237, 243]];
const quieto = () => document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const limitar = (z) => Math.min(ZOOM[1], Math.max(ZOOM[0], z));

const dentro = (p, x, y) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  }
  return r;
};

/**
 * marco: caja que contiene el canvas y los rótulos · obstaculos(): cajas (de la página)
 * que los rótulos no deben tapar · alElegir(codigo | null)
 */
export const crearLienzo = ({ canvas, marco, geometria, obstaculos, alElegir }) => {
  // Con el procesador: son miles de trazos pequeños y una gráfica integrada tardaba el doble, con pausas de medio segundo.
  const cx = canvas.getContext("2d", { willReadFrequently: true });
  const barrios = new Map(); // código → { x, y, h, color, y los valores de la animación }
  const manzanas = geometria.m.map(([codigo, original]) => {
    let area = 0;
    original.forEach((a, i) => { const b = original[(i + 1) % original.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const p = area < 0 ? [...original].reverse() : original;
    const m = { codigo, p, x: p.reduce((s, a) => s + a[0], 0) / p.length, y: p.reduce((s, a) => s + a[1], 0) / p.length };
    if (codigo) {
      if (!barrios.has(codigo)) barrios.set(codigo, { sx: 0, sy: 0, n: 0, h: 0, color: SIN_DATO });
      const b = barrios.get(codigo);
      b.sx += m.x; b.sy += m.y; b.n += 1;
      m.b = b;
    }
    return m;
  });
  for (const b of barrios.values()) { b.x = b.sx / b.n; b.y = b.sy / b.n; }
  // El encuadre sale del grueso de la ciudad, no de un caserío suelto.
  const conBarrio = manzanas.filter((m) => m.b);
  const corte = (eje) => { const v = conBarrio.map((m) => m[eje]).sort((a, b) => a - b); return [v[Math.floor(v.length * 0.02)] || 0, v[Math.floor(v.length * 0.98)] || 1]; };
  const [x0, x1] = corte("x");
  const [y0, y1] = corte("y");
  const base = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 1, r: GIRO };
  const cam = { ...base };

  let W = 0, H = 0, escala = 1, ox = 0, oy = 0, dpr = 1, cuadro = 0, animacion = 0;
  let correrse = [0, 0];
  let moviendo = false, lentos = 0, ligero = false;
  let orden = [], elegido = null, sobre = null, rotulos = [], cuantos = 6;
  const chips = [];

  const proyectar = (x, y, z) => {
    const c = Math.cos(cam.r), s = Math.sin(cam.r), e = escala * cam.z, dx = x - cam.x, dy = y - cam.y;
    return [ox + (dx * c - dy * s) * e, oy + (dx * s + dy * c) * e * INCLINACION - z * e * ELEVACION];
  };

  // De píxeles de la pantalla a metros del plano, con el giro de ahora.
  const correr = (dx, dy, z) => {
    const e = escala * z, c = Math.cos(cam.r), s = Math.sin(cam.r), ux = dx / e, uy = dy / (e * INCLINACION);
    return [ux * c + uy * s, uy * c - ux * s];
  };

  const pintarRotulos = () => {
    const caja = marco.getBoundingClientRect();
    const usadas = obstaculos().map((r) => [r.left - caja.left, r.top - caja.top, r.right - caja.left, r.bottom - caja.top]);
    const fijos = [elegido, sobre].filter((k, i, l) => k && l.indexOf(k) === i);
    const lista = elegido ? fijos : [...fijos, ...rotulos.map((r) => r.k).filter((k) => !fijos.includes(k))];
    let i = 0;
    for (const k of lista) {
      if (i >= cuantos) break;
      const b = barrios.get(k), dato = textoDe(k);
      if (!b || !dato) continue;
      const [x, y] = proyectar(b.x, b.y, b.h);
      const alto = cuantos > 3 ? 60 : 48;
      const ancho = Math.max(dato[0].length, dato[1].length) * 7.4 + 22;
      const c = [x, y - alto, x + ancho, y];
      if (c[0] < 4 || c[2] > W - 4 || c[1] < 4 || c[3] > H || usadas.some((u) => c[0] < u[2] && c[2] > u[0] && c[1] < u[3] && c[3] > u[1])) continue;
      usadas.push(c);
      let chip = chips[i];
      if (!chip) {
        chip = chips[i] = document.createElement("div");
        chip.className = "tc-rotulo";
        chip.append(document.createElement("b"), document.createElement("span"));
        chip.setAttribute("aria-hidden", "true");
        marco.append(chip);
      }
      if (chip.firstChild.textContent !== dato[0]) chip.firstChild.textContent = dato[0];
      if (chip.lastChild.textContent !== dato[1]) chip.lastChild.textContent = dato[1];
      chip.style.height = `${alto}px`;
      chip.style.transform = `translate(${x.toFixed(1)}px, ${(y - alto).toFixed(1)}px)`;
      chip.style.opacity = 1;
      i += 1;
    }
    for (; i < chips.length; i += 1) chips[i].style.opacity = 0;
  };
  let textoDe = () => null;

  const dibujar = () => {
    cuadro = 0;
    if (!W) return;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    const c = Math.cos(cam.r), s = Math.sin(cam.r), e = escala * cam.z;
    cx.lineJoin = cx.lineCap = "round";
    cx.strokeStyle = "#a5cbe9";
    cx.lineWidth = Math.max(1.5, 26 * e);
    cx.beginPath();
    for (const linea of geometria.q) linea.forEach((a, i) => { const q = proyectar(a[0], a[1], 0); if (i) cx.lineTo(q[0], q[1]); else cx.moveTo(q[0], q[1]); });
    cx.stroke();
    // De atrás hacia adelante: lo cercano tapa a lo lejano.
    for (const m of manzanas) m.d = (m.x - cam.x) * s + (m.y - cam.y) * c;
    orden = manzanas.sort((a, b) => a.d - b.d);
    cx.lineJoin = "miter";
    for (const m of orden) {
      const h = m.b ? m.b.h : 4;
      const [px, py] = proyectar(m.x, m.y, 0);
      if (px < -120 || px > W + 120 || py < -60 || py > H + 500 * e) { m.t = null; continue; }
      const t = m.p.map((a) => proyectar(a[0], a[1], h)), dz = h * e * ELEVACION;
      m.t = t; m.dz = dz;
      const color = m.b ? m.b.color : SIN_DATO;
      const tono = elegido && elegido !== m.codigo ? mezclar(color, SUELO, 0.62) : color;
      if (dz > 0.7) {
        const caras = [[], []];
        for (let i = 0; i < t.length; i += 1) {
          const a = t[i], g = t[(i + 1) % t.length], nx = g[1] - a[1], ny = a[0] - g[0];
          if (ny > 0) caras[nx > 0 || (ligero && moviendo) ? 0 : 1].push(a, g);
        }
        caras.forEach((l, i) => {
          if (!l.length) return;
          cx.fillStyle = css(mezclar(tono, SOMBRA, i ? 0.16 : 0.34));
          cx.beginPath();
          for (let j = 0; j < l.length; j += 2) {
            cx.moveTo(l[j][0], l[j][1]); cx.lineTo(l[j + 1][0], l[j + 1][1]);
            cx.lineTo(l[j + 1][0], l[j + 1][1] + dz); cx.lineTo(l[j][0], l[j][1] + dz);
            cx.closePath();
          }
          cx.fill();
        });
      }
      cx.fillStyle = css(tono);
      cx.beginPath();
      t.forEach((a, i) => (i ? cx.lineTo(a[0], a[1]) : cx.moveTo(a[0], a[1])));
      cx.closePath();
      cx.fill();
      const marcada = m.codigo && m.codigo === sobre;
      if (moviendo && !marcada) continue; // el borde fino se nota solo con la ciudad quieta
      cx.strokeStyle = marcada ? "#14283b" : "rgba(20,44,72,.2)";
      cx.lineWidth = marcada ? 1.4 : 0.5;
      cx.stroke();
    }
    pintarRotulos();
  };
  const pintar = () => { if (!cuadro) cuadro = requestAnimationFrame(dibujar); };

  const animar = (ms, camara) => {
    cancelAnimationFrame(animacion);
    const desde = { ...cam };
    for (const b of barrios.values()) { b.h0 = b.h; b.c0 = b.color; }
    const paso = (parte) => {
      const e = 1 - (1 - parte) ** 4;
      for (const b of barrios.values()) {
        if (b.h1 == null) continue;
        b.h = b.h0 + (b.h1 - b.h0) * e;
        b.color = mezclar(b.c0, b.c1, e);
      }
      if (camara) for (const k in camara) cam[k] = desde[k] + (camara[k] - desde[k]) * e;
      moviendo = parte < 1;
      dibujar();
    };
    if (!ms || quieto()) return paso(1);
    if (ligero) return paso(1);
    const inicio = performance.now();
    let previo = 0;
    const seguir = (ahora) => {
      // Tres cuadros lentos: este equipo no puede con el movimiento; desde ahí se muestra el resultado de una vez.
      if (previo && ahora - previo > LENTO_MS && (lentos += 1) >= 3) ligero = true;
      previo = ahora;
      const parte = ligero ? 1 : Math.min(1, Math.max(0, (ahora - inicio) / ms));
      paso(parte);
      if (parte < 1) animacion = requestAnimationFrame(seguir);
    };
    animacion = requestAnimationFrame(seguir);
  };

  // `libre`: dónde queda el centro de la ciudad y cuánto espacio tiene, en px del marco.
  const medir = ({ ancho, alto, libre, rotulosMax }) => {
    W = ancho; H = alto; cuantos = rotulosMax;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    escala = Math.min(libre.ancho / (x1 - x0), libre.alto / ((y1 - y0) * 0.8));
    ox = libre.x; oy = libre.y; correrse = libre.barrio || [0, 0];
    dibujar();
  };

  const cual = (x, y) => {
    for (let i = orden.length - 1; i >= 0; i -= 1) {
      const m = orden[i];
      if (!m.t) continue;
      for (let z = 0; z <= m.dz + 0.1; z += Math.max(6, m.dz / 8)) if (dentro(m.t, x, y - z)) return m.b ? m.codigo : null;
    }
    return null;
  };
  const enCanvas = (ev) => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };

  let arrastre = null;
  const bajar = (ev) => { if (ev.button) return; arrastre = { x: ev.clientX, y: ev.clientY, cam: { ...cam }, m: 0 }; canvas.setPointerCapture(ev.pointerId); };
  const mover = (ev) => {
    if (!arrastre) {
      const k = cual(...enCanvas(ev));
      if (k !== sobre) { sobre = k; canvas.style.cursor = k ? "pointer" : ""; pintar(); }
      return;
    }
    const dx = ev.clientX - arrastre.x, dy = ev.clientY - arrastre.y;
    arrastre.m = Math.max(arrastre.m, Math.abs(dx) + Math.abs(dy));
    if (arrastre.m <= 5) return;
    cancelAnimationFrame(animacion);
    moviendo = true;
    if (cam.z > ZOOM_MOVER) {
      const [x, y] = correr(-dx, -dy, cam.z);
      cam.x = arrastre.cam.x + x;
      cam.y = arrastre.cam.y + y;
    } else cam.r = arrastre.cam.r + dx * 0.005;
    pintar();
  };
  const parar = () => { arrastre = null; if (moviendo) { moviendo = false; pintar(); } };
  const soltar = (ev) => { const toque = arrastre && arrastre.m < 6; if (toque) arrastre = null; else parar(); if (toque) alElegir(cual(...enCanvas(ev))); };
  const salir = () => { if (sobre && !arrastre) { sobre = null; pintar(); } };
  // La rueda sola baja la página; con Ctrl (o el gesto de pellizcar del panel táctil) acerca.
  const rueda = (ev) => { if (!ev.ctrlKey) return; ev.preventDefault(); cam.z = limitar(cam.z * Math.exp(-ev.deltaY * 0.004)); pintar(); };
  const oyentes = { pointerdown: bajar, pointermove: mover, pointerup: soltar, pointercancel: parar, pointerleave: salir, wheel: rueda };
  for (const [tipo, fn] of Object.entries(oyentes)) canvas.addEventListener(tipo, fn, { passive: tipo !== "wheel" });

  return {
    medir,
    // `formas`: Map código → [altura, color]. Lo que no venga queda blanco y plano.
    mostrar({ formas, rotulos: lista, texto, ms = 650 }) {
      rotulos = lista; textoDe = texto;
      for (const [k, b] of barrios) [b.h1, b.c1] = formas.get(k) || [4, SIN_DATO];
      animar(ms);
    },
    elegir(k) {
      if (k === elegido) return;
      elegido = k;
      const b = barrios.get(k);
      if (!b) return animar(800, { x: base.x, y: base.y, z: 1 });
      // Un poco abajo y a la derecha del centro: arriba a la izquierda está el título.
      const [x, y] = correr(-correrse[0], -correrse[1], ZOOM_BARRIO);
      animar(800, { x: b.x + x, y: b.y + y, z: ZOOM_BARRIO });
    },
    senalar(k) { sobre = k; pintar(); },
    girar: (lado) => animar(450, { r: cam.r + lado * 0.6 }),
    acercar: (veces) => animar(350, { z: limitar(cam.z * veces) }),
    destruir() {
      cancelAnimationFrame(animacion); cancelAnimationFrame(cuadro);
      for (const [tipo, fn] of Object.entries(oyentes)) canvas.removeEventListener(tipo, fn);
      chips.forEach((chip) => chip.remove());
    }
  };
};
