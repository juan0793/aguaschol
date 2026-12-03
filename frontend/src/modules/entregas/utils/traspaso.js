// Traspaso de barrios entre técnicos del reparto (2026-12-03): cuando cambian los
// roles, administración pasa de una vez los barrios de una persona a otra. Se usa en
// Reparto por barrio y en Planos y croquis ("Mapas por técnico").

const ordenDe = (barrio) => (Number(barrio.orden_ruta) > 0 ? Number(barrio.orden_ruta) : Infinity);
const porRuta = (a, b) => ordenDe(a) - ordenDe(b) || Number(a.codigo) - Number(b.codigo) || String(a.codigo).localeCompare(String(b.codigo));

// Barrios de una persona en su orden de ruta (los que no tienen orden, al final).
export const barriosDe = (barrios = [], responsableId) =>
  barrios.filter((barrio) => responsableId && Number(barrio.responsable_id) === Number(responsableId)).sort(porRuta);

// Asignaciones para POST /entregas/reparto/lote. Los barrios pasan a `destino` y
// quedan al final de su ruta, en el orden que tenían: así no chocan con los suyos.
// `destino` vacío los deja sin asignar.
export const planTraspaso = ({ barrios = [], origen, destino = "", codigos = null } = {}) => {
  const elegidos = barriosDe(barrios, origen).filter((barrio) => !codigos || codigos.includes(barrio.codigo));
  if (!elegidos.length) return [];
  if (!destino) return elegidos.map((barrio) => ({ barrio_codigo: barrio.codigo, responsable_id: "", orden_ruta: "" }));
  const ultimo = barriosDe(barrios, destino).reduce((max, barrio) => (Number(barrio.orden_ruta) > max ? Number(barrio.orden_ruta) : max), 0);
  const conOrden = elegidos.some((barrio) => Number(barrio.orden_ruta) > 0) || ultimo > 0;
  return elegidos.map((barrio, indice) => ({
    barrio_codigo: barrio.codigo,
    responsable_id: Number(destino),
    orden_ruta: conOrden ? Math.min(999, ultimo + indice + 1) : ""
  }));
};

// Cifras antes y después, para que el diálogo diga cómo queda cada uno.
export const resumenTraspaso = ({ barrios = [], origen, destino = "", codigos = null } = {}) => {
  const suma = (lista) => lista.reduce((total, barrio) => total + Number(barrio.claves || 0), 0);
  const delOrigen = barriosDe(barrios, origen);
  const pasan = delOrigen.filter((barrio) => !codigos || codigos.includes(barrio.codigo));
  const delDestino = destino ? barriosDe(barrios, destino) : [];
  return {
    pasan: pasan.length,
    claves: suma(pasan),
    origen: { antes: delOrigen.length, despues: delOrigen.length - pasan.length, claves: suma(delOrigen) - suma(pasan) },
    destino: { antes: delDestino.length, despues: delDestino.length + pasan.length, claves: suma(delDestino) + suma(pasan) }
  };
};
