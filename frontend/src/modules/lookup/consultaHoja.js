import { formatLookupAmount, getLookupTotalMeta } from "../../utils/formatting";
import { getLookupServiceMeta } from "../../utils/claveAndLookup";
import { celda } from "../impresion/documento";

const SERVICIOS = [["Agua", "agua"], ["Alcantarillado", "alcantarillado"], ["Barrido", "barrido"], ["Desechos y tren de aseo", "recoleccion"], ["Desechos peligrosos", "desechos_peligrosos"]];

export const hojaConsultaClave = (cuenta = {}) => {
  const saldo = getLookupTotalMeta(cuenta.total);
  return {
    titulo: "Consulta de saldo y servicios",
    detalle: `Clave ${cuenta.clave_catastral || "—"}`,
    archivo: `consulta-${cuenta.clave_catastral || "clave"}`,
    reportType: "consulta-padron-clave",
    cifras: [[saldo.text, "Saldo total"], [formatLookupAmount(Number(cuenta.valor ?? 0)), "Capital"], [formatLookupAmount(Number(cuenta.intereses ?? 0)), "Intereses"]],
    secciones: [
      { titulo: "Cuenta", columnas: 2, datos: [["Nombre", cuenta.inquilino || "Sin nombre asociado"], ["Abonado", cuenta.abonado || "—"], ["Barrio", cuenta.barrio_colonia || "—"], ["Estado", saldo.helper]] },
      { titulo: "Servicios", columnas: [{ titulo: "Servicio", fuerte: true }, { titulo: "Estado" }], filas: SERVICIOS.map(([nombre, campo]) => [nombre, celda(getLookupServiceMeta(cuenta[campo]).label)]) }
    ]
  };
};
