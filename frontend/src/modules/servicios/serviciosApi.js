// Pedidos de Reclamos de servicio, hechos para no esperar: dirección fija (ver consultaRapida.js),
// lo ya visto se muestra de una vez mientras se actualiza por detrás, y cada cambio lo descarta.
// Todo vive en memoria de la pestaña y es de un solo usuario; nada va al navegador.
import { crearConsulta } from "../lookup/consultaRapida.js";
import { leerJson } from "../reclamos/reclamosFormato.js";
import { acotarNombres } from "./serviciosDatos.js";

const RUTA = "/reclamos-servicio";
const JSON_ = { "Content-Type": "application/json" };
const VIGENCIA_MS = 60_000;
const busqueda = crearConsulta(`${RUTA}/buscar`);
export const prepararServicios = busqueda.preparar;

let dueno = "";
let epoca = 0; // sube con cada cambio: una respuesta pedida antes ya no se guarda
let listas = new Map();
let enCurso = new Map();
let personas = new Map();
let vista = ""; // versión del servidor de lo que hay en memoria
export const olvidar = () => { epoca += 1; listas = new Map(); enCurso = new Map(); personas = new Map(); };
export const usarMemoriaDe = (user) => {
  const llave = `${user?.id} ${user?.role} ${user?.preview ? "previa" : ""}`;
  if (llave !== dueno) { dueno = llave; olvidar(); }
};

const parametros = (filtros) => {
  const params = new URLSearchParams();
  Object.entries(filtros).forEach(([campo, valor]) => { if (String(valor ?? "").trim()) params.set(campo, String(valor).trim()); });
  return params.toString();
};
// La consulta de las cifras ya trae las primeras personas: Resueltos no pide aparte esas páginas.
export const listaGuardada = (filtros) => {
  const exacta = listas.get(parametros(filtros));
  if (exacta || !filtros.solo || filtros.barrio || filtros.tipo) return exacta || null;
  const { estado, fecha, q, pagina, filas } = filtros;
  const general = listas.get(parametros({ estado, fecha, q }));
  const desde = (pagina - 1) * filas;
  if (!general || (desde + filas > general.items.length && general.items.length < general.total)) return null;
  return { ...general, pagina, por_pagina: filas, items: general.items.slice(desde, desde + filas) };
};

// Una pregunta mínima: ¿cambió algo desde `version`? Sin señal o con un servidor anterior, no.
export async function huboCambios(apiFetch, version) {
  try {
    const respuesta = await apiFetch(`${RUTA}/version`, { cache: "default", sinAnotarFalla: true });
    return respuesta.ok && (await respuesta.json()).version !== version;
  } catch { return false; }
}

// Dos pedidos iguales a la vez comparten la respuesta. Content-Type va también al leer: así el
// permiso que recuerda el navegador ya sirve para guardar en esta misma dirección.
export function traerLista(apiFetch, filtros) {
  const llave = parametros(filtros);
  if (enCurso.has(llave)) return enCurso.get(llave);
  const mia = epoca;
  const mias = enCurso;
  const fija = busqueda.estaLista() || llave === "estado=ABIERTOS"; // lo que da el servidor sin filtros
  const pedido = (fija
    ? apiFetch(RUTA, { headers: { ...JSON_, "X-Consulta": llave }, cache: "default" })
    : apiFetch(`${RUTA}?${llave}`)
  ).then((respuesta) => leerJson(respuesta, "No se pudieron cargar los reclamos.")).then((cuerpo) => {
    if (mia === epoca && cuerpo.version !== vista) { vista = cuerpo.version; listas = new Map(); } // otra persona cambió algo
    if (mia === epoca) { listas.delete(llave); listas.set(llave, cuerpo); if (listas.size > 60) listas.delete(listas.keys().next().value); }
    return cuerpo;
  }).finally(() => mias.delete(llave));
  enCurso.set(llave, pedido);
  return pedido;
}
// Al acercar el cursor: cuando llega el clic, ya está. Si falla, lo dirá el clic.
export const adelantarLista = (apiFetch, filtros) => { if (!listaGuardada(filtros)) traerLista(apiFetch, filtros).catch(() => {}); };

const llaveTexto = (texto) => texto.trim().replace(/\s+/g, " ").toLowerCase();
export function personasGuardadas(texto) {
  const llave = llaveTexto(texto);
  const vigente = (item) => item && Date.now() - item.hora < VIGENCIA_MS;
  if (vigente(personas.get(llave))) return personas.get(llave).datos;
  // Seguir escribiendo un nombre cuya lista ya llegó completa no necesita al servidor.
  for (const [previa, item] of personas) {
    if (vigente(item) && llave.startsWith(previa)) { const datos = acotarNombres(item.datos, llave); if (datos) return datos; }
  }
  return null;
}
export async function buscarPersonas(apiFetch, texto, signal) {
  const mia = epoca;
  const datos = await leerJson(await busqueda.consultar(apiFetch, texto.trim(), signal), "No se pudo buscar.");
  if (mia === epoca) { personas.set(llaveTexto(texto), { hora: Date.now(), datos }); if (personas.size > 80) personas.delete(personas.keys().next().value); }
  return datos;
}

async function escribir(apiFetch, ruta, opciones, mensaje) {
  try { return await leerJson(await apiFetch(ruta, { cache: "default", ...opciones }), mensaje); }
  finally { olvidar(); }
}
export const anotarReclamo = (apiFetch, cuerpo) => escribir(apiFetch, RUTA, { method: "POST", headers: JSON_, body: JSON.stringify(cuerpo) }, "No se pudo guardar el reclamo.");
export const cambiarReclamos = (apiFetch, cuerpo) => escribir(apiFetch, `${RUTA}/estado`, { method: "POST", headers: JSON_, body: JSON.stringify(cuerpo) }, "No se pudo guardar el cambio.");
export const borrarReclamo = (apiFetch, id) => escribir(apiFetch, `${RUTA}/${id}`, { method: "DELETE" }, "No se pudo borrar.");
