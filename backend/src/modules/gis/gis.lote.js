const metros = (valor) => `${Number(valor || 0).toLocaleString("es-HN", { maximumFractionDigits: 1 })} m`;

// `cruce` es la fila de gis_lote_claves (null: el lote no tiene puntos de catastro asignados;
// undefined: el cruce no se ha calculado y se usa la regla de antes).
export const deriveLoteVinculo = ({ lote = {}, catastro = [], padron = null, cruce } = {}) => {
  if (cruce) {
    if (cruce.varias) {
      return { estado: "ambiguous", motivo: `Hay puntos de catastro de ${cruce.claves.length} claves distintas en este lote. Revisa cuál corresponde.` };
    }
    if (cruce.fuente === "dudoso") {
      return { estado: "partial", motivo: `Clave probable: el punto de catastro está a ${metros(cruce.distancia_m)} y hay otro lote casi a la misma distancia.` };
    }
    if (cruce.fuente === "cercano") {
      return padron
        ? { estado: "probable", motivo: `Clave probable: el punto de catastro está a ${metros(cruce.distancia_m)} del lote, fuera de su dibujo.` }
        : { estado: "partial", motivo: `Punto de catastro a ${metros(cruce.distancia_m)} del lote, sin cuenta en el padrón.` };
    }
    return padron
      ? { estado: "linked", motivo: "El punto de catastro cae dentro del lote y tiene cuenta en el padrón." }
      : { estado: "partial", motivo: "El punto de catastro cae dentro del lote, pero su clave no está en el padrón." };
  }
  if (cruce === null) {
    return padron
      ? { estado: "partial", motivo: "Hay cuenta en el padrón con la clave del lote, pero ningún punto de catastro cerca." }
      : { estado: "unlinked", motivo: "Ningún punto de catastro dentro del lote ni a 10 m." };
  }
  if (catastro.length > 1) return { estado: "ambiguous", motivo: "Hay varias coincidencias de catastro para este lote." };
  if (padron && (catastro.length === 1 || lote.clave_catastral)) return { estado: "linked", motivo: "Cruce con padrón disponible." };
  if (catastro.length === 1 || lote.clave_catastral || padron) return { estado: "partial", motivo: "Hay datos territoriales incompletos para confirmar el vínculo." };
  return { estado: "unlinked", motivo: "Sin clave ni cruce administrativo disponible." };
};

// Clave con la que se busca el lote en el padrón: la de un único punto, o la principal del
// cruce si no hay varias; si el cruce no está calculado, la de la importación.
export const claveDelLote = ({ lote = {}, catastro = [], cruce } = {}) => {
  if (cruce === undefined) {
    const unico = catastro.length === 1 ? catastro[0] : null;
    return unico?.clave_catastral || lote.clave_catastral || "";
  }
  if (!cruce || cruce.varias) return "";
  const delPunto = catastro.find((p) => p.clave_base === cruce.clave_base && p.fuente === cruce.fuente);
  return delPunto?.clave_catastral || cruce.clave_base || "";
};
