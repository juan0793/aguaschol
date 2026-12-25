// Ficha de un abonado (o de varios, una por hoja) con su saldo de hoy y el de cada corte del padrón.
import { celda, num, plural } from "../impresion/documento.js";
import { servicios } from "./cortes.js";

const formato = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = (n) => (n == null ? "Sin dato" : `${n < 0 ? "− " : ""}L ${formato.format(Math.abs(n) / 100)}`);
const fecha = (corte) => corte.etiqueta || (corte.fecha
  ? new Date(corte.fecha).toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Tegucigalpa" })
  : corte.codigo);

const ficha = ({ fila, cortes, actual, anterior, incompleto }) => {
  const cambio = anterior && fila.antes != null ? fila.total - fila.antes : null;
  return {
    titulo: "Ficha de abonado",
    detalle: `Abonado ${fila.nombre} · Saldo al ${fecha(actual)}`,
    archivo: `ficha-abonado-${fila.nombre}`,
    reportType: "ficha-abonado",
    cifras: [[dinero(fila.total), "Saldo"], [dinero(fila.capital), "Capital"], [dinero(fila.intereses), "Intereses"]],
    secciones: [
      { columnas: 2, datos: [
        ["Titular", fila.titular === null ? "Varios nombres registrados" : fila.titular || "Nombre sin registrar"], ["Estado", fila.reincidente ? "Reincidente" : fila.total > 0 ? "En mora" : "Al día"],
        ["Clave catastral", fila.clave === null ? "Varias claves" : fila.clave || "Sin registrar"], ["Barrio o colonia", fila.barrio || "Varios barrios"],
        ["Servicios activos", fila.servicios?.map((id) => servicios[id]).filter(Boolean).join(" · ") || "Sin servicios activos registrados"],
        ["Cambio contra el corte anterior", cambio == null ? "Sin saldo comparable" : `${cambio > 0 ? "+ " : ""}${dinero(cambio)} desde el ${fecha(anterior)}`]
      ] },
      {
        titulo: "Historial de saldos",
        detalle: `${plural(cortes.length, "corte", "cortes")}${incompleto ? " · historial incompleto" : ""}`,
        columnas: [{ titulo: "Corte" }, { titulo: "Lote", alinear: "suave" }, num("Saldo")],
        filas: cortes.map((corte, i) => {
          const elegido = corte.codigo === actual.codigo, estilo = elegido ? { negrita: true, tono: "azul" } : {};
          return [celda(fecha(corte), estilo), corte.codigo, celda(corte.datos === null ? "No disponible" : dinero(fila.serie[i]), estilo)];
        })
      }
    ],
    nota: "«Sin dato» quiere decir que el abonado no estaba en ese corte. En azul, el corte elegido."
  };
};

export const hojaFichaAbonado = (datos) => {
  const fichas = [].concat(datos);
  if (!fichas.length) throw new Error("Elige al menos un abonado.");
  const hojas = fichas.map(ficha);
  if (hojas.length > 1) hojas[0].archivo = `fichas-abonados-${hojas.length}`;
  return hojas;
};
