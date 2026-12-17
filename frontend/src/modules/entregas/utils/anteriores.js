// Reglas puras de la pestaña Anteriores: la serie de la gráfica (un día o una
// semana por columna), la lista agrupada por día y los textos de fechas.
import { addDaysIso } from "./entregasDate.js";

const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Más de estos días en la gráfica ya no se leen como columnas: se pasa a semanas.
export const MAX_DIAS_EN_GRAFICA = 62;

const partes = (iso) => {
  const [y, m, d] = String(iso).split("-").map(Number);
  return { y, m, d, semana: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
};

const diasEntre = (desde, hasta) => Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);

// Lunes de la semana de la fecha (las semanas de trabajo empiezan en lunes).
export const lunesDe = (iso) => {
  const { semana } = partes(iso);
  return addDaysIso(iso, -((semana + 6) % 7));
};

const vacia = () => ({ lotes: 0, abiertos: 0, asignadas: 0, en_ruta: 0, entregadas: 0, sobrantes: 0 });
const sumar = (a, b) => ({
  lotes: a.lotes + (Number(b.lotes) || 0),
  abiertos: a.abiertos + (Number(b.abiertos) || 0),
  asignadas: a.asignadas + (Number(b.asignadas) || 0),
  en_ruta: a.en_ruta + (Number(b.en_ruta) || 0),
  entregadas: a.entregadas + (Number(b.entregadas) || 0),
  sobrantes: a.sobrantes + (Number(b.sobrantes) || 0)
});

// Efectividad de lo ya cerrado; null si todo sigue en ruta o no hubo nada.
export const efectividadDe = ({ entregadas = 0, sobrantes = 0 } = {}) => {
  const base = (Number(entregadas) || 0) + (Number(sobrantes) || 0);
  return base > 0 ? Math.round(((Number(entregadas) || 0) / base) * 1000) / 10 : null;
};

// La serie que dibuja la gráfica. Rellena los días sin lotes (para que el hueco se
// vea) entre `desde` (o el primer día con datos) y `hasta`. Con más de
// MAX_DIAS_EN_GRAFICA días, cada columna es una semana de lunes a domingo.
export const serieDeDias = (porDia = [], { desde = "", hasta = "" } = {}) => {
  const datos = new Map(porDia.filter((dia) => dia?.fecha).map((dia) => [dia.fecha, dia]));
  const fechas = [...datos.keys()].sort();
  const inicio = desde || fechas[0] || hasta;
  const fin = hasta || fechas[fechas.length - 1] || desde;
  if (!inicio || !fin || inicio > fin) return { modo: "dia", columnas: [] };

  const total = diasEntre(inicio, fin) + 1;
  if (total <= MAX_DIAS_EN_GRAFICA) {
    const columnas = [];
    for (let i = 0; i < total; i += 1) {
      const fecha = addDaysIso(inicio, i);
      const { d, m, semana } = partes(fecha);
      const valores = sumar(vacia(), datos.get(fecha) || {});
      columnas.push({
        clave: fecha,
        desde: fecha,
        hasta: fecha,
        dia: d,
        inicial: DIAS_CORTOS[semana],
        mes: d === 1 || i === 0 ? MESES_CORTOS[m - 1] : "",
        domingo: semana === 0,
        ...valores,
        efectividad: efectividadDe(valores)
      });
    }
    return { modo: "dia", columnas };
  }

  const columnas = [];
  for (let lunes = lunesDe(inicio); lunes <= fin; lunes = addDaysIso(lunes, 7)) {
    const domingo = addDaysIso(lunes, 6);
    const desdeCol = lunes < inicio ? inicio : lunes;
    const hastaCol = domingo > fin ? fin : domingo;
    let valores = vacia();
    for (let fecha = desdeCol; fecha <= hastaCol; fecha = addDaysIso(fecha, 1)) {
      if (datos.has(fecha)) valores = sumar(valores, datos.get(fecha));
    }
    const { d, m } = partes(desdeCol);
    columnas.push({
      clave: desdeCol,
      desde: desdeCol,
      hasta: hastaCol,
      dia: d,
      inicial: "sem",
      mes: columnas.length === 0 || d <= 7 ? MESES_CORTOS[m - 1] : "",
      domingo: false,
      ...valores,
      efectividad: efectividadDe(valores)
    });
  }
  return { modo: "semana", columnas };
};

