// Mapas por técnico (2026-12-03): cruza el reparto de entregas (qué barrios tiene cada
// técnico) con Planos y croquis (plano base y versiones aprobadas de cada barrio) para
// imprimir de una vez los mapas de un técnico, en su orden de ruta.

// "01", "1" y " 1 " son el mismo barrio en el reparto y en Planos.
export const codigoNormal = (codigo) => {
  const texto = String(codigo ?? "").trim();
  return /^\d+$/.test(texto) ? String(Number(texto)) : texto.toUpperCase();
};

const ordenDe = (barrio) => (Number(barrio.orden_ruta) > 0 ? Number(barrio.orden_ruta) : Infinity);

// La versión aprobada o publicada más reciente de cada barrio de Planos.
export const versionVigentePorBarrio = (versiones = []) => {
  const porBarrio = new Map();
  for (const version of versiones) {
    if (!["aprobado", "publicado"].includes(version.estado)) continue;
    const actual = porBarrio.get(Number(version.barrio_id));
    if (!actual || Number(version.numero_version) > Number(actual.numero_version)) porBarrio.set(Number(version.barrio_id), version);
  }
  return porBarrio;
};

// Los barrios del técnico en su orden de ruta, cada uno con el mapa que se imprime:
// la versión actualizada si existe; si no, el plano base; si no, nada.
export const mapasDelTecnico = ({ reparto = [], planos = [], versiones = [], responsableId } = {}) => {
  const planoPorCodigo = new Map(planos.map((plano) => [codigoNormal(plano.codigo_barrio), plano]));
  const vigentes = versionVigentePorBarrio(versiones);
  return reparto
    .filter((barrio) => responsableId && Number(barrio.responsable_id) === Number(responsableId))
    .sort((a, b) => ordenDe(a) - ordenDe(b) || Number(a.codigo) - Number(b.codigo))
    .map((barrio) => {
      const plano = planoPorCodigo.get(codigoNormal(barrio.codigo)) || null;
      const version = plano ? vigentes.get(Number(plano.id)) || null : null;
      const fuente = version ? "actualizado" : plano?.archivo_pdf ? "base" : "sin_plano";
      return { codigo: barrio.codigo, nombre: barrio.nombre || plano?.nombre_barrio || `Barrio ${barrio.codigo}`, claves: Number(barrio.claves || 0), orden_ruta: barrio.orden_ruta || null, plano, version, fuente };
    });
};

// Personas con barrios en el reparto, con cuántos mapas se pueden imprimir.
export const tecnicosDelReparto = ({ reparto = [], personal = [], planos = [], versiones = [] } = {}) => {
  const ids = [...new Set(reparto.filter((barrio) => barrio.responsable_id).map((barrio) => Number(barrio.responsable_id)))];
  return ids.map((id) => {
    const persona = personal.find((item) => Number(item.id) === id);
    const mapas = mapasDelTecnico({ reparto, planos, versiones, responsableId: id });
    return {
      id,
      nombre: persona?.nombre_completo || `Persona #${id}`,
      barrios: mapas.length,
      claves: mapas.reduce((suma, mapa) => suma + mapa.claves, 0),
      con_mapa: mapas.filter((mapa) => mapa.fuente !== "sin_plano").length
    };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
};

export const FUENTE_MAPA = {
  actualizado: "Mapa actualizado",
  base: "Plano base",
  sin_plano: "Sin plano en Planos y croquis"
};

// Las fuentes estándar de pdf-lib solo escriben WinAnsi: lo demás se cambia o se quita.
export const textoPdf = (texto) => String(texto ?? "")
  .replace(/[→←]/g, "-")
  .replace(/[  ]/g, " ")
  .replace(/[^\x20-\x7e¡-ÿ–—‘’“”•…]/g, "");
