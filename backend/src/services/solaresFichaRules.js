// Ficha de un solar baldío (2026-12-10): ciclo por ciclo, qué pasó con su factura
// (del reporte de entregas: lo que quedó sin entregar, con técnico, motivo y
// observación, o el lote del barrio si se entregó) y cuánto debía la cuenta en el
// padrón al cerrar ese ciclo. El reporte de entregas no guarda montos: la deuda de
// cada ciclo sale de la copia del padrón importada en esa fecha (la más reciente
// hasta el cierre del ciclo); el ciclo en curso usa el padrón vigente.

import { addDays, diffInDays, toIsoDate } from "./entregasRules.js";
import { entregaDelCiclo } from "./entregasExclusionesRules.js";

export const MAX_CICLOS_FICHA = 12;
// Un corte cubre las fechas hasta 45 días antes; lo que quede fuera de un corte se
// agrupa por mes (así se arma también la carga histórica de los barrios).
const ALCANCE_CORTE = 45;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const redondear = (valor) => Number(Number(valor || 0).toFixed(2));
const ultimoDiaDelMes = (mes) => {
  const [anio, numero] = mes.split("-").map(Number);
  return toIsoDate(new Date(Date.UTC(anio, numero, 0)));
};
const fechaCorta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const mesTexto = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;

// El ciclo de una fecha. Con cortes declarados: del día siguiente al corte anterior
// hasta el corte. Después del último corte (hasta 45 días): el ciclo en curso.
// Sin corte cercano: el mes calendario.
export const cicloSolar = (fecha, cortes = [], hoy = fecha) => {
  const ordenados = [...new Set(cortes.map(toIsoDate).filter(Boolean))].sort();
  const indice = ordenados.findIndex((corte) => corte >= fecha);
  if (indice >= 0 && (indice > 0 || diffInDays(fecha, ordenados[indice]) <= ALCANCE_CORTE)) {
    const corte = ordenados[indice];
    const inicio = indice > 0 ? addDays(ordenados[indice - 1], 1) : "";
    return { clave: corte, inicio, fin: corte, cerrado: true, etiqueta: `${inicio ? `${fechaCorta(inicio)} al ` : "Al "}${fechaCorta(corte)}` };
  }
  const ultimo = ordenados[ordenados.length - 1];
  if (ultimo && fecha > ultimo && diffInDays(ultimo, fecha) <= ALCANCE_CORTE && diffInDays(ultimo, hoy) <= ALCANCE_CORTE) {
    return { clave: `actual-${ultimo}`, inicio: addDays(ultimo, 1), fin: hoy, cerrado: false, etiqueta: `Desde ${fechaCorta(addDays(ultimo, 1))} (en curso)` };
  }
  const mes = fecha.slice(0, 7);
  const fin = ultimoDiaDelMes(mes);
  const enCurso = hoy.slice(0, 7) === mes;
  return { clave: mes, inicio: `${mes}-01`, fin: enCurso ? hoy : fin, cerrado: !enCurso, etiqueta: `${mesTexto(mes)}${enCurso ? " (en curso)" : ""}` };
};

// Para cada fecha de cierre, la copia del padrón más reciente hasta ese día.
// `versiones`: [{ codigo_lote, fecha }] (fecha AAAA-MM-DD).
export const versionHasta = (versiones = [], fin = "") => {
  let elegida = null;
  for (const version of versiones) {
    if (version.fecha && version.fecha <= fin && (!elegida || version.fecha >= elegida.fecha)) elegida = version;
  }
  return elegida;
};

const sumarCuentas = (abonados = [], saldos) => {
  if (!saldos) return null;
  let encontradas = 0;
  const suma = { capital: 0, mora: 0, total: 0 };
  for (const abonado of abonados) {
    const fila = saldos.get(abonado);
    if (!fila) continue;
    encontradas += 1;
    suma.capital += Number(fila.capital || 0);
    suma.mora += Number(fila.mora || 0);
    suma.total += Number(fila.total || 0);
  }
  return encontradas ? { capital: redondear(suma.capital), mora: redondear(suma.mora), total: redondear(suma.total) } : null;
};

