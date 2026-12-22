// Las cinco áreas de trabajo del Tablero como depósitos: la cifra es lo que falta y el
// nivel del agua (0–1) es la parte ya terminada. Funciones puras, con pruebas.
const num = (valor) => Math.max(0, Number(valor) || 0);
const miles = (valor) => num(valor).toLocaleString("es-HN");
const plural = (n, uno, varios) => `${miles(n)} ${num(n) === 1 ? uno : varios}`;
const parte = (hecho, total) => (num(total) ? Math.min(1, num(hecho) / num(total)) : null);
// Se trunca: 99.6 % todavía no es 100 %.
const porciento = (nivel) => `${Math.floor(nivel * 100)} %`;

// Días de calendario en Honduras (UTC-6, sin horario de verano), como en Reclamos.
const diaHonduras = (fecha) => Math.floor((new Date(fecha).getTime() - 6 * 3600000) / 86400000);
export const diasDesdeFecha = (iso, ahora = new Date()) => {
  const dias = iso ? diaHonduras(ahora) - diaHonduras(iso) : NaN;
  return Number.isFinite(dias) ? Math.max(0, dias) : null;
};
const hace = (dias) => (dias === 0 ? "de hoy" : dias === 1 ? "de ayer" : `de hace ${miles(dias)} días`);

const area = (key, nombre, icono, destino, datos) => ({ key, nombre, icono, destino, listo: Boolean(datos), cifra: null, que: "", nota: "", alerta: "", nivel: null, avance: "", ...datos });

const deEntregas = (avance) => {
  if (!avance) return null;
  const falta = Math.max(0, avance.total - avance.entregados);
  const nivel = parte(avance.entregados, avance.total);
  return {
    cifra: falta,
    que: falta === 1 ? "barrio por entregar" : "barrios por entregar",
    nota: avance.hoy.abiertos ? `${plural(avance.hoy.abiertos, "lote", "lotes")} en la calle ahora` : `${plural(avance.facturas, "factura entregada", "facturas entregadas")}`,
    nivel,
    avance: nivel == null ? "Sin barrios repartidos" : falta ? `${porciento(nivel)} entregado` : "Ciclo completo"
  };
};

const deReclamos = (reclamos, ahora) => {
  const r = reclamos?.resumen;
  if (!r) return null;
  const espera = num(r.sin_respuesta);
  const atendidos = num(r.respondido) + num(r.cerrado_ciclo);
  const nivel = parte(atendidos, espera + atendidos);
  const dias = espera ? diasDesdeFecha(r.mas_antiguo_sin_respuesta, ahora) : null;
  return {
    cifra: espera,
    que: espera === 1 ? "espera respuesta" : "esperan respuesta",
    nota: dias != null && dias < 3 ? `El más antiguo, ${hace(dias)}` : num(r.respondido) ? `${plural(r.respondido, "respondido", "respondidos")} por cerrar` : "",
    alerta: dias != null && dias >= 3 ? `Uno lleva ${miles(dias)} días esperando` : "",
    nivel,
    avance: nivel == null ? "Sin reclamos en el ciclo" : espera ? `${porciento(nivel)} respondido` : "Todo respondido"
  };
};

const ABIERTAS = ["draft", "pending", "visit", "confirmed", "regularization"];
const deClandestinos = (fuentes) => {
  if (!fuentes?.fichas) return null;
  const { counts = {}, vencidasPorEtapa = {} } = fuentes.fichas;
  const abiertas = ABIERTAS.reduce((suma, etapa) => suma + num(counts[etapa]), 0);
  const cerradas = num(counts.regularized);
  const vencidas = Object.values(vencidasPorEtapa).reduce((suma, n) => suma + num(n), 0);
  const banco = num(fuentes.banco?.counts?.clandestino) + num(fuentes.banco?.counts?.sin_determinar);
  const nivel = parte(cerradas, abiertas + cerradas);
  return {
    cifra: abiertas,
    que: abiertas === 1 ? "ficha abierta" : "fichas abiertas",
    nota: banco ? `${plural(banco, "candidato", "candidatos")} en el banco` : "",
    alerta: vencidas ? plural(vencidas, "con plazo vencido", "con plazo vencido") : "",
    nivel,
    avance: nivel == null ? "Sin fichas" : abiertas ? `${porciento(nivel)} regularizado` : "Todo regularizado"
  };
};

