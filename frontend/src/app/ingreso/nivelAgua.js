// Agua de la pantalla de ingreso: una superficie de puntos unidos por resortes sobre un
// nivel que sube y baja. Aquí solo hay cálculo; quien dibuja es AguaIngreso.jsx.
const PUNTOS = 56;
const PASO = 1 / 120;
const TENSION = 900; // qué tan rápido corre la onda hacia los lados
const RESORTE = 9; // qué tan rápido vuelve la superficie a quedar plana
const FRENO = 1.5;
const RESORTE_NIVEL = 66;
const FRENO_NIVEL = 12.4;

export const NIVEL_BASE = 0.06;

// El agua sube con cada dato escrito; al aprobarse el ingreso cubre la pantalla.
export const nivelDe = ({ usuario, clave, cargando, abriendo }) => {
  if (abriendo) return 1.12;
  return NIVEL_BASE + (usuario ? 0.03 : 0) + (clave ? 0.03 : 0) + (cargando ? 0.03 : 0);
};

export const crearAgua = (nivel = 0) => ({
  nivel, velocidad: 0, meta: nivel, tiempo: 0,
  ys: Array(PUNTOS).fill(0), vs: Array(PUNTOS).fill(0)
});

// x va de 0 a 1 a lo ancho; la fuerza va en píxeles por segundo (negativa = hacia arriba).
export const empujar = (agua, x, fuerza, ancho = 3) => {
  const centro = x * (PUNTOS - 1);
  agua.vs.forEach((_, i) => { agua.vs[i] += fuerza * Math.exp(-(((i - centro) / ancho) ** 2)); });
};

export const avanzarAgua = (agua, segundos) => {
  const { ys, vs } = agua;
  // Tras una pausa larga (pestaña dormida) no se recupera el tiempo perdido de golpe.
  for (let resta = Math.min(segundos, 0.05); resta > 1e-6; resta -= PASO) {
    const dt = Math.min(PASO, resta);
    agua.tiempo += dt;
    agua.velocidad += (RESORTE_NIVEL * (agua.meta - agua.nivel) - FRENO_NIVEL * agua.velocidad) * dt;
    agua.nivel += agua.velocidad * dt;
    const fuerzas = ys.map((y, i) => TENSION * ((ys[i - 1] ?? y) + (ys[i + 1] ?? y) - 2 * y) - RESORTE * y - FRENO * vs[i]);
    fuerzas.forEach((fuerza, i) => {
      vs[i] += fuerza * dt;
      ys[i] = Math.max(-70, Math.min(70, ys[i] + vs[i] * dt));
    });
  }
  return agua;
};

// Altura de la superficie en píxeles desde arriba, con el vaivén suave de fondo.
export const superficieEn = (agua, x, alto, ancho, fase = 0) => {
  const lugar = Math.min(1, Math.max(0, x)) * (PUNTOS - 1);
  const i = Math.min(PUNTOS - 2, Math.floor(lugar));
  const f = lugar - i;
  // Curva que pasa por los puntos (Catmull-Rom): sin quiebres cuando la onda es alta.
  const b = agua.ys[i];
  const c = agua.ys[i + 1];
  const a = agua.ys[i - 1] ?? b;
  const d = agua.ys[i + 2] ?? c;
  const onda = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  const px = x * ancho;
  const t = agua.tiempo;
  const vaiven = 7 * Math.sin(px / 210 + t * 0.9 + fase) + 4 * Math.sin(px / 96 - t * 1.3 + fase * 2);
  return alto * (1 - agua.nivel) + onda + vaiven;
};
