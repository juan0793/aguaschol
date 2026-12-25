// Barrios de entrega por técnico y barrios por prioridad: las dos listas que se llevan a campo.
import { casilla, celda, num, plural } from "../../impresion/documento";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import { gruposPorTecnico } from "../utils/avanceMes.js";
import { NIVELES, agruparPorTecnico, resumenPrioridad, textoCarga, textoFiltros, textoMotivos } from "../utils/prioridadBarrios.js";

const ESTADOS = { entregado: ["Entregado", "verde"], en_curso: ["Lote abierto", "azul"], pendiente: ["Pendiente", ""] };
const sumar = (barrios, campo) => barrios.reduce((total, barrio) => total + (Number(barrio[campo]) || 0), 0);
const MARCA = { titulo: "Listo", alinear: "centro", ancho: 11 };

export function hojaBarriosEntrega({ mes, tecnicoId = null }) {
  const barrios = tecnicoId == null ? mes.barrios : mes.barrios.filter((barrio) => barrio.responsable_id === tecnicoId);
  const grupos = gruposPorTecnico(barrios);
  const contar = (estado) => barrios.filter((barrio) => barrio.estado === estado).length;
  const uno = tecnicoId != null && grupos.length === 1;
  return {
    titulo: "Barrios de entrega de facturas",
    detalle: `${uno ? `${grupos[0].nombre} · ` : ""}${mes.ciclo_declarado ? "Ciclo" : "Mes"} desde el ${formatDate(mes.desde)}`,
    archivo: `barrios-entrega-${mes.desde || "inicio"}${uno ? `-${grupos[0].nombre}` : ""}`,
    reportType: "entregas-barrios",
    cifras: [
      [formatNumber(barrios.length), "Barrios"], [formatNumber(contar("entregado")), "Entregados"], [formatNumber(contar("en_curso")), "Lote abierto"], [formatNumber(contar("pendiente")), "Pendientes"],
      uno ? [formatNumber(sumar(barrios, "claves")), "Claves"] : [formatNumber(grupos.length), "Técnicos"]
    ],
    secciones: [
      !uno && {
        titulo: "Resumen por técnico",
        columnas: [{ titulo: "Técnico", fuerte: true }, num("Barrios"), num("Entregados"), num("Faltan"), num("Claves")],
        filas: grupos.map((grupo) => [grupo.nombre, ...[grupo.barrios.length, grupo.entregados, grupo.barrios.length - grupo.entregados, sumar(grupo.barrios, "claves")].map(formatNumber)]),
        pie: ["Total", ...[barrios.length, contar("entregado"), barrios.length - contar("entregado"), sumar(barrios, "claves")].map(formatNumber)]
      },
      {
        titulo: "Barrios en orden de ruta",
        columnas: [{ titulo: "Ruta", alinear: "suave", ancho: 10 }, { titulo: "Código", alinear: "mono" }, { titulo: "Barrio", fuerte: true }, num("Claves"), { titulo: "Estado" }, num("Entregadas"), MARCA],
        filas: grupos.flatMap((grupo) => [
          ...(uno ? [] : [{ grupo: grupo.nombre, detalle: plural(grupo.barrios.length, "barrio", "barrios") }]),
          ...grupo.barrios.map((barrio, i) => {
            const [texto, tono] = ESTADOS[barrio.estado] || [barrio.estado, ""];
            return [barrio.orden_ruta || i + 1, barrio.codigo, barrio.nombre, formatNumber(barrio.claves), celda(texto, { tono }), barrio.estado === "entregado" ? formatNumber(barrio.entregadas) : celda("—", { cero: true }), casilla()];
          })
        ]),
        pie: ["", "Total", plural(barrios.length, "barrio", "barrios"), formatNumber(sumar(barrios, "claves")), "", formatNumber(sumar(barrios, "entregadas")), ""]
      }
    ]
  };
}

const TONO_NIVEL = { alta: "rojo", media: "ocre", baja: "" };

export function hojaPrioridad({ barrios, opciones, datos }) {
  const { conMora, agrupar, tecnicoNombre } = opciones;
  const resumen = resumenPrioridad(barrios);
  const grupos = agrupar ? agruparPorTecnico(barrios) : [{ barrios }];
  const conTecnico = !tecnicoNombre && !agrupar;
  return {
    titulo: "Barrios por prioridad",
    detalle: `${tecnicoNombre ? `${tecnicoNombre} · ` : ""}${datos.ciclo_declarado ? "Ciclo" : "Mes"} del ${formatDate(datos.desde)} al ${formatDate(datos.hoy)}`,
    filtro: [["Filtro", textoFiltros(opciones)]],
    archivo: `barrios-prioridad-${datos.hoy || "hoy"}${tecnicoNombre ? `-${tecnicoNombre}` : ""}`,
    reportType: "entregas-prioridad",
    cifras: [
      [formatNumber(resumen.barrios), "Barrios que faltan"], [formatNumber(resumen.alta), "Prioridad alta"], [formatNumber(resumen.media), "Media"], [formatNumber(resumen.baja), "Baja"],
      [`≈ ${formatNumber(resumen.documentos)}`, "Documentos"], ...(conMora ? [[formatLempiras(resumen.mora), "Mora"]] : [])
    ],
    secciones: [{
      columnas: [
        { titulo: "#", alinear: "suave", ancho: 7 }, { titulo: "Barrio", fuerte: true }, conTecnico && { titulo: "Técnico" }, { titulo: "Motivo" }, num("Docs."), conMora && num("Mora"), { titulo: "Prioridad" }, MARCA
      ].filter(Boolean),
      filas: grupos.flatMap((grupo) => [
        ...(agrupar ? [{ grupo: grupo.nombre, detalle: `${plural(grupo.barrios.length, "barrio", "barrios")} · ≈ ${formatNumber(grupo.documentos)} documentos` }] : []),
        ...grupo.barrios.map((barrio) => [
          barrio.posicion, celda(barrio.nombre, { detalle: barrio.codigo }), conTecnico && (barrio.responsable_nombre || "—"), textoMotivos(barrio), textoCarga(barrio, formatNumber),
          conMora && formatLempiras(barrio.mora?.mora), celda(NIVELES[barrio.nivel], { tono: TONO_NIVEL[barrio.nivel], negrita: barrio.nivel === "alta" }), casilla()
        ].filter((valor) => valor !== false))
      ])
    }],
    nota: "Alta: lote abierto, anotado para la próxima jornada, sin entregas registradas o 31 días o más desde la última. Media: de 27 a 30 días. Baja: el resto. Documentos: promedio de los últimos ciclos (≈) o claves del padrón si no hay historial (~)."
  };
}