const deInspecciones = (fuentes, diasLimite) => {
  const datos = fuentes?.inspecciones;
  if (!datos) return null;
  const abiertas = num(datos.asignadas) + num(datos.en_proceso) + num(datos.seguimiento);
  const cerradas = num(datos.finalizadas_mes);
  const atrasadas = (datos.bandeja || []).filter((item) => num(item.antiguedad_dias) > diasLimite).length;
  const nivel = parte(cerradas, abiertas + cerradas);
  return {
    cifra: abiertas,
    que: abiertas === 1 ? "inspección abierta" : "inspecciones abiertas",
    nota: num(datos.asignadas) ? `${plural(datos.asignadas, "sin empezar", "sin empezar")}` : "",
    alerta: atrasadas ? `${miles(atrasadas)} con más de ${diasLimite} días` : "",
    nivel,
    avance: nivel == null ? "Sin inspecciones este mes" : `${plural(cerradas, "cerrada", "cerradas")} este mes`
  };
};

const deCobranza = ({ deudores, cuentas, criticos }) => {
  if (!num(cuentas)) return null;
  const nivel = parte(num(cuentas) - num(deudores), cuentas);
  return {
    cifra: num(deudores),
    que: num(deudores) === 1 ? "cuenta con mora" : "cuentas con mora",
    nota: num(criticos) ? `${plural(criticos, "con mora alta", "con mora alta")}` : "",
    nivel,
    avance: `${porciento(nivel)} al día`
  };
};

/**
 * avance: resumenEntregas(...) · reclamos: /entregas/reclamos · fuentes: useMapaOperaciones
 * cartera: { deudores, criticos, cuentas }. Lo que falte sale con listo: false.
 */
export const armarAreas = ({ avance = null, reclamos = null, fuentes = null, cartera = {}, diasInspeccion = 7, ahora = new Date() } = {}) => [
  area("entregas", "Entregas", "archive", { view: "entregas" }, deEntregas(avance)),
  area("reclamos", "Reclamos", "reclamos", { view: "reclamos" }, deReclamos(reclamos, ahora)),
  area("clandestinos", "Clandestinos", "records", { view: "records", fichas: "" }, deClandestinos(fuentes)),
  area("inspecciones", "Inspecciones", "activity", { view: "inspecciones", hash: "inspecciones/resumen" }, deInspecciones(fuentes, diasInspeccion)),
  area("cobranza", "Cobranza", "barChart", { menu: "cobranza" }, deCobranza(cartera))
];

export const saludo = (nombre = "", ahora = new Date()) => {
  const hora = (ahora.getUTCHours() + 18) % 24;
  const texto = hora < 12 ? "Buenos días" : hora < 18 ? "Buenas tardes" : "Buenas noches";
  const primero = String(nombre).trim().split(/\s+/)[0] || "";
  return primero ? `${texto}, ${primero[0].toLocaleUpperCase("es")}${primero.slice(1)}` : texto;
};

// Lo pendiente de todo el Tablero en una lista: primero lo que traba la operación y
// después los avisos, sin repetir las fichas vencidas que ya dijo la operación
// ni los avisos informativos, que no piden nada.
export const juntarPendientes = ({ cuellos = [], avisos = [] } = {}) => {
  const conFichas = cuellos.some((cuello) => cuello.key === "fichas");
  const propios = cuellos.map((cuello) => ({ key: `op-${cuello.key}`, severidad: cuello.grado >= 3 ? 1 : 2, texto: cuello.texto, detalle: "", accion: cuello.accion, destino: cuello.destino }));
  const otros = avisos.filter((aviso) => aviso.severidad <= 2 && !(conFichas && aviso.filter === "alerts")).map((aviso) => ({ key: `av-${aviso.key || aviso.title}`, severidad: aviso.severidad, texto: aviso.title, detalle: aviso.detail || "", cifra: Number.isFinite(aviso.count) ? aviso.count : null, accion: aviso.actionLabel || "Atender", aviso }));
  return [...propios, ...otros].sort((a, b) => a.severidad - b.severidad);
};

// Un corte sin saldos (importado antes de que el padrón los trajera) no es mora en cero:
// va como "sin dato", y los que quedan al principio no ocupan lugar en la gráfica.
export const serieConSaldo = (serie = []) => {
  const limpia = serie.map((punto) => (punto.corte?.datos && !num(punto.corte.datos.global?.total) ? { ...punto, valor: null } : punto));
  const primero = limpia.findIndex((punto) => punto.valor != null);
  return primero > 0 ? limpia.slice(primero) : limpia;
};
