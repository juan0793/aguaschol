// Reglas sueltas del Tablero. Funciones puras, con pruebas.
const num = (valor) => Math.max(0, Number(valor) || 0);

// Días de calendario en Honduras (UTC-6, sin horario de verano), como en Reclamos.
const diaHonduras = (fecha) => Math.floor((new Date(fecha).getTime() - 6 * 3600000) / 86400000);
export const diasDesdeFecha = (iso, ahora = new Date()) => {
  const dias = iso ? diaHonduras(ahora) - diaHonduras(iso) : NaN;
  return Number.isFinite(dias) ? Math.max(0, dias) : null;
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
