import { armarEstadoCuenta, fechaLarga } from "../requests/estadoCuenta/estadoCuentaDatos.js";
import { formatCurrency } from "../../utils/currency.js";

export function informeCuenta({aguas,alcaldia,soloLote}, datos, reportId) {
  const r = aguas || alcaldia[0];
  const hoja = armarEstadoCuenta({
    row:{...r, tarifa:r.monto, servicios:Object.fromEntries((r.servicios || []).map(k=>[k,true]))},
    barrio:r.direccion, clave:r.clave, padronActualizado:aguas?datos.aguas.fecha:datos.alcaldia.fecha, reportId
  });
  const fecha = fechaLarga(datos.alcaldia.fecha);
  return {...hoja, soloMunicipal:!aguas, titulo:aguas?"Estado de cuenta":"Consulta catastral",
    municipio:{
      fecha:fecha?"Actualizado el "+fecha:"Fecha no disponible",
      nota:soloLote?"Solo coincide el lote. Los datos municipales corresponden al predio completo.":
        !aguas?(datos.aguas.disponible?"Sin coincidencia en Aguas de Choluteca.":"Padrón de Aguas no disponible."):
        !alcaldia.length?(datos.alcaldia.disponible?"Sin coincidencia municipal.":"Padrón municipal no disponible."):"",
      filas:alcaldia.map(m=>[
        m.nombre || "Titular sin registrar",
        ["Clave "+m.clave,m.direccion].filter(Boolean).join(" · "),
        m.periodo && "Último período pagado · "+m.periodo,
        [["Monto",m.monto],["Intereses",m.intereses],["Saldo municipal",m.total]]
          .filter(([,v])=>v!=null).map(([k,v])=>k+" "+formatCurrency(v)).join("    ")
      ].filter(Boolean))
    }
  };
}
