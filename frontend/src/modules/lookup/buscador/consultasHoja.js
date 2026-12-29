// La hoja de Buscar clave: las consultas elegidas, una debajo de otra, Aguas y Alcaldía lado a lado.
import { celda, plural } from "../../impresion/documento.js";
import { comparacion, datosMunicipales, facturaDe, fechasTexto, nombreDe, serviciosDe } from "./buscadorDatos.js";

const municipal = (m) => datosMunicipales(m).filter(([, valor]) => valor !== "Sin dato").map(([dato, valor]) => `${dato}: ${valor}`).join("; ");

const seccionesDe = (fila, i, varias) => {
  const factura = facturaDe(fila.aguas);
  const lineas = [
    fila.aguas ? `Servicios: ${serviciosDe(fila.aguas)}.${factura ? ` ${factura.titulo}.` : ""}` : "",
    ...fila.alcaldia.map((m, k) => `Alcaldía${k ? ` (otro registro: ${m.nombre || "sin nombre"})` : ""}: ${municipal(m)}.`),
    fila.soloLote ? "El saldo de la Alcaldía es de todo el lote." : ""
  ].filter(Boolean);
  return [
    {
      titulo: `${varias ? `${i + 1}. ` : ""}${nombreDe(fila)}`,
      detalle: [fila.clave ? `Clave ${fila.clave}` : "Sin clave", fila.aguas ? `Abonado ${fila.aguas.abonado}` : ""].filter(Boolean).join("  ·  "),
      junto: 62, // milímetros de una consulta completa: no se parte entre dos hojas
      columnas: [{ titulo: "Dato", alinear: "suave", ancho: 30 }, { titulo: "Aguas de Choluteca", ancho: 83 }, { titulo: "Alcaldía", ancho: 83 }],
      filas: comparacion(fila).map((f) => [f.dato, celda(f.aguas, { negrita: f.total, tono: f.distinto ? "ocre" : "" }), celda(f.alcaldia, { negrita: f.total, tono: f.distinto ? "ocre" : "" })])
    },
    { texto: lineas, pegado: true }
  ];
};

export const hojaConsultas = (filas, fechas) => ({
  titulo: filas.length > 1 ? "Consulta de claves" : "Consulta de clave",
  detalle: filas.length > 1 ? plural(filas.length, "consulta", "consultas") : "",
  archivo: filas.length > 1 ? "consulta-de-claves" : `consulta-${filas[0]?.clave || filas[0]?.aguas?.abonado || "clave"}`,
  reportType: "consulta-padron-claves",
  secciones: filas.flatMap((fila, i) => seccionesDe(fila, i, filas.length > 1)),
  pie: fechasTexto(fechas)
});
