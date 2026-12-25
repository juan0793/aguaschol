import { analizar, dia, fechaVigente, porciento } from "./cartera.js";

const numero = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const L = (n) => (n == null ? "Sin dato" : `${n < 0 ? "-" : ""}L ${numero.format(Math.abs(n) / 100)}`);

export function datosFichaCobranza(datos, cuenta, grupo, nombreBarrio) {
  const resumen = cuenta ? null : analizar(grupo, null);
  const titulo = cuenta ? "Ficha de cobranza" : "Cobranza por barrio";
  const nombre = cuenta ? cuenta.nombre || "Sin titular" : nombreBarrio;
  const identificacion = cuenta ? [
    ["Abonado", cuenta.id || "Sin dato"], ["Clave catastral", cuenta.clave || "Sin dato"],
    ["Barrio", cuenta.barrio || "Sin dato"]
  ] : [["Cuentas", String(grupo.length)]];
  const saldos = [
    ["Capital", L(cuenta ? cuenta.capital : resumen.completo ? resumen.capital : null)],
    ["Intereses", L(cuenta ? cuenta.intereses : resumen.completo ? resumen.intereses : null)],
    ["Saldo actual", L(cuenta ? cuenta.saldo : resumen.total)]
  ];
  const cambios = cuenta?.abono != null && cuenta.antes != null ? [
    ["Saldo anterior · "+dia(cuenta.origen), L(cuenta.antes)],
    [cuenta.antes > 0 ? "Abono estimado · "+porciento(cuenta.abono, cuenta.antes) : "Abono estimado", L(cuenta.abono)]
  ] : [];
  return { titulo, nombre, fecha:fechaVigente(datos), identificacion, saldos, cambios };
}

export function fichaDeReporte(reporte, datos) {
  if (reporte.filas.length !== 1) return null;
  const cuenta = reporte.filas[0];
  return {
    ...datosFichaCobranza(datos, cuenta),
    reporte: reporte.id,
    nota: cuenta.nota
  };
}

export function fichaDeAbonos(filas, datos) {
  if (filas.length !== 1) return null;
  const cuenta = filas[0];
  return {
    ...datosFichaCobranza(datos, cuenta),
    impresion: cuenta.marcada ? "Impresa" : "Sin marcar"
  };
}
