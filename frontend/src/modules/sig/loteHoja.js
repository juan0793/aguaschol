import { activeServices, claveProbableTexto, loteTitle, money, text, vinculoLabel } from "./utils/loteTerritorial";

export const hojaLote = (data) => {
  const cuenta = data?.abonado_actual, servicios = activeServices(cuenta?.servicios), clave = claveProbableTexto(data?.clave_probable);
  const valor = clave?.valor || data?.clave_catastral || data?.catastro_clave || "Sin clave";
  return {
    titulo: "Ficha territorial del lote",
    detalle: `${loteTitle(data)} · Clave ${valor}`,
    archivo: `lote-${valor}`,
    reportType: "sig-lote",
    secciones: [
      { titulo: "Identificación", columnas: 2, datos: [
        ["Barrio", text(data?.barrio)], ["Clave del barrio", text(data?.barrio_clave, "Sin clave")], ["Manzana", text(data?.manzana)], ["Lote", text(data?.numero_lote)],
        ["Vínculo", vinculoLabel(data?.vinculo?.estado)], ...(clave ? [["Origen de la clave", clave.nota]] : []), ["Fuente", text(data?.source_dataset || data?.source_fid)]
      ] },
      { titulo: "Cuenta en Aguas", columnas: 2, datos: [
        ["Abonado", text(cuenta?.nombre || data?.inquilino || data?.abonado, "Sin cuenta relacionada")], ["Número", text(cuenta?.abonado || data?.abonado, "Sin cuenta")],
        ["Servicios", servicios.length ? servicios.join(", ") : cuenta ? "Sin activos" : "Sin dato"], ["Mora", money(cuenta?.mora?.total ?? cuenta?.total ?? 0)]
      ] },
      { titulo: "Actividad", columnas: 3, datos: [
        ["Levantamientos", String((data?.puntos_control || []).length)], ["Inspecciones", String((data?.inspecciones || []).length)], ["Fichas clandestinas", String((data?.fichas_relacionadas || []).length)]
      ] }
    ]
  };
};

export const hojaMapa = ({ imagen, capas, centro }) => ({
  titulo: "Mapa territorial",
  detalle: capas.join(" · "),
  archivo: "mapa-territorial",
  orientacion: "landscape",
  reportType: "sig-mapa",
  secciones: [{ imagen: { ...imagen, maximo: 158, leyenda: `Centro del mapa: ${centro}` } }]
});
