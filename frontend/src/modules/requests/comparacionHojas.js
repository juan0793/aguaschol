// Estadísticas de Alcaldía contra Aguas y la lista de fichas vencidas comparadas con Aguas.
import { celda, num, plural } from "../impresion/documento";

const MODOS = {
  brecha: "Brecha por barrio", cobertura_alta: "Barrios con más cobertura", cobertura_baja: "Barrios con menos cobertura",
  servicio_dominante: "Servicio más común por barrio", servicios: "Por servicio"
};
const entero = (valor) => Number(valor || 0).toLocaleString("en-US");

export const hojaEstadisticas = ({ resumen, datos, modo, orden, servicio, aguas, alcaldia }) => {
  const enPorcentaje = modo.includes("cobertura") || (modo === "servicios" && servicio);
  const filas = datos.dynamicRows, mayor = enPorcentaje ? 100 : Math.max(1, ...filas.map((fila) => Number(fila.value || 0)));
  const barrio = datos.selectedBarrio;
  return {
    titulo: "Alcaldía contra Aguas",
    detalle: MODOS[modo] || (modo === "comparativa" ? `Comparación por ${String(datos.metricLabels?.[orden] || "barrio").toLowerCase()}` : "Por barrio"),
    archivo: "alcaldia-contra-aguas",
    reportType: "consulta-padron-estadistica",
    cifras: [
      [entero(resumen.aguas_records ?? aguas), "Cuentas de Aguas"], [entero(resumen.alcaldia_records ?? alcaldia), "Claves de Alcaldía"],
      [entero(Number(resumen.exact_matches || 0) + Number(resumen.base_matches || 0)), "Coinciden"], [entero(resumen.candidate_clandestine), "No aparecen en Aguas"]
    ],
    secciones: [
      {
        columnas: [{ titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Barrio", fuerte: true }, { titulo: "Detalle" }, num(enPorcentaje ? "Porcentaje" : "Total")],
        filas: filas.map((fila, i) => [i + 1, fila.barrio_colonia || "—", fila.detail || "", celda(enPorcentaje ? `${Number(fila.value || 0)} %` : entero(fila.value), { barra: Number(fila.value || 0) / mayor })])
      },
      barrio && { titulo: barrio.barrio_colonia, columnas: 3, datos: [
        ["Claves de Alcaldía", entero(barrio.alcaldia_total)], ["En Aguas", entero(barrio.aguas_registradas)], ["Cobertura", `${barrio.cobertura_aguas_pct ?? 0} %`],
        ["Sin registrar", entero(barrio.brecha_registros)], ["Servicio más común", barrio.servicio_dominante || "Ninguno"]
      ] },
      barrio && { columnas: [{ titulo: "Servicio", fuerte: true }, num("Usuarios")], filas: Object.entries(datos.serviceLabels).map(([campo, nombre]) => [nombre, entero(barrio.servicios?.[campo])]) }
    ]
  };
};

export const hojaVencidas = ({ titulo, tema, nota, filas }) => ({
  titulo: titulo || "Fichas vencidas contra Aguas",
  detalle: [tema, nota].filter(Boolean).join(" · "),
  archivo: "fichas-vencidas",
  reportType: "clandestinos-vencidas",
  cifras: [[filas.length, "Fichas vencidas"], [filas.filter((fila) => fila.enAguas).length, "Ya aparecen en Aguas"]],
  secciones: [{
    columnas: [{ titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Nombre" }, { titulo: "Barrio" }, { titulo: "Fecha de la ficha" }, { titulo: "Aguas" }],
    filas: filas.map((fila, i) => [i + 1, fila.clave, fila.nombre, fila.barrio, fila.fecha, celda(fila.aguas, { tono: fila.enAguas ? "verde" : "rojo" })]),
    pie: ["", "Total", plural(filas.length, "ficha", "fichas"), "", "", ""]
  }]
});
