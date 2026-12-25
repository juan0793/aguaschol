// Tablero "quién y cuándo": columnas del periodo y sumas por persona. Lo comparten el
// registro de actividad y el consumo de la aplicación. Reglas puras.
const DIA_MS = 86_400_000;
const MAX_DIAS = 45;

export const isoDia = (fecha = new Date()) => new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const sumarDias = (dia, dias) => new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
const lunesDe = (dia) => sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7));
const texto = (dia, formato) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-HN", formato).replace(/\./g, "").replace(",", "");
export const textoHora = (hora) => `${hora % 12 || 12} ${hora < 12 ? "a. m." : "p. m."}`;

// Un día se ve por horas (de 6 a. m. a 6 p. m., o más si hubo algo antes o después);
// hasta 45 días, por día; más largo, por semana.
export const columnasDe = ({ desde, hasta, hoy = isoDia(), celdas = [] }) => {
  if (desde === hasta) {
    const horas = celdas.map(({ t }) => Number(t)).filter(Number.isFinite);
    const primera = Math.min(6, ...horas);
    return Array.from({ length: Math.max(18, ...horas) - primera + 1 }, (_, i) => primera + i)
      .map((hora) => ({ clave: String(hora), arriba: hora < 12 ? "am" : "pm", abajo: String(hora % 12 || 12), titulo: textoHora(hora) }));
  }
  const dias = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia);
  if (dias.length <= MAX_DIAS) {
    return dias.map((dia) => ({ clave: dia, arriba: texto(dia, { weekday: "short" }), abajo: String(Number(dia.slice(8))), titulo: texto(dia, { weekday: "long", day: "numeric", month: "long" }),
      hoy: dia === hoy, descanso: [0, 6].includes(new Date(`${dia}T00:00:00Z`).getUTCDay()) }));
  }
  return [...new Set(dias.map(lunesDe))].map((lunes) => ({ clave: lunes, arriba: texto(lunes, { month: "short" }), abajo: String(Number(lunes.slice(8))), semana: true,
    titulo: `Semana del ${texto(lunes, { day: "numeric", month: "long" })}`, hoy: lunes === lunesDe(hoy) }));
};
export const columnaDe = (t, columnas) => (columnas[0]?.semana ? lunesDe(t) : t);

/**
 * Suma celdas por fila y columna. Devuelve Map(fila → { total, columnas: Map(clave → { total, partes }) }),
 * con `partes` = Map(parte → valor), en el orden en que llegan.
 */
export const repartir = (celdas, columnas, { filaDe, parteDe, valorDe }) => {
  const filas = new Map();
  for (const celda of celdas) {
    const valor = valorDe(celda);
    if (!valor) continue;
    const llave = filaDe(celda);
    const fila = filas.get(llave) || { total: 0, columnas: new Map() };
    const clave = columnaDe(celda.t, columnas);
    const columna = fila.columnas.get(clave) || { total: 0, partes: new Map() };
    const parte = parteDe(celda);
    columna.partes.set(parte, (columna.partes.get(parte) || 0) + valor);
    columna.total += valor;
    fila.total += valor;
    fila.columnas.set(clave, columna);
    filas.set(llave, fila);
  }
  return filas;
};
export const mayorColumna = (filas) => Math.max(0, ...[...filas].flatMap((fila) => [...fila.columnas.values()].map(({ total }) => total)));

// Una acción que llega en vivo entra al tablero sin volver a consultar.
export const sumarEnVivo = (tablero, { actor_id: id, categoria: area, created_at: cuando, final }) => {
  const fecha = new Date(cuando);
  const t = tablero.por === "hora" ? String(fecha.getHours()) : isoDia(fecha);
  const celdas = tablero.celdas || [];
  const i = celdas.findIndex((celda) => celda.id === id && celda.t === t && celda.area === area);
  const base = i >= 0 ? celdas[i] : { id, t, area, n: 0, cerrados: 0 };
  const nueva = { ...base, n: base.n + 1, cerrados: base.cerrados + (final ? 1 : 0) };
  return { ...tablero, celdas: i >= 0 ? celdas.with?.(i, nueva) ?? celdas.map((c, k) => (k === i ? nueva : c)) : [...celdas, nueva] };
};

// "JUAN CARLOS PÉREZ" → "JC".
export const iniciales = (nombre) => String(nombre || "?").trim().split(/\s+/).slice(0, 2).map((parte) => parte[0]).join("").toUpperCase();
// Hay cuentas con el nombre en minúsculas: "oscar ivan alvarez" → "Oscar Ivan Alvarez".
export const nombrePropio = (nombre) => String(nombre || "").replace(/(^|\s)(\p{Ll})/gu, (todo) => todo.toUpperCase());
