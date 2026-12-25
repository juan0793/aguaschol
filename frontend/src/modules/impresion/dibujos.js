// Dibujo de cada departamento, en líneas: el mismo sirve para el PDF y para la copia en HTML.
// Un trazo es { p: puntos, c: cerrado, r: relleno 0–1, t: línea 0–1, g: grosor, b: relleno blanco }.
import { aclarar, hex } from "./areas.js";

const curva = (n, punto) => Array.from({ length: n + 1 }, (_, i) => punto(i / n, i));
const elipse = (cx, cy, rx, ry = rx, n = 32) => curva(n, (v) => [cx + Math.cos(v * 2 * Math.PI) * rx, cy + Math.sin(v * 2 * Math.PI) * ry]).slice(0, -1);
const gota = (cx, cy, r) => curva(36, (v) => { const a = v * 2 * Math.PI; return [cx + r * Math.sin(a) * Math.sin(a / 2) ** 1.5, cy - r * 1.55 * Math.cos(a) - (Math.cos(a) > 0 ? r * 0.35 * Math.cos(a) ** 4 : 0)]; }).slice(0, -1);
const linea = (g, t, ...p) => ({ p, g, t });

const puente = () => {
  const alto = 74, trazos = [];
  const cable = (x0, y0, x1, y1, flecha, n) => curva(n, (v) => [x0 + (x1 - x0) * v, (1 - v) * y0 + v * y1 + flecha * 4 * v * (1 - v)]);
  [cable(0, 62, 105, 14, 10, 11), cable(105, 14, 245, 14, 46, 15), cable(245, 14, 350, 62, 10, 11)].forEach((p) => {
    trazos.push(linea(1.6, 1, ...p), ...p.slice(1, -1).map(([x, y]) => linea(0.7, 0.55, [x, y], [x, alto])));
  });
  [105, 245].forEach((x) => trazos.push({ p: [[x - 6, 90], [x - 4, 9], [x + 4, 9], [x + 6, 90]], c: true, r: 1 }, ...[22, 40, 58].map((y) => ({ p: [[x - 2.2, y - 1.5], [x + 2.2, y - 1.5], [x + 2.2, y + 1.5], [x - 2.2, y + 1.5]], c: true, r: 1, b: true }))));
  trazos.push(linea(2.4, 1, [0, alto], [350, alto]));
  return { ancho: 350, alto: 92, trazos };
};

const olas = () => ({
  ancho: 728, alto: 40, completo: true,
  trazos: [[7, 0.2, 10], [6, 0.42, 17], [5, 1, 27]].map(([sube, r, base], i) => ({ c: true, r, p: [[0, 40], ...curva(90, (v) => [v * 728, base + sube * Math.sin((v * 728) / (58 - 7 * i) + i * 1.9)]), [728, 40]] }))
});

const ondas = () => ({
  ancho: 250, alto: 112,
  trazos: [
    ...Array.from({ length: 9 }, (_, i) => ({ p: elipse(125, 76, 14 + i * 13, (14 + i * 13) * 0.31, 44), c: true, t: 1 - i * 0.1, g: 2.6 - i * 0.22 })).reverse(),
    { p: gota(125, 42, 15), c: true, r: 1 },
    { p: curva(8, (v) => [118 + Math.sin(v * 1.3) * 4 - 1, 45 + v * 8]), t: 1, g: 2.2, b: true }
  ]
});

