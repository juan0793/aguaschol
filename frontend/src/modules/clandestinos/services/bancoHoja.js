// Listado de campo del banco de clandestinos. Solo lleva candidatos por convertir en ficha: los
// que ya aparecen en Aguas nunca se imprimen.
import { casilla, celda, plural } from "../../impresion/documento.js";

const DICTAMEN = { clandestino: ["Clandestino", "rojo"], sin_determinar: ["Sin determinar", "ocre"] };
const SERVICIOS = [["agua", "Agua"], ["alcantarillado", "Alcantarillado"], ["desechos", "Desechos"]];

// Sin dictamen elegido, o con "registrado en Aguas", se imprimen los clandestinos.
export const dictamenParaImprimir = (dictamen = "") => (DICTAMEN[dictamen] ? dictamen : "clandestino");

// filtros: { estadoLabel, dictamen, barrio, query, asignadoNombre, avance }
export const hojaBanco = (items = [], filtros = {}) => {
  const candidatos = items.filter((item) => item.dictamen !== "registrado"), grupos = new Map();
  candidatos.forEach((item) => {
    const barrio = item.barrio_colonia || "Sin barrio";
    grupos.set(barrio, [...(grupos.get(barrio) || []), item]);
  });
  const contar = (dictamen) => candidatos.filter((item) => item.dictamen === dictamen).length;
  const avance = filtros.avance;
  let numero = 0;
  const fila = (item) => {
    numero += 1;
    const [dictamen, tono] = DICTAMEN[item.dictamen] || [item.dictamen, ""];
    const comentario = String(item.comentario_campo || "").trim();
    // Pendiente: casilla para marcar en la calle; si ya se trabajó, se dice cómo.
    const visita = item.estado === "enviado" ? "Ficha" : item.estado === "descartado" ? "Descartado" : casilla();
    return [
      numero,
      // La clave de Aguas es de otra unidad del mismo lote: aquí nunca hay registrados.
      celda(item.clave_catastral || "Sin clave", { cero: !item.clave_catastral, detalle: item.aguas_clave ? `En Aguas, el lote: ${item.aguas_clave}` : "" }),
      celda(dictamen, { tono }), item.alcaldia_propietario || celda("No aparece", { cero: true }),
      SERVICIOS.filter(([campo]) => item[campo]).map(([, nombre]) => nombre).join(", ") || celda("—", { cero: true }),
      comentario && comentario !== item.clave_catastral ? comentario : celda("—", { cero: true }),
      `#${item.origen_ref}`, visita, (item.estado === "descartado" && item.motivo_descarte) || ""
    ];
  };
  return {
    titulo: "Listado de campo · Banco de clandestinos",
    detalle: filtros.asignadoNombre || "Sin técnico asignado",
    filtro: [["Estado", filtros.estadoLabel], ["Dictamen", DICTAMEN[filtros.dictamen]?.[0]], ["Barrio", filtros.barrio], ["Búsqueda", filtros.query]],
    archivo: "banco-clandestinos",
    reportType: "banco-campo-listado",
    orientacion: "landscape",
    cifras: [
      [candidatos.length, candidatos.length === 1 ? "Candidato" : "Candidatos"],
      ...Object.entries(DICTAMEN).filter(([clave]) => contar(clave)).map(([clave, [nombre]]) => [contar(clave), clave === "clandestino" ? (contar(clave) === 1 ? nombre : "Clandestinos") : nombre]),
      ...(avance ? [[`${avance.avance}%`, "Avance", `${avance.trabajados} de ${avance.total} trabajados`], [avance.enviados, "A ficha"], [avance.descartados, avance.descartados === 1 ? "Descartado" : "Descartados"]] : [])
    ],
    secciones: [{
      columnas: [
        { titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Clave", fuerte: true, alinear: "mono" }, { titulo: "Dictamen" }, { titulo: "Propietario" },
        { titulo: "Servicios" }, { titulo: "Hallazgo" }, { titulo: "Punto", alinear: "suave" }, { titulo: "Visita", alinear: "centro", ancho: 21 }, { titulo: "Observación", ancho: 40 }
      ],
      filas: [...grupos].flatMap(([barrio, lista]) => [{ grupo: barrio, detalle: plural(lista.length, "candidato", "candidatos") }, ...lista.map(fila)])
    }]
  };
};
