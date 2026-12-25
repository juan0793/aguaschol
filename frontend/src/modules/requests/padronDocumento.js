// Documentos de las consultas del padrón: la hoja común (modules/impresion) con sus cifras.
import { formatCurrency } from "../../utils/formatting";
import { salida } from "../impresion/salida";

export { celda } from "../impresion/documento";
export const docCount = (value) => Number(value || 0).toLocaleString("es-HN");
export const docMoney = (value) => formatCurrency(Number(value) || 0);
export const docPct = (value) => `${Number(value || 0).toLocaleString("es-HN", { maximumFractionDigits: 1 })}%`;

export const salidaPadron = ({ subtitulo = "", padronActualizado = "", ...doc }, modo = "imprimir") =>
  salida({ detalle: subtitulo, datosDel: padronActualizado, reportType: "consulta-padron", ...doc }, modo);
