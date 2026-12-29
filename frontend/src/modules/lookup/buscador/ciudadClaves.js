// La ciudad de Buscar clave: un solo dibujo que se acerca según lo escrito. Ciudad → barrio →
// manzana, y la manzana se abre en lotes (más alto debe más; punteado: Aguas no lo tiene).
// Los lotes van en orden de clave: su forma real no se conoce. Canvas 2D; en reposo no dibuja.
const GIRO = -0.42, INCLINACION = 0.58, ELEVACION = 0.815;
const COS = Math.cos(GIRO), SEN = Math.sin(GIRO);
const BAJO = 500; // en columna (teléfono) el dibujo es más bajo que esto y nada va encima
const DURA_MS = 480, LENTO_MS = 60;
const GRIS = [214, 224, 234], AZUL = [127, 176, 234], FONDO = [241, 245, 249], NOCHE = [16, 42, 67];
const BLANCO = [255, 255, 255], ELEGIDO = [20, 101, 217];
const LETRA = "'Figtree Variable', system-ui, sans-serif";
const LEJOS = -20000; // una manzana que no está en el plano se dibuja aparte, sin calles alrededor

const mezcla = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
const profundidad = (p) => p.reduce((s, a) => s + a[0] * SEN + a[1] * COS, 0) / p.length;
const quieto = () => document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dentro = (p, x, y) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  }
  return r;
};