// Un tope "redondo" para la escala de la gráfica (100, 250, 500, 1 000…).
export const topeDeEscala = (maximo) => {
  const valor = Number(maximo) || 0;
  if (valor <= 0) return 10;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  const paso = [1, 2, 2.5, 5, 10].find((factor) => factor * potencia >= valor) || 10;
  return paso * potencia;
};

// Lotes de la página agrupados por día, en el orden en que llegan (más reciente primero).
export const agruparPorDia = (lotes = []) => {
  const grupos = [];
  const porFecha = new Map();
  for (const lote of lotes) {
    const fecha = String(lote.fecha || "").slice(0, 10);
    let grupo = porFecha.get(fecha);
    if (!grupo) {
      grupo = { fecha, items: [], ...vacia() };
      porFecha.set(fecha, grupo);
      grupos.push(grupo);
    }
    grupo.items.push(lote);
    const abierto = lote.estado === "ABIERTO";
    const asignadas = Number(lote.total_asignadas) || 0;
    const sobrantes = abierto ? 0 : Number(lote.total_sobrantes) || 0;
    Object.assign(grupo, sumar(grupo, {
      lotes: 1,
      abiertos: abierto ? 1 : 0,
      asignadas,
      en_ruta: abierto ? asignadas : 0,
      entregadas: abierto ? 0 : asignadas - sobrantes,
      sobrantes
    }));
  }
  return grupos.map((grupo) => ({ ...grupo, efectividad: efectividadDe(grupo) }));
};

// "jueves 10 de diciembre" (con el año si no es el de referencia).
export const diaEnPalabras = (iso, anioReferencia) => {
  if (!iso) return "";
  const { y, m, d, semana } = partes(iso);
  const anio = anioReferencia && Number(anioReferencia) !== y ? ` de ${y}` : "";
  return `${DIAS[semana]} ${d} de ${MESES[m - 1]}${anio}`;
};

// "11 nov – 10 dic", "10 dic", "hasta el 10 dic" o "todo".
export const rangoEnPalabras = (desde, hasta) => {
  const corta = (iso) => {
    const { d, m } = partes(iso);
    return `${d} ${MESES_CORTOS[m - 1]}`;
  };
  if (desde && hasta) return desde === hasta ? corta(desde) : `${corta(desde)} – ${corta(hasta)}`;
  if (hasta) return `hasta el ${corta(hasta)}`;
  if (desde) return `desde el ${corta(desde)}`;
  return "todo";
};

// Nombre de lo elegido en la gráfica: un día ("jueves 10 de diciembre") o una
// semana ("semana del 7 al 13 dic").
export const seleccionEnPalabras = (desde, hasta, anioReferencia) => {
  if (!desde) return "";
  if (!hasta || desde === hasta) return diaEnPalabras(desde, anioReferencia);
  const a = partes(desde);
  const b = partes(hasta);
  return a.m === b.m
    ? `semana del ${a.d} al ${b.d} ${MESES_CORTOS[b.m - 1]}`
    : `semana del ${a.d} ${MESES_CORTOS[a.m - 1]} al ${b.d} ${MESES_CORTOS[b.m - 1]}`;
};

// Fechas civiles, independientes de la hora y de la zona horaria del navegador.
export function periodoCalendario(fecha, mensual) {
  const inicio = mensual ? fecha.slice(0, 7) + "-01" : lunesDe(fecha);
  const siguiente = mensual ? addDaysIso(inicio, 31).slice(0, 7) + "-01" : addDaysIso(inicio, 7);
  const fin = addDaysIso(siguiente, -1);
  const primero = lunesDe(inicio);
  const ultimo = addDaysIso(lunesDe(fin), 6);
  const dias = Array.from({ length: diasEntre(primero, ultimo) + 1 }, (_, i) => addDaysIso(primero, i));
  const titulo = mensual
    ? MESES[partes(inicio).m - 1] + " " + inicio.slice(0, 4)
    : rangoEnPalabras(inicio, fin) + " · " + fin.slice(0, 4);
  return { inicio, fin, dias, titulo, anterior: addDaysIso(inicio, -1), siguiente };
}