// Arma los ciclos de la ficha (del más viejo al más reciente, como máximo los últimos
// MAX_CICLOS_FICHA). `solar`: el de la lista (con `entregas`, `cuentas`, `saldo`).
// `lotes`: los del barrio [{ id, fecha, estado, tecnico, tipo_documento }].
// `cortes`: fechas de corte. `versiones`: copias del padrón disponibles.
// `saldosDe(version)`: Map abonado → { capital, mora, total } de esa copia (o null).
// `semillas`: fechas que abren su ciclo aunque no tengan lotes ni documentos (la franja
// de la lista las usa para no saltarse un mes sin nada).
export const armarCiclosSolar = ({ solar, lotes = [], cortes = [], versiones = [], saldosDe = () => null, abonados = [], hoy, maximo = MAX_CICLOS_FICHA, semillas = [] }) => {
  const dia = toIsoDate(hoy) || toIsoDate(new Date());
  const ciclos = new Map();
  const ciclo = (fecha) => {
    const datos = cicloSolar(fecha, cortes, dia);
    if (!ciclos.has(datos.clave)) ciclos.set(datos.clave, { ...datos, documentos: [], lotes: [] });
    return ciclos.get(datos.clave);
  };
  for (const documento of solar?.entregas || []) {
    if (documento.fecha) ciclo(documento.fecha).documentos.push(documento);
  }
  for (const lote of lotes) {
    const fecha = toIsoDate(lote.fecha);
    if (fecha) ciclo(fecha).lotes.push({ ...lote, fecha });
  }
  for (const semilla of semillas) ciclo(semilla);
  ciclo(dia);

  const ordenados = [...ciclos.values()].sort((a, b) => a.fin.localeCompare(b.fin)).slice(-maximo);
  let anterior = null;
  return ordenados.map((item) => {
    const actual = !item.cerrado;
    const version = actual ? null : versionHasta(versiones, item.fin);
    const deuda = actual
      ? (solar?.saldo && solar.cuentas?.length ? { ...solar.saldo } : null)
      : sumarCuentas(abonados, version ? saldosDe(version) : null);
    const entrega = entregaDelCiclo({ documentos: item.documentos, lotes: item.lotes, barrio: solar?.barrio_codigo || "" });
    const fila = {
      clave: item.clave,
      etiqueta: item.etiqueta,
      inicio: item.inicio,
      fin: item.fin,
      en_curso: actual,
      estado: entrega.estado,
      tecnico: entrega.tecnico || "",
      fecha: entrega.fecha || "",
      lote_id: entrega.lote_id ?? null,
      documentos: item.documentos
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
        .map((documento) => ({
          id: documento.id,
          fecha: documento.fecha,
          tecnico: documento.tecnico,
          motivo: documento.motivo,
          observacion: documento.observacion,
          estado: documento.estado,
          detecta: documento.detecta,
          lote_id: documento.lote_id
        })),
      deuda,
      padron: actual ? "vigente" : version ? version.fecha : "",
      aumento: deuda && anterior ? redondear(deuda.total - anterior.total) : null
    };
    if (deuda) anterior = deuda;
    return fila;
  });
};

// Resumen para el encabezado de la ficha: cuántos ciclos sin entregar y por qué.
export const resumenCiclos = (ciclos = []) => {
  const sinEntregar = ciclos.filter((item) => item.estado === "SOBRANTE" || item.estado === "REENTREGADA");
  const conDeuda = ciclos.filter((item) => item.deuda);
  const primera = conDeuda[0]?.deuda || null;
  const ultima = conDeuda[conDeuda.length - 1]?.deuda || null;
  return {
    ciclos: ciclos.length,
    sin_entregar: sinEntregar.length,
    como_solar: ciclos.filter((item) => item.documentos.some((documento) => documento.detecta)).length,
    tecnicos: [...new Set(sinEntregar.map((item) => item.tecnico).filter(Boolean))],
    deuda_inicial: primera,
    deuda_final: ultima,
    crecimiento: primera && ultima && conDeuda.length > 1 ? redondear(ultima.total - primera.total) : null
  };
};

// Franja de la lista (2026-12-10): los últimos CICLOS_FRANJA ciclos de un solar, uno por
// mes aunque el barrio no haya tenido lote, con lo que pasó con su factura.
export const CICLOS_FRANJA = 6;
const TONO_FRANJA = { SOBRANTE: "sin_entregar", REENTREGADA: "sin_entregar", ENTREGADA: "entregada", LOTE_ABIERTO: "en_reparto" };
export const franjaSolar = ({ solar, lotes = [], cortes = [], hoy }) => {
  const dia = toIsoDate(hoy) || toIsoDate(new Date());
  const semillas = Array.from({ length: CICLOS_FRANJA }, (_, atras) => {
    const fecha = new Date(`${dia.slice(0, 7)}-15T12:00:00Z`);
    fecha.setUTCMonth(fecha.getUTCMonth() - atras);
    return toIsoDate(fecha) < dia ? toIsoDate(fecha) : dia;
  });
  return armarCiclosSolar({ solar, lotes, cortes, hoy: dia, maximo: CICLOS_FRANJA, semillas }).map((ciclo) => ({
    mes: MESES[Number(ciclo.fin.slice(5, 7)) - 1],
    etiqueta: ciclo.etiqueta,
    estado: TONO_FRANJA[ciclo.estado] || "sin_lote",
    en_curso: ciclo.en_curso,
    tecnico: ciclo.tecnico,
    fecha: ciclo.fecha,
    como_solar: ciclo.documentos.some((documento) => documento.detecta)
  }));
};
