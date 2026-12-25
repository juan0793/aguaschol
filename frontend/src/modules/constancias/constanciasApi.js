// Lista de constancias, hecha para no esperar: dirección fija (ver lookup/consultaRapida.js),
// lo ya visto sale de la memoria de la pestaña mientras se actualiza por detrás, y cada cambio
// la descarta. Es de un solo usuario y nada queda guardado en el navegador.
import { leerJson } from "../reclamos/reclamosFormato.js";

const RUTA = "/constancias";
let dueno = "";
let epoca = 0; // sube con cada cambio: lo pedido antes ya no se guarda
let listas = new Map();
let enCurso = new Map();

export const olvidar = () => { epoca += 1; listas = new Map(); enCurso = new Map(); };
export const usarMemoriaDe = (llave) => { if (llave !== dueno) { dueno = llave; olvidar(); } };

const parametros = ({ q = "", fecha = "", orden = "", pagina = 1 } = {}) => {
  const params = new URLSearchParams();
  for (const [campo, valor] of Object.entries({ q: q.trim(), fecha, orden, pagina: pagina > 1 ? pagina : "" })) if (valor) params.set(campo, valor);
  return params.toString();
};
export const listaGuardada = (filtros) => listas.get(parametros(filtros)) || null;

// Dos pedidos iguales a la vez comparten la respuesta.
export function traerLista(apiFetch, filtros) {
  const llave = parametros(filtros);
  if (enCurso.has(llave)) return enCurso.get(llave);
  const mia = epoca, mias = enCurso;
  const pedido = apiFetch(RUTA, { headers: { "Content-Type": "application/json", "X-Consulta": llave }, cache: "default" })
    .then((respuesta) => leerJson(respuesta, "No se pudieron cargar las constancias."))
    .then((datos) => {
      if (mia === epoca) { listas.set(llave, datos); if (listas.size > 40) listas.delete(listas.keys().next().value); }
      return datos;
    }).finally(() => mias.delete(llave));
  enCurso.set(llave, pedido);
  return pedido;
}
// La página siguiente se pide antes del clic; si falla, lo dirá el clic.
export const adelantar = (apiFetch, filtros) => { if (!listaGuardada(filtros)) traerLista(apiFetch, filtros).catch(() => {}); };

export async function eliminar(apiFetch, id) {
  try { return await leerJson(await apiFetch(`${RUTA}/${id}`, { method: "DELETE" }), "No se pudo eliminar."); } finally { olvidar(); }
}
