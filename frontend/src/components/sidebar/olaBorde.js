// Borde líquido del menú lateral: el filo derecho es una fila de puntos unidos por resortes.
// El de arriba (donde está el botón) sale primero, los demás lo siguen y todos se pasan un
// poco antes de asentarse. Aquí solo hay cálculo; quien dibuja es AppSidebar.

export const RADIO_BORDE = 18;
const PUNTOS = 10;
const PASO = 1 / 240;
const RETRASO = 0.13; // segundos que tarda la onda en bajar de punta a punta
const TENSION = 200; // cuánto arrastra cada punto a sus vecinos
const RESORTE = 260;

// Al contraer casi no rebota: el filo no debe morder los íconos.
const FRENO_ABRIR = 20;
const FRENO_CERRAR = 29;

export const crearOla = ({ alto, desde, hasta, anterior = null }) => ({
  alto,
  hasta,
  tiempo: 0,
  freno: hasta >= desde ? FRENO_ABRIR : FRENO_CERRAR,
  // Si se toca el botón a media animación, sigue desde donde iba y con su impulso.
  xs: anterior ? [...anterior.xs] : Array(PUNTOS).fill(desde),
  vs: anterior ? [...anterior.vs] : Array(PUNTOS).fill(0),
  metas: anterior ? [...anterior.metas] : Array(PUNTOS).fill(desde)
});

export const avanzarOla = (ola, segundos) => {
  const { xs, vs, metas } = ola;
  // Tras una pausa larga (pestaña dormida) no se recupera el tiempo perdido de golpe.
  let resta = Math.min(segundos, 0.05);
  while (resta > 0) {
    const dt = Math.min(PASO, resta);
    resta -= dt;
    ola.tiempo += dt;
    const fuerzas = xs.map((x, i) => {
      if (ola.tiempo >= (i / (PUNTOS - 1)) * RETRASO) metas[i] = ola.hasta;
      const arriba = xs[i - 1] ?? x;
      const abajo = xs[i + 1] ?? x;
      return RESORTE * (metas[i] - x) + TENSION * (arriba + abajo - 2 * x) - ola.freno * vs[i];
    });
    fuerzas.forEach((fuerza, i) => {
      vs[i] += fuerza * dt;
      xs[i] = Math.max(0, xs[i] + vs[i] * dt);
    });
  }
  return ola;
};

export const olaQuieta = ({ xs, vs, hasta, tiempo }) =>
  tiempo > RETRASO && xs.every((x, i) => Math.abs(x - hasta) < 0.4 && Math.abs(vs[i]) < 6);

const n = (valor) => Number(valor.toFixed(1));

// Contorno cerrado del menú: recto a la izquierda, esquinas redondeadas y el filo como curva
// suave que pasa por todos los puntos.
export const trazoOla = ({ xs, alto }, radio = RADIO_BORDE) => {
  const ultimo = xs.length - 1;
  const r1 = Math.min(radio, xs[0]);
  const r2 = Math.min(radio, xs[ultimo]);
  const y = (i) => radio + (i / ultimo) * (alto - 2 * radio);
  const tercio = (alto - 2 * radio) / ultimo / 3;
  const pendiente = (i) => ((xs[i + 1] ?? xs[i]) - (xs[i - 1] ?? xs[i])) / 6;
  let d = `M0 0H${n(xs[0] - r1)}A${n(r1)} ${radio} 0 0 1 ${n(xs[0])} ${n(y(0))}`;
  for (let i = 0; i < ultimo; i += 1) {
    d += `C${n(xs[i] + pendiente(i))} ${n(y(i) + tercio)} ${n(xs[i + 1] - pendiente(i + 1))} ${n(y(i + 1) - tercio)} ${n(xs[i + 1])} ${n(y(i + 1))}`;
  }
  return `${d}A${n(r2)} ${radio} 0 0 1 ${n(xs[ultimo] - r2)} ${n(alto)}H0Z`;
};

// Dónde está el filo a cierta altura: el botón va montado en él.
export const bordeEn = ({ xs, alto }, altura) => {
  const lugar = Math.min(1, Math.max(0, (altura - RADIO_BORDE) / (alto - 2 * RADIO_BORDE))) * (xs.length - 1);
  const i = Math.min(xs.length - 2, Math.floor(lugar));
  return xs[i] + (xs[i + 1] - xs[i]) * (lugar - i);
};
