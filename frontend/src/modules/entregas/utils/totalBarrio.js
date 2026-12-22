// Total de facturas de un barrio: de dónde salen las cifras que se ofrecen al corregirlo.
// Sin React, con pruebas.

export const MAX_FACTURAS_BARRIO = 20000;

const entero = (valor) => Number(valor) || 0;

// "1,250" → 1250; vacío, cero o fuera de rango → null.
export const totalValido = (texto) => {
  const limpio = String(texto ?? "").replace(/[,\s]/g, "");
  const numero = /^\d+$/.test(limpio) ? Number(limpio) : 0;
  return numero >= 1 && numero <= MAX_FACTURAS_BARRIO ? numero : null;
};

// Barrio del cuadre → lo que usa el diálogo.
export const totalDesdeCuadre = (barrio) => ({
  codigo: barrio.codigo, nombre: barrio.nombre, corregido: barrio.corregido || null,
  actual: barrio.facturas, padron: barrio.automatico ?? barrio.facturas, anteriores: null, registradas: barrio.registradas
});

// Barrio del avance del mes → lo mismo; un servidor anterior no manda `total`.
export const totalDesdeAvance = (barrio) => (barrio?.total ? {
  codigo: barrio.codigo, nombre: barrio.nombre, corregido: barrio.total.corregido,
  actual: barrio.total.corregido?.facturas ?? barrio.total.anteriores ?? barrio.claves,
  padron: barrio.claves, anteriores: barrio.total.anteriores, registradas: barrio.total.registradas
} : null);

export const opcionesTotal = (barrio) => [
  { clave: "registradas", valor: entero(barrio.registradas), etiqueta: "registradas en lotes" },
  { clave: "anteriores", valor: entero(barrio.anteriores), etiqueta: "ciclos anteriores" },
  { clave: "padron", valor: entero(barrio.padron), etiqueta: "cuentas del padrón" }
].filter((opcion) => opcion.valor > 0);

export const fechaCorreccion = (iso) => new Date(iso).toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Tegucigalpa" }).replace(".", "");