// Reparte los lotes en hileras dentro del sitio de su manzana. `alto` va en metros del plano.
export const armarBloque = (sitio, lotes) => {
  const n = lotes.length, hileras = n < 4 ? 1 : n <= 28 ? 2 : n <= 72 ? 4 : 6, cols = Math.ceil(n / hileras);
  const largo = hileras === 1 ? 52 : 37, w = Math.max(hileras === 1 ? 26 * cols : 60, cols * 13.2), h = hileras * largo, paso = w / cols;
  const escala = Math.min(2.5, Math.max(0.5, Math.sqrt((sitio?.area || w * h) / (w * h))));
  let largoMayor = 0, ang = 0;
  sitio?.p.forEach((a, i) => {
    const b = sitio.p[(i + 1) % sitio.p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > largoMayor) { largoMayor = d; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  });
  // El lado largo corre de izquierda a derecha en la pantalla.
  while (ang + GIRO > Math.PI / 4) ang -= Math.PI / 2;
  while (ang + GIRO < -Math.PI / 4) ang += Math.PI / 2;
  const u = [Math.cos(ang) * escala, Math.sin(ang) * escala], cx = sitio?.x ?? LEJOS, cy = sitio?.y ?? 0;
  const punto = (a, c) => [cx + u[0] * a - u[1] * c, cy + u[1] * a + u[0] * c];
  const mayor = Math.max(1, ...lotes.map((l) => l.saldo)), g = 1.1;
  const caja = (x0, y0, x1, y1) => [punto(x0, y0), punto(x1, y0), punto(x1, y1), punto(x0, y1)];
  return {
    escala, paso, fuera: !sitio, suelo: caja(-w / 2 - 5, -h / 2 - 5, w / 2 + 5, h / 2 + 5),
    lotes: lotes.map((lote, i) => {
      const hilera = Math.floor(i / cols), col = hilera % 2 ? cols - 1 - (i % cols) : i % cols;
      const x = -w / 2 + col * paso, y = h / 2 - (hilera + 1) * largo;
      const p = caja(x + g, y + g, x + paso - g, y + largo - g);
      return { ...lote, p, alto: (lote.sin ? 0 : lote.saldo > 0 ? 5 + 19 * Math.sqrt(lote.saldo / mayor) : 3) * escala, delante: hilera % 2 === 0, d: profundidad(p) };
    }).sort((a, b) => a.d - b.d)
  };
};

/**
 * plano: { m: [[barrio, puntos, manzana?]], q: quebradas } · nombre(codigo): nombre del barrio
 * vista: { nivel, barrio, mz, lotes, sel, marcas: ["99-01"], hoja }
 */
export const crearCiudad = ({ canvas, marco, plano, nombre }) => {
  // Con el procesador: miles de trazos pequeños le cuestan más a una gráfica integrada.
  const cx = canvas.getContext("2d", { willReadFrequently: true });
  const porLlave = new Map(), porBarrio = new Map();
  const manzanas = plano.m.map(([barrio, original, mz]) => {
    let area = 0;
    original.forEach((a, i) => { const b = original[(i + 1) % original.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const p = area < 0 ? [...original].reverse() : original;
    const m = { barrio, mz: mz || "", p, area: Math.abs(area) / 2, x: p.reduce((s, a) => s + a[0], 0) / p.length, y: p.reduce((s, a) => s + a[1], 0) / p.length };
    if (mz) porLlave.set(`${barrio}-${mz}`, m);
    if (barrio) porBarrio.set(barrio, [...(porBarrio.get(barrio) || []), m]);
    return m;
  }).sort((a, b) => (a.x * SEN + a.y * COS) - (b.x * SEN + b.y * COS));
  manzanas.forEach((m, i) => { m.i = i; });
  // El encuadre de la ciudad sale de su grueso, no de un caserío suelto.
  const corte = (eje) => { const v = manzanas.filter((m) => m.barrio).map((m) => m[eje]).sort((a, b) => a - b); return [v[Math.floor(v.length * 0.02)] || 0, v[Math.floor(v.length * 0.98)] || 1]; };
  const [x0, x1] = corte("x"), [y0, y1] = corte("y");
  const casco = manzanas.filter((m) => m.barrio && m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1).flatMap((m) => m.p);

  let W = 0, H = 0, dpr = 1, cam = null, meta = null, vista = { nivel: "ciudad" };
  let luz = {}, sube = 0, bloque = null, zonas = [], sobre = "";
  let cuadro = 0, reloj = 0, lentos = 0, ligero = false;

  const pr = (x, y, z = 0, k = cam) => {
    const dx = x - k.x, dy = y - k.y;
    return [k.ox + (dx * COS - dy * SEN) * k.e, k.oy + (dx * SEN + dy * COS) * k.e * INCLINACION - z * k.e * ELEVACION];
  };
  // Lo que ocupa el resultado, con sus márgenes (buscador.css).
  const libre = () => (H < BAJO || (vista.nivel === "ciudad" && !vista.marcas) ? W - 6 : W - (window.innerWidth <= 1360 ? 520 : 580));
  const encuadre = () => {
    const movil = H < BAJO, lejos = vista.nivel === "ciudad";
    const caja = movil ? [14, 14, W - 14, H - 14]
      : lejos ? [vista.marcas ? 40 : W * 0.18, vista.marcas ? 170 : 120, vista.marcas ? libre() : W + 20, vista.marcas ? H - 60 : H + 130]
        : [40, 236, libre(), H - (!vista.hoja ? 76 : window.innerHeight <= 780 ? 170 : 240)];
    const puntos = vista.nivel === "manzana" && bloque ? bloque.lotes.flatMap((l) => [...l.p, ...l.p.map((a) => [a[0], a[1], 24 * bloque.escala])])
      : lejos ? casco : porBarrio.get(vista.barrio).flatMap((m) => m.p);
    const k = { x: 0, y: 0, ox: 0, oy: 0, e: 1 }, q = puntos.map((a) => pr(a[0], a[1], a[2], k));
    let [ax, bx, ay, by] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of q) { ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
    const e = Math.min((caja[2] - caja[0]) / (bx - ax), Math.max(60, caja[3] - caja[1]) / (by - ay)) * (lejos ? 1 : 0.96);
    const sx = (ax + bx) / 2, sy = (ay + by) / 2 / INCLINACION;
    return { x: sx * COS + sy * SEN, y: sy * COS - sx * SEN, e, ox: (caja[0] + caja[2]) / 2, oy: (caja[1] + caja[3]) / 2 };
  };

  const camino = (l) => { cx.beginPath(); l.forEach((a, i) => (i ? cx.lineTo(a[0], a[1]) : cx.moveTo(a[0], a[1]))); cx.closePath(); };
  const prisma = (p, alto, tinta, borde) => {
    const abajo = p.map((a) => pr(a[0], a[1])), arriba = p.map((a) => pr(a[0], a[1], alto));
    if (alto * cam.e > 1) abajo.forEach((a, i) => {
      const j = (i + 1) % p.length, b = abajo[j];
      if (b[0] - a[0] >= 0) return; // cara de atrás
      camino([a, b, arriba[j], arriba[i]]);
      cx.fillStyle = mezcla(tinta, NOCHE, b[1] - a[1] > 0 ? 0.3 : 0.16);
      cx.fill();
    });
    camino(arriba); cx.fillStyle = mezcla(tinta, NOCHE, 0); cx.fill();
    if (borde) { cx.strokeStyle = borde; cx.lineWidth = 1; cx.stroke(); }
    return arriba;
  };
  const letra = (px, peso) => { cx.font = `${peso} ${px}px ${LETRA}`; };
  const numero = (texto, x, y, color = "#102a43") => { cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillStyle = color; cx.fillText(texto, x, y); };
  const rotulo = (x, y, uno, otro) => {
    letra(15, 700);
    const corto = uno.length > 34 ? `${uno.slice(0, 33)}…` : uno, a = cx.measureText(corto).width;
    letra(13, 600);
    const w = Math.max(a, cx.measureText(otro).width) + 24, h = 48;
    const lx = Math.max(6, Math.min(libre() + (H < BAJO ? 0 : 20) - w, x - 18)), ly = Math.max(6, y - h - 26);
    cx.strokeStyle = "#102a43"; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, ly + h); cx.stroke();
    cx.fillStyle = "#102a43"; cx.beginPath(); cx.roundRect(lx, ly, w, h, 6); cx.fill();
    cx.textAlign = "left"; cx.textBaseline = "alphabetic";
    cx.fillStyle = "#fff"; letra(15, 700); cx.fillText(corto, lx + 12, ly + 20);
    cx.fillStyle = "#d3e2f2"; letra(13, 600); cx.fillText(otro, lx + 12, ly + 38);
  };

  const dibujarBloque = () => {
    let encima = null;
    camino(bloque.suelo.map((a) => pr(a[0], a[1]))); cx.fillStyle = "#cfdae5"; cx.fill();
    for (const l of bloque.lotes) {
      const elegido = vista.sel === l.base;
      let t;
      if (l.sin) {
        t = l.p.map((a) => pr(a[0], a[1]));
        camino(t); cx.fillStyle = elegido ? "#ffbe4d" : "#ffd58a"; cx.fill();
        cx.setLineDash([5, 4]); cx.strokeStyle = "#a35f00"; cx.lineWidth = elegido ? 3 : 1.5; cx.stroke(); cx.setLineDash([]);
      } else t = prisma(l.p, l.alto * sube, elegido ? ELEGIDO : l.saldo > 0 ? AZUL : BLANCO, elegido ? "#0b3f73" : "rgba(16,42,67,.28)");
      // En un lote bajo el número se corre hacia el frente: el vecino alto le taparía el centro.
      const bajo = l.alto < 4 * bloque.escala, frente = l.delante ? t[2] : t[1], ras = bajo ? (l.delante ? 0.32 : 0.2) : 0;
      let mx = t.reduce((s, a) => s + a[0] / 4, 0), my = t.reduce((s, a) => s + a[1] / 4, 0);
      mx += (frente[0] - mx) * ras; my += (frente[1] - my) * ras;
      const px = Math.min(20, cam.e * bloque.escala * bloque.paso * (l.lote.length > 2 ? 0.28 : 0.38));
      if (px > 8) { letra(px, 700); numero(l.lote, mx, my, elegido && !l.sin ? "#fff" : undefined); }
      zonas.unshift({ t, base: l.base });
      if (elegido) encima = [mx, my - (px > 8 ? px * 0.75 : 0), l];
    }
    return encima;
  };

  const dibujar = () => {
    if (!W || !cam) return;
    zonas = [];
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    cx.lineJoin = "round"; cx.lineCap = "round"; cx.strokeStyle = "#b5d3ec"; cx.lineWidth = Math.max(1.5, Math.min(60, 26 * cam.e));
    cx.beginPath();
    for (const linea of plano.q) linea.forEach((a, i) => { const q = pr(a[0], a[1]); if (i) cx.lineTo(q[0], q[1]); else cx.moveTo(q[0], q[1]); });
    cx.stroke();
    const cerca = vista.nivel !== "ciudad", abierta = bloque && sube > 0.01 ? porLlave.get(bloque.llave) : null;
    const alto = cerca ? 16 : 110; // desde lejos, lo encontrado tiene que asomar
    const numeros = []; // al final: en el plano hay manzanas encimadas que taparían los de atrás
    for (const m of manzanas) {
      if (m === abierta) continue;
      const c = pr(m.x, m.y);
      if (c[0] < -200 || c[0] > W + 200 || c[1] < -200 || c[1] > H + 260) continue;
      const v = luz[m.i] || 0;
      const tinta = !cerca && m.barrio && m.barrio === sobre ? AZUL
        : cerca && !v ? FONDO.map((f, i) => f + (GRIS[i] - f) * 0.62)
          : GRIS.map((g, i) => g + (AZUL[i] - g) * v);
      const t = prisma(m.p, (cerca && !v ? 0 : 12) + v * alto, tinta, v > 0.5 && m.mz && vista.nivel === "barrio" ? "#0b3f73" : null);
      if (v > 0.5 && m.mz && vista.nivel === "barrio") {
        const q = pr(m.x, m.y, 28), px = Math.min(24, cam.e * 34);
        if (px >= 9) numeros.push([m.mz, q[0], q[1], px]);
      }
      zonas.unshift({ t, barrio: m.barrio, mz: m.mz });
    }
    for (const [mz, x, y, px] of numeros) { letra(px, 700); numero(mz, x, y); }
    const encima = bloque && sube > 0.01 ? dibujarBloque() : null;
    if (encima && vista.nivel === "manzana") rotulo(encima[0], encima[1], encima[2].nombre, encima[2].dato);
    if (!cerca && sobre) {
      const l = porBarrio.get(sobre) || [];
      const q = pr(l.reduce((s, m) => s + m.x / l.length, 0), l.reduce((s, m) => s + m.y / l.length, 0), 24);
      rotulo(q[0], q[1], nombre(sobre) || `Barrio ${sobre}`, `Clave ${sobre}-…`);
    }
  };

  const poner = (desde, parte) => {
    const s = 1 - (1 - parte) ** 3, m = meta.cam, d = desde.cam;
    if (!d) cam = m;
    else {
      const r = m.e / d.e, f = Math.abs(r - 1) < 0.02 ? s : (1 - r ** -s) / (1 - 1 / r);
      cam = { x: d.x + (m.x - d.x) * f, y: d.y + (m.y - d.y) * f, ox: d.ox + (m.ox - d.ox) * s, oy: d.oy + (m.oy - d.oy) * s, e: d.e * r ** s };
    }
    const une = {};
    for (const k of new Set([...Object.keys(desde.luz), ...Object.keys(meta.luz)])) {
      const v = (desde.luz[k] || 0) + ((meta.luz[k] || 0) - (desde.luz[k] || 0)) * s;
      if (v > 0.002) une[k] = v;
    }
    luz = une;
    sube = desde.sube + (meta.sube - desde.sube) * s;
    dibujar();
  };

  const ir = (nueva, { sinMover = false } = {}) => {
    const antes = bloque;
    vista = { ...nueva };
    if (vista.nivel === "barrio" && !porBarrio.has(vista.barrio)) vista.nivel = "ciudad";
    if (vista.nivel === "manzana") {
      const llave = `${vista.barrio}-${vista.mz}`;
      if (bloque?.llave !== llave || bloque.origen !== vista.lotes) bloque = { ...armarBloque(porLlave.get(llave), vista.lotes), llave, origen: vista.lotes };
    }
    if (!W) return;
    const prendidas = vista.marcas ? vista.marcas.map((k) => porLlave.get(k)).filter(Boolean) : vista.nivel === "barrio" ? porBarrio.get(vista.barrio) : [];
    const mismo = antes && bloque && antes.llave === bloque.llave;
    meta = { cam: encuadre(), luz: vista.nivel === "manzana" ? {} : Object.fromEntries(prendidas.map((m) => [m.i, 1])), sube: vista.nivel === "manzana" ? 1 : 0 };
    cancelAnimationFrame(cuadro); clearTimeout(reloj);
    // Lo que no está en el plano aparece en su sitio: no hay camino que recorrer.
    const salto = cam && Math.abs(cam.x - meta.cam.x) > 12000;
    const desde = { cam: salto ? null : cam, luz, sube: mismo ? sube : vista.nivel === "manzana" ? 0 : sube };
    const igual = cam && desde.sube === meta.sube && Math.abs(cam.e / meta.cam.e - 1) < 0.001 && Math.hypot(cam.x - meta.cam.x, cam.y - meta.cam.y) < 0.5
      && Math.abs(cam.oy - meta.cam.oy) < 0.5 && Object.keys(luz).length === Object.keys(meta.luz).length && Object.keys(luz).every((k) => meta.luz[k]);
    if (sinMover || !cam || igual || ligero || quieto()) { poner({ cam: null, luz: meta.luz, sube: meta.sube }, 1); return; }
    const inicio = performance.now();
    let previo = 0;
    const paso = (ahora) => {
      // Tres cuadros lentos: este equipo no puede con el movimiento y desde ahí se muestra de una vez.
      if (previo && ahora - previo > LENTO_MS && (lentos += 1) >= 3) ligero = true;
      previo = ahora;
      const parte = ligero ? 1 : Math.min(1, Math.max(0, (ahora - inicio) / DURA_MS));
      poner(desde, parte);
      if (parte < 1) cuadro = requestAnimationFrame(paso);
      else clearTimeout(reloj);
    };
    cuadro = requestAnimationFrame(paso);
    reloj = setTimeout(() => { cancelAnimationFrame(cuadro); poner(desde, 1); }, DURA_MS + 250); // si no hay cuadros, termina igual
  };

  const medir = () => {
    const w = marco.clientWidth, h = marco.clientHeight;
    if (!w || (w === W && h === H)) return;
    W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ir(vista, { sinMover: true });
  };
  const observador = new ResizeObserver(medir);
  observador.observe(marco);
  document.fonts?.ready.then(() => dibujar());

  return {
    ir, medir,
    ubicada: (barrio, mz) => (mz ? porLlave.has(`${barrio}-${mz}`) : porBarrio.has(barrio)),
    en: (ev) => { const c = canvas.getBoundingClientRect(), x = ev.clientX - c.left, y = ev.clientY - c.top; return zonas.find((z) => dentro(z.t, x, y)) || null; },
    senalar: (zona) => {
      canvas.style.cursor = zona && (zona.base || zona.barrio) ? "pointer" : "";
      const barrio = (vista.nivel === "ciudad" && zona?.barrio) || "";
      if (barrio !== sobre) { sobre = barrio; dibujar(); }
    },
    destruir: () => { observador.disconnect(); cancelAnimationFrame(cuadro); clearTimeout(reloj); W = 0; }
  };
};
