// Reglas puras: cuándo un técnico completó sus barrios del ciclo y en qué lugar terminó.
// Sin base de datos. Las filas de barrios son las de armarAvanceMes.

// Los barrios grandes se reparten en varias jornadas, un lote por día. Tener un lote
// cerrado no basta: las facturas repartidas deben acercarse a las de los ciclos anteriores.
export const PARTE_MINIMA = 0.8;
export const PRIMEROS = 3;

const entero = (valor) => Number(valor) || 0;
const instante = (valor) => (valor ? new Date(valor).getTime() : NaN);

// Facturas que se esperan en un barrio: la menor entre el promedio y el último ciclo.
// Sin historial de facturas no hay con qué comparar y vale cualquier lote cerrado.
export const facturasEsperadas = (carga) => {
  const cifras = [carga?.documentos, carga?.ultimo].map(entero).filter((cifra) => cifra > 0);
  return cifras.length ? Math.min(...cifras) : 0;
};

// Agrega `parcial` a los barrios con cierre a los que les falta otra jornada.
export const marcarParciales = (barrios = [], { cierres = [], cargaFacturas = new Map() } = {}) => {
  const llevan = new Map();
  for (const lote of cierres) {
    const codigo = String(lote.barrio_codigo);
    llevan.set(codigo, (llevan.get(codigo) || 0) + entero(lote.facturas));
  }
  return barrios.map((barrio) => {
    const esperadas = facturasEsperadas(cargaFacturas.get(barrio.codigo));
    const facturas = llevan.get(barrio.codigo) || 0;
    const parcial = barrio.estado === "entregado" && facturas < esperadas * PARTE_MINIMA ? { facturas, esperadas } : null;
    return { ...barrio, parcial };
  });
};

// Técnicos que ya completaron todos sus barrios, del primero al último en terminar.
// `cierres`: lotes cerrados del ciclo { barrio_codigo, facturas, closed_at }.
// `registrados`: { responsable_id, completado_en } ya anotados en este ciclo; esa hora se
// respeta aunque después se reabra y corrija un lote.
export const armarCompletados = ({ barrios = [], cierres = [], cargaFacturas = new Map(), registrados = [] } = {}) => {
  const porBarrio = new Map();
  for (const lote of cierres) {
    if (!Number.isFinite(instante(lote.closed_at))) continue;
    const codigo = String(lote.barrio_codigo);
    porBarrio.set(codigo, [...(porBarrio.get(codigo) || []), lote]);
  }
  // El momento en que el barrio alcanzó lo esperado; un lote extra posterior no lo mueve.
  const terminoDe = (codigo) => {
    const minimo = facturasEsperadas(cargaFacturas.get(codigo)) * PARTE_MINIMA;
    const lotes = (porBarrio.get(codigo) || []).sort((a, b) => instante(a.closed_at) - instante(b.closed_at));
    let suma = 0;
    for (const lote of lotes) {
      suma += entero(lote.facturas);
      if (suma >= minimo) return instante(lote.closed_at);
    }
    return NaN;
  };
  const anotados = new Map(registrados.map((fila) => [entero(fila.responsable_id), instante(fila.completado_en)]));
  const grupos = new Map();
  for (const barrio of barrios) grupos.set(barrio.responsable_id, [...(grupos.get(barrio.responsable_id) || []), barrio]);

  return [...grupos.entries()]
    .filter(([, propios]) => propios.every((barrio) => barrio.estado === "entregado" && !barrio.parcial))
    .map(([id, propios]) => ({
      responsable_id: id,
      nombre: propios[0].responsable_nombre,
      barrios: propios.length,
      entregadas: propios.reduce((suma, barrio) => suma + entero(barrio.entregadas), 0),
      termino: anotados.get(id) || Math.max(...propios.map((barrio) => terminoDe(barrio.codigo)))
    }))
    .filter((fila) => Number.isFinite(fila.termino))
    .sort((a, b) => a.termino - b.termino || a.nombre.localeCompare(b.nombre, "es"))
    .map(({ termino, ...fila }, indice) => ({ ...fila, lugar: indice + 1, completado_en: new Date(termino).toISOString() }));
};

const LUGARES = ["", "el primer lugar", "el segundo lugar", "el tercer lugar"];
export const textoCompletado = ({ nombre, barrios, entregadas, lugar }) => {
  const zona = barrios === 1 ? "su único barrio" : `sus ${barrios} barrios`;
  const documentos = `${entregadas.toLocaleString("en-US")} ${entregadas === 1 ? "documento entregado" : "documentos entregados"}`;
  return `Completado: ${nombre} terminó ${zona} de este ciclo, con ${documentos}. Quedó en ${LUGARES[lugar] || `el lugar ${lugar}`} del equipo.`;
};

// Lo que ve cada técnico en Mi día: los tres primeros y, si ya terminó, su propio lugar.
export const armarPrimeros = (completados = [], personalId = null) => {
  const fila = ({ responsable_id, nombre, barrios, lugar, completado_en }) => ({ nombre, barrios, lugar, completado_en, propio: responsable_id === entero(personalId) });
  const lista = completados.map(fila);
  return { primeros: lista.slice(0, PRIMEROS), propio: lista.find((item) => item.propio) || null };
};
