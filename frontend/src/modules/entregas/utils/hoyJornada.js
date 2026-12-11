// Reglas puras de la pestaña Hoy: la bitácora del día sale de los lotes de hoy
// (cada lote se abre en `created_at` y se cierra en `closed_at`) y nada más.

const fechaLocal = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const aFecha = (valor) => {
  if (!valor) return null;
  const date = new Date(valor);
  return Number.isNaN(date.getTime()) ? null : date;
};

// "3:24 p. m.", o "ayer 5:10 p. m." / "10/12 7:05 a. m." si no fue el mismo día.
export const horaDeBitacora = (valor, hoyIso) => {
  const date = aFecha(valor);
  if (!date) return "";
  const hora = date.toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" });
  const dia = fechaLocal(date);
  if (!hoyIso || dia === hoyIso) return hora;
  const ayer = new Date(`${hoyIso}T12:00:00`);
  ayer.setDate(ayer.getDate() - 1);
  if (dia === fechaLocal(ayer)) return `ayer ${hora}`;
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)} ${hora}`;
};

// Un renglón por cada apertura y cada cierre, lo más reciente arriba. Un lote sin
// hora de apertura (datos viejos) no se pierde: va al final como "abierto".
export const bitacoraDelDia = (lotes = []) => {
  const eventos = [];
  for (const lote of lotes) {
    const abierto = aFecha(lote.created_at);
    eventos.push({ clave: `a-${lote.id}`, tipo: "abrio", en: abierto ? abierto.getTime() : null, lote });
    const cerrado = lote.estado !== "ABIERTO" ? aFecha(lote.closed_at) : null;
    if (lote.estado !== "ABIERTO") eventos.push({ clave: `c-${lote.id}`, tipo: "cerro", en: cerrado ? cerrado.getTime() : null, lote });
  }
  return eventos.sort((a, b) => {
    if (a.en == null && b.en == null) return Number(b.lote.id) - Number(a.lote.id) || (a.tipo === "cerro" ? -1 : 1);
    if (a.en == null) return 1;
    if (b.en == null) return -1;
    return b.en - a.en || (a.tipo === "cerro" ? -1 : 1);
  });
};

// Lo que sigue en la calle: lotes abiertos, el más viejo primero (es el que más espera).
export const lotesEnRuta = (lotes = []) => lotes
  .filter((lote) => lote.estado === "ABIERTO")
  .sort((a, b) => (aFecha(a.created_at)?.getTime() ?? 0) - (aFecha(b.created_at)?.getTime() ?? 0) || Number(a.id) - Number(b.id));

// "hace 3 h", "hace 25 min" o "" sin hora.
export const haceCuanto = (valor, ahora = Date.now()) => {
  const date = aFecha(valor);
  if (!date) return "";
  const minutos = Math.max(Math.round((ahora - date.getTime()) / 60000), 0);
  if (minutos < 1) return "recién";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return `hace ${horas} h`;
};

// Arco del medidor: tres tramos seguidos sobre una pista de 100.
export const tramosDelArco = (tramos = {}) => {
  const confirmadas = Math.max(Number(tramos.confirmadas) || 0, 0);
  const noEntregadas = Math.max(Number(tramos.no_entregadas) || 0, 0);
  const enRuta = Math.max(Number(tramos.en_ruta) || 0, 0);
  return [
    { clase: "is-confirmadas", desde: 0, largo: confirmadas },
    { clase: "is-no-entregadas", desde: confirmadas, largo: noEntregadas },
    { clase: "is-en-ruta", desde: confirmadas + noEntregadas, largo: enRuta }
  ].filter((tramo) => tramo.largo > 0);
};
