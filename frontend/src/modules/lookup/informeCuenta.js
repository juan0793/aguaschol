import { salidaPadron, descargarPdfPadron, docMoney } from "../requests/padronDocumento";

const dinero = n => n == null ? "Sin dato" : docMoney(n);
const actualizado = fuente => fuente.fecha ? "Actualizado el "+new Date(fuente.fecha).toLocaleDateString("es-HN",{timeZone:"America/Tegucigalpa"}) : "Sin fecha";
export function informeCuenta({aguas,alcaldia,soloLote}, datos, modo) {
  const clave = aguas?.clave || alcaldia[0].clave;
  function seccion(r, municipal) {
    const fuente = municipal ? datos.alcaldia : datos.aguas;
    const titulo = municipal ? "Alcaldía Municipal" : "Aguas de Choluteca";
    const detalle = actualizado(fuente);
    if (!r) return {titulo,detalle,texto:fuente.disponible?"Sin coincidencia en este padrón.":"Padrón no disponible."};
    const filas = [
      ["Titular",r.nombre],["Clave catastral",r.clave],["Dirección",r.direccion || "Sin dato"],
      [municipal?"Monto":"Capital",dinero(r.monto)],["Intereses",dinero(r.intereses)],["Saldo total",dinero(r.total)]
    ];
    if (municipal) {
      if (r.periodo) filas.push(["Último período pagado",r.periodo]);
      if (r.terreno>0) filas.push(["Avalúo del terreno",dinero(r.terreno)]);
      if (r.edificacion>0) filas.push(["Avalúo de construcción",dinero(r.edificacion)]);
    } else filas.unshift(["Abonado",String(r.abonado)]);
    return {titulo:municipal && soloLote?titulo+" · Solo coincide el lote":titulo,detalle,
      columnas:[{titulo:"Concepto"},{titulo:"Información"}],filas};
  }
  const doc = {titulo:"Consulta de cuenta · "+clave,tipo:"Comercialización",padronActualizado:datos.aguas.fecha,
    secciones:[seccion(aguas,false),...(alcaldia.length?alcaldia:[null]).map(r=>seccion(r,true))],
    nota:soloLote?"El registro municipal corresponde al lote completo. No acredita deuda de la unidad.":"Consulta informativa. Los avalúos no representan deudas."};
  return modo==="whatsapp"?descargarPdfPadron(doc,true):salidaPadron(doc,modo);
}
