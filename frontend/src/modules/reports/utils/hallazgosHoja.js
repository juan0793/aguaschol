// Listados de los hallazgos del levantamiento: alcantarillado sin facturar, predios con mora y
// puntos sin clave.
import { MAP_POINT_TYPES } from "../../../constants/formsAndUi.js";
import { casilla, celda, num, plural } from "../../impresion/documento.js";

const lempiras = (value) => `L ${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const TIPO = Object.fromEntries(MAP_POINT_TYPES.map(({ value, label }) => [value, label]));
const N = { titulo: "#", alinear: "suave", ancho: 9 };

const sinClave = (items, periodo) => {
  const conCoordenadas = (item) => item.latitude != null && item.longitude != null;
  const barrios = new Set(items.map((item) => item.barrio).filter((barrio) => barrio && !/^Sin barrio/.test(barrio)));
  return {
    titulo: "Puntos GPS sin clave catastral",
    detalle: periodo,
    archivo: "puntos-gps-sin-clave",
    reportType: "puntos-gps-sin-clave",
    orientacion: "landscape",
    cifras: [[items.length, "Por revisar"], [items.filter(conCoordenadas).length, "Con coordenadas"], [barrios.size, "Barrios"]],
    secciones: [{
      columnas: [N, { titulo: "Punto", alinear: "mono", fuerte: true }, { titulo: "Tipo" }, { titulo: "Barrio" }, { titulo: "Fecha", ancho: 24 }, { titulo: "Referencia" }, { titulo: "Descripción" }, { titulo: "Coordenadas", alinear: "mono" }],
      filas: items.map((item, i) => [
        i + 1, `#${item.id}`, TIPO[item.point_type] || item.point_type || "—", item.barrio || "Sin barrio identificado", item.diary_date || "Sin fecha", item.reference || "—", item.description || "—",
        conCoordenadas(item) ? `${Number(item.latitude).toFixed(6)}, ${Number(item.longitude).toFixed(6)}` : "Sin coordenadas"
      ]),
      vacio: "No hay puntos en este periodo."
    }]
  };
};

// tipo: "facturacion" | "cobro" | "sin_clave". items: predios de una categoría, con sus cuentas.
export const hojaHallazgos = (items = [], { tipo = "facturacion", periodo = "", total = null } = {}) => {
  if (tipo === "sin_clave") return sinClave(items, periodo);
  const cobro = tipo === "cobro";
  // En cobro solo van las cuentas que deben; en facturación, todas las del predio.
  const cuentas = items.flatMap((item) => (cobro ? item.cuentas.filter((cuenta) => Number(cuenta.deuda) > 0) : item.cuentas).map((cuenta, i) => ({ item, cuenta, primera: i === 0 })));
  return {
    titulo: cobro ? "Predios levantados con mora" : "Alcantarillado sin facturar",
    detalle: periodo,
    archivo: cobro ? "predios-con-mora" : "alcantarillado-sin-facturar",
    reportType: `campo-hallazgos-${tipo}`,
    orientacion: "landscape",
    cifras: [[items.length, "Predios"], [cuentas.length, "Cuentas"], ...(cobro ? [[lempiras(total), "Mora"]] : [])],
    secciones: [{
      columnas: [
        N, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Abonado", alinear: "mono" }, { titulo: "Nombre" }, { titulo: "Barrio" },
        ...(cobro ? [num("Mora")] : [{ titulo: "Servicio actual" }, { titulo: "Puntos GPS", alinear: "suave" }]),
        { titulo: cobro ? "Gestionado" : "Revisado", alinear: "centro", ancho: 22 }, { titulo: "Observación", ancho: 48 }
      ],
      filas: cuentas.map(({ item, cuenta, primera }, i) => [
        i + 1, cuenta.clave || item.clave, cuenta.abonado, cuenta.nombre, item.barrio,
        ...(cobro ? [lempiras(cuenta.deuda)] : [cuenta.agua ? "Agua potable" : celda("Sin agua", { cero: true }), primera ? item.puntos.map((id) => `#${id}`).join(" ") : ""]),
        casilla(), ""
      ]),
      pie: cobro ? ["", "Total", "", plural(cuentas.length, "cuenta", "cuentas"), "", lempiras(cuentas.reduce((suma, { cuenta }) => suma + Number(cuenta.deuda || 0), 0)), "", ""] : null
    }],
    nota: cobro ? "" : "En campo se levantó caja de registro o descarga, y estas cuentas no pagan alcantarillado."
  };
};
