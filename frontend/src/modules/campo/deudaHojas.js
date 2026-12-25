// Hojas de la verificación de deuda de una jornada: el cruce completo y la mora por referencia.
import { getFieldDebtActiveServices, getFieldDebtResultLabel } from "../../utils/fieldDebt.js";
import { formatCurrency } from "../../utils/currency.js";
import { formatMapDiaryLabel } from "../../utils/datesAndBusiness.js";
import { celda, num } from "../impresion/documento.js";

const dinero = (valor) => formatCurrency(Number(valor || 0));
const suma = (filas, campo) => filas.reduce((total, fila) => total + Number(fila?.[campo] || 0), 0);
const base = (fecha) => ({ detalle: `Jornada ${formatMapDiaryLabel(fecha)}`, orientacion: "landscape", reportType: "field-report-body" });

export function hojaDeuda({ reporte, resumen, fecha }) {
  const resultados = reporte?.results || [];
  const cuentas = resultados.flatMap((resultado) => resultado.matches || []);
  return {
    ...base(reporte?.dateKey || fecha),
    titulo: "Verificación de deuda GPS",
    archivo: `verificacion-deuda-gps-${reporte?.dateKey || fecha || ""}`,
    cifras: [
      [dinero(resumen.totalDebt), "Deuda total"],
      [resumen.totalPoints, "Puntos con referencia"],
      [resumen.totalKeys, "Claves o abonados"],
      [resumen.foundKeys, "Encontrados"],
      [resumen.missingKeys, "Sin coincidencia"],
      [resumen.accounts, "Cuentas"]
    ],
    secciones: [{
      columnas: [{ titulo: "Referencia", alinear: "mono", fuerte: true }, num("Puntos"), { titulo: "Abonado", alinear: "mono" }, { titulo: "Nombre" }, { titulo: "Barrio" }, { titulo: "Servicios activos", alinear: "suave" }, num("Capital"), num("Intereses"), { ...num("Total"), fuerte: true }],
      filas: resultados.flatMap((resultado) => (resultado.matches?.length ? resultado.matches : [null]).map((cuenta, indice) => [
        indice ? "" : getFieldDebtResultLabel(resultado),
        indice ? "" : reporte.keyCounts?.[resultado.key] || 0,
        cuenta?.abonado || "—",
        cuenta ? cuenta.inquilino || cuenta.nombre || "—" : celda(resultado.error || "No aparece en el padrón", { tono: "rojo" }),
        cuenta?.barrio_colonia || "—",
        cuenta ? getFieldDebtActiveServices(cuenta).join(", ") || "Ninguno" : "—",
        ...(cuenta ? [dinero(cuenta.valor), dinero(cuenta.intereses), dinero(cuenta.total)] : ["—", "—", "—"])
      ])),
      pie: cuentas.length ? ["Total", "", "", "", "", "", dinero(suma(cuentas, "valor")), dinero(suma(cuentas, "intereses")), dinero(suma(cuentas, "total"))] : null,
      vacio: "En esta jornada no hay claves ni abonados escritos en las referencias."
    }]
  };
}

export function hojaMora({ reporte, resumen, grafico, fecha }) {
  const mayor = grafico.maxDebt || Math.max(1, ...grafico.debtRows.map((fila) => Number(fila.total || 0)));
  return {
    ...base(reporte?.dateKey || fecha),
    titulo: "Mora por referencia",
    cifras: [
      [dinero(grafico.totalDebt), "Mora total"],
      [resumen.totalKeys, "Claves o abonados"],
      [grafico.criticalRows.length, "Con mora crítica"],
      [grafico.missingRows.length, "Sin coincidencia"]
    ],
    secciones: [{
      columnas: [{ titulo: "Referencia", alinear: "mono", fuerte: true }, { titulo: "Abonado", alinear: "mono" }, { titulo: "Nombre" }, { titulo: "Barrio" }, num("Capital"), num("Intereses"), { ...num("Total"), fuerte: true }],
      filas: grafico.debtRows.map((fila) => [fila.key, fila.abonado, fila.nombre, fila.barrio, dinero(fila.valor), dinero(fila.intereses), celda(dinero(fila.total), { barra: Number(fila.total || 0) / mayor })]),
      vacio: "No hay mora en esta jornada."
    }]
  };
}