const tanques = () => {
  const trazos = [];
  [[8, 40, 66, 34, 0.45], [98, 8, 96, 48, 0.7], [218, 30, 74, 38, 0.3]].forEach(([x, y, w, h, agua]) => {
    const c = x + w / 2, bajo = y + h, nivel = y + h * (1 - agua);
    trazos.push(linea(2, 1, [x + 6, bajo], [x + 1, 105]), linea(2, 1, [x + w - 6, bajo], [x + w - 1, 105]), linea(2, 1, [c, bajo], [c, 105]), linea(2, 1, [x + 4, (bajo + 108) / 2], [x + w - 4, (bajo + 108) / 2]));
    trazos.push({ c: true, r: 0.55, p: [...curva(24, (v) => [x + v * w, nivel - Math.sin(v * 2 * Math.PI) * 2.6]), [x + w, bajo - 5], [x + w - 5, bajo], [x + 5, bajo], [x, bajo - 5]] });
    trazos.push({ c: true, t: 1, g: 2.2, p: [[x + 5, y], ...curva(14, (v) => [x + 5 + (w - 10) * v, y - 26 * v * (1 - v)]), [x + w, y + 5], [x + w, bajo - 5], [x + w - 5, bajo], [x + 5, bajo], [x, bajo - 5], [x, y + 5]] }, linea(1.6, 1, [x + 3, y + 1], [x + w - 3, y + 1]));
  });
  trazos.push(linea(2.4, 1, [0, 106], [300, 106]));
  return { ancho: 300, alto: 108, trazos };
};

const terreno = () => ({
  ancho: 290, alto: 108, regla: true,
  trazos: [
    ...Array.from({ length: 8 }, (_, i) => {
      const k = 1 - i * 0.115;
      return { c: true, t: i % 3 ? 0.55 : 0.9, g: i % 3 ? 0.9 : 1.9, p: curva(60, (v) => { const a = v * 2 * Math.PI, r = 1 + 0.16 * Math.sin(3 * a + 0.6) + 0.09 * Math.cos(5 * a); return [146 + i * 3 + Math.cos(a) * 122 * k * r, 56 - i * 1.5 + Math.sin(a) * 46 * k * r]; }).slice(0, -1) };
    }),
    ...[[106, 72], [174, 48], [216, 78]].flatMap(([x, y]) => [
      { c: true, r: 1, p: [[x, y], ...curva(20, (v) => { const a = Math.PI * (0.86 + v * 1.28); return [x + Math.cos(a) * 9, y - 17 + Math.sin(a) * 9]; })] },
      { c: true, r: 1, b: true, p: elipse(x, y - 17, 3.2, 3.2, 14) }
    ])
  ]
});

const HACER = { puente, olas, gota: ondas, tanques, terreno };
export const DIBUJOS = { puente: "Puente", olas: "Olas", gota: "Gota", tanques: "Tanques de agua", terreno: "Terreno", ninguno: "Sin dibujo" };
const hechos = {};
export const dibujo = (clave) => (HACER[clave] ? (hechos[clave] ||= HACER[clave]()) : null);

// Los colores van ya mezclados con blanco, sin transparencia: así cualquier impresora lo saca igual.
export function pintarDibujo(pdf, clave, acento, x, y, ancho, alto) {
  const figura = dibujo(clave);
  if (!figura) return;
  const sx = ancho / figura.ancho, sy = alto / figura.alto;
  figura.trazos.forEach(({ p, c = false, r = 0, t = 0, g = 1, b = false }) => {
    const puntos = p.map(([px, py]) => [x + px * sx, y + py * sy]);
    if (r) pdf.setFillColor(...(b ? [255, 255, 255] : aclarar(acento, r)));
    if (t) pdf.setDrawColor(...(b ? [255, 255, 255] : aclarar(acento, t))).setLineWidth(g * sy);
    pdf.lines(puntos.slice(1).map((punto, i) => [punto[0] - puntos[i][0], punto[1] - puntos[i][1]]), puntos[0][0], puntos[0][1], [1, 1], r && t ? "FD" : r ? "F" : "S", c);
  });
}

export const dibujoSvg = (clave, acento, clase = "") => {
  const figura = dibujo(clave);
  if (!figura) return "";
  const color = (parte, blanco) => (blanco ? "#fff" : hex(aclarar(acento, parte)));
  return `<svg class="${clase}" viewBox="0 0 ${figura.ancho} ${figura.alto}"${figura.completo ? ' preserveAspectRatio="none"' : ""} aria-hidden="true">${figura.trazos.map(({ p, c, r = 0, t = 0, g = 1, b }) => `<path d="M${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}${c ? "z" : ""}" fill="${r ? color(r, b) : "none"}"${t ? ` stroke="${color(t, b)}" stroke-width="${g.toFixed(2)}"` : ""}/>`).join("")}</svg>`;
};
