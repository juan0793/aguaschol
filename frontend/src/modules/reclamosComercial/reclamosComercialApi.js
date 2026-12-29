// Reclamos de Comercialización, hechos para no esperar: dirección fija (ver lookup/consultaRapida.js),
// lo ya visto sale de la memoria de la pestaña mientras se actualiza por detrás, y registrar la descarta.
// Es de un solo usuario y nada queda guardado en el navegador.
import { crearConsulta } from "../lookup/consultaRapida.js";
import { llaveBusqueda } from "../lookup/cuentaTextos.js";
import { leerJson } from "../reclamos/reclamosFormato.js";

const RUTA = "/reclamos-comercial";
// Va también al leer: así el permiso que recuerda el navegador ya sirve para guardar.
const JSON_ = { "Content-Type": "application/json" };
const VIGENCIA_MS = 60_000;
export const { preparar } = crearConsulta(`${RUTA}/buscar`);

let dueno = "";
let epoca = 0; // sube con cada cambio: lo pedido antes ya no se guarda
let listas = new Map();
let enCurso = new Map();
let cuentas = new Map();
export const olvidar = () => { epoca += 1; listas = new Map(); enCurso = new Map(); cuentas = new Map(); };
export const usarMemoriaDe = (llave) => { if (llave !== dueno) { dueno = llave; olvidar(); } };

const parametros = ({ estado = "ABIERTOS", pagina = 1, reclamo = "" } = {}) => (reclamo ? `reclamo=${reclamo}` : `estado=${estado}&pagina=${pagina}`);
export const listaGuardada = (filtros) => listas.get(parametros(filtros)) || null;

// Dos pedidos iguales a la vez comparten la respuesta.
export function traerLista(apiFetch, filtros) {
  const llave = parametros(filtros);
  if (enCurso.has(llave)) return enCurso.get(llave);
  const mia = epoca, mias = enCurso;
  const pedido = apiFetch(RUTA, { headers: { ...JSON_, "X-Consulta": llave }, cache: "default" })
    .then((respuesta) => leerJson(respuesta, "No se pudieron cargar los reclamos."))
    .then((datos) => {
      if (mia === epoca) { listas.set(llave, datos); if (listas.size > 40) listas.delete(listas.keys().next().value); }
      return datos;
    }).finally(() => mias.delete(llave));
  enCurso.set(llave, pedido);
  return pedido;
}
// Al acercar el cursor: cuando llega el clic, ya está. Si falla, lo dirá el clic.
export const adelantar = (apiFetch, filtros) => { if (!listaGuardada(filtros)) traerLista(apiFetch, filtros).catch(() => {}); };

export const cuentasGuardadas = (texto) => {
  const item = cuentas.get(llaveBusqueda(texto));
  return item && Date.now() - item.hora < VIGENCIA_MS ? item.datos : null;
};
export async function buscarCuentas(apiFetch, texto, signal) {
  const mia = epoca;
  const datos = await leerJson(await apiFetch(`${RUTA}/buscar`, { headers: { "X-Consulta": `q=${encodeURIComponent(texto.trim())}` }, cache: "default", signal }), "No se pudo buscar.");
  if (mia === epoca) { cuentas.set(llaveBusqueda(texto), { hora: Date.now(), datos }); if (cuentas.size > 80) cuentas.delete(cuentas.keys().next().value); }
  return datos;
}

export async function registrar(apiFetch, cuerpo) {
  try { return (await leerJson(await apiFetch(RUTA, { method: "POST", headers: JSON_, body: JSON.stringify(cuerpo), cache: "default" }), "No se pudo guardar el reclamo.")).reclamos; }
  finally { olvidar(); }
}
