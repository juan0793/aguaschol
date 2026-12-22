// Consulta de Buscar clave en un solo viaje al servidor. La API vive en otro dominio: el
// navegador pide permiso (OPTIONS) por cada dirección distinta, y con ?q= eso duplicaba la
// espera de cada búsqueda. Aquí la dirección es fija y lo buscado va en un encabezado.
// `cache: "default"` es necesario: con "no-store" Chrome ignora el permiso ya recordado.
// La respuesta no se guarda, porque el servidor la manda con Cache-Control: no-store.
const RUTA = "/claves/consulta";
const REPETIR_MS = 4 * 60_000; // el navegador suelta la conexión sin uso a los pocos minutos
let lista = false; // el servidor ya respondió que entiende el encabezado
let preparada = 0;

// Deja listos el permiso, la conexión y los índices antes de la primera búsqueda.
export async function prepararConsulta(apiFetch, ahora = Date.now()) {
  if (preparada && ahora - preparada < REPETIR_MS) return;
  preparada = ahora;
  try {
    const respuesta = await apiFetch(RUTA, { headers: { "X-Consulta": "preparar" }, cache: "default", sinAnotarFalla: true });
    lista = respuesta.status === 204;
  } catch { preparada = 0; }
}

// Sin preparar (o con un servidor anterior) pregunta como antes, con ?q=.
export const consultar = (apiFetch, q, signal) => (lista
  ? apiFetch(RUTA, { headers: { "X-Consulta": `q=${encodeURIComponent(q)}` }, cache: "default", signal })
  : apiFetch(`${RUTA}?q=${encodeURIComponent(q)}`, { signal, cache: "no-store" }));
