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
    return { ...barrio, facturas, parcial };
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
// `propio` es el texto para quien completó; los demás reciben la noticia.
export const textoCompletado = ({ nombre, barrios, entregadas, lugar }, propio = false) => {
  const zona = barrios === 1 ? "su único barrio" : `sus ${barrios} barrios`;
  const documentos = `${entregadas.toLocaleString("en-US")} ${entregadas === 1 ? "documento entregado" : "documentos entregados"}`;
  const puesto = LUGARES[lugar] || `el lugar ${lugar}`;
  if (propio) return `¡Felicidades, ${nombre}! Completaste ${barrios === 1 ? "tu único barrio" : `tus ${barrios} barrios`} de este ciclo, con ${documentos}. Quedaste en ${puesto} del equipo.`;
  return `Completado: ${nombre} terminó ${zona} de este ciclo, con ${documentos}. Quedó en ${puesto} del equipo.`;
};

// Quienes todavía no terminan, del más adelantado al que menos: parte de sus barrios ya
// terminados y, a igual avance, más documentos entregados. Sin ningún barrio listo no cuenta.
const enCamino = (barrios, completados) => {
  const listos = new Set(completados.map((fila) => fila.responsable_id));
  const grupos = new Map();
  for (const barrio of barrios) {
    const id = barrio.responsable_id;
    if (!id || listos.has(id)) continue;
    const grupo = grupos.get(id) || { responsable_id: id, nombre: barrio.responsable_nombre, barrios: 0, terminados: 0, entregadas: 0 };
    grupo.barrios += 1;
    grupo.terminados += barrio.estado === "entregado" && !barrio.parcial ? 1 : 0;
    grupo.entregadas += entero(barrio.entregadas);
    grupos.set(id, grupo);
  }
  return [...grupos.values()]
    .filter((grupo) => grupo.terminados)
    .sort((a, b) => b.terminados / b.barrios - a.terminados / a.barrios || b.entregadas - a.entregadas || a.nombre.localeCompare(b.nombre, "es"));
};

// Tiempo de un lote, en minutos: de que se abrió a que se cerró. Solo vale si fue el mismo día
// en Honduras y a un paso posible; un lote cerrado al día siguiente, o anotado cuando ya
// estaba repartido, no dice cuánto tardó.
export const MAX_POR_HORA = 200;
const diaHn = (ms) => new Date(ms - 6 * 3600000).toISOString().slice(0, 10);
const tramoDe = (lote) => {
  const [abre, cierra] = [instante(lote.created_at), instante(lote.closed_at)];
  if (!(cierra > abre) || diaHn(abre) !== diaHn(cierra)) return null;
  return entero(lote.asignadas) / ((cierra - abre) / 3600000) > MAX_POR_HORA ? null : [abre, cierra];
};
// Dos lotes abiertos a la vez no suman el doble de tiempo.
const minutosDe = (tramos) => {
  let [total, hasta] = [0, 0];
  for (const [abre, cierra] of [...tramos].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, cierra - Math.max(abre, hasta));
    hasta = Math.max(hasta, cierra);
  }
  return Math.round(total / 60000);
};
const parte = (valor, total) => (total ? Math.round((valor / total) * 100) : 0);

// La tarjeta de cada lugar: qué parte de su tiempo y de sus documentos fue cada barrio.
// `cierres`: lotes cerrados { barrio_codigo, responsable_id, fecha, created_at, closed_at, asignadas, entregadas }.
export const armarTiempos = ({ barrios = [], cierres = [] } = {}, responsableId) => {
  const propios = barrios.filter((barrio) => barrio.responsable_id === responsableId);
  const codigos = new Set(propios.map((barrio) => String(barrio.codigo)));
  const suyos = cierres.filter((lote) => entero(lote.responsable_id) === responsableId && codigos.has(String(lote.barrio_codigo)));
  const sumar = (lotes, campo) => lotes.reduce((suma, lote) => suma + entero(lote[campo]), 0);
  const filas = propios.map((barrio) => {
    const lotes = suyos.filter((lote) => String(lote.barrio_codigo) === String(barrio.codigo));
    const tramos = lotes.map(tramoDe);
    return {
      nombre: barrio.nombre,
      jornadas: new Set(lotes.map((lote) => lote.fecha)).size,
      documentos: sumar(lotes, "entregadas"),
      minutos: lotes.length && tramos.every(Boolean) ? minutosDe(tramos) : null
    };
  }).filter((fila) => fila.jornadas);
  if (!filas.length) return null;
  const medidos = filas.filter((fila) => fila.minutos != null);
  const tiempo = medidos.reduce((suma, fila) => suma + fila.minutos, 0);
  const documentos = sumar(suyos, "entregadas");
  return {
    minutos: medidos.length === filas.length ? minutosDe(suyos.map(tramoDe)) : null,
    documentos,
    efectividad: parte(documentos, sumar(suyos, "asignadas")),
    barrios: filas
      .map((fila) => ({ ...fila, parte_tiempo: fila.minutos == null ? null : parte(fila.minutos, tiempo), parte_documentos: parte(fila.documentos, documentos) }))
      .sort((a, b) => (b.minutos ?? -1) - (a.minutos ?? -1) || b.documentos - a.documentos)
  };
};

// La misma tarjeta para la oficina: todos los técnicos con algo cerrado en el ciclo.
export const armarTiemposEquipo = ({ barrios = [], cierres = [], completados = [] } = {}) => [...new Set(barrios.map((barrio) => barrio.responsable_id))].map((id) => {
  const propios = barrios.filter((barrio) => barrio.responsable_id === id);
  const listo = completados.find((fila) => fila.responsable_id === id);
  return {
    responsable_id: id,
    nombre: propios[0].responsable_nombre,
    barrios: propios.length,
    terminados: propios.filter((barrio) => barrio.estado === "entregado" && !barrio.parcial).length,
    lugar: listo?.lugar || null,
    completado_en: listo?.completado_en || null,
    tiempos: armarTiempos({ barrios, cierres }, id)
  };
}).filter((fila) => fila.tiempos);

// Lo que ve cada técnico en Mi día: siempre tres lugares (los que ya terminaron y, si faltan,
// los más adelantados, sin `completado_en`) y, si ya terminó, su propio lugar.
export const armarPrimeros = ({ completados = [], barrios = [], cierres = [] } = {}, personalId = null) => {
  const fila = ({ responsable_id, nombre, barrios: total, terminados = total, entregadas, completado_en = null }, indice) => ({
    nombre, barrios: total, terminados, entregadas, lugar: indice + 1, completado_en, propio: responsable_id === entero(personalId),
    ...(indice < PRIMEROS ? { tiempos: armarTiempos({ barrios, cierres }, responsable_id) } : {})
  });
  const lista = [...completados, ...enCamino(barrios, completados).slice(0, PRIMEROS)].map(fila);
  return { primeros: lista.slice(0, PRIMEROS), propio: lista.find((item) => item.propio && item.completado_en) || null };
};
