import { analizar, dia, fechaVigente } from "./cartera.js";
import { L } from "./cobranzaHojas.js";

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
  const cambios = cuenta?.abono > 0 ? [
    ["Saldo anterior · "+dia(cuenta.origen), L(cuenta.antes)],
    ["Abono estimado", L(cuenta.abono)]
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
