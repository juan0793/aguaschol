// Consulta de Buscar clave en un solo viaje al servidor. La API vive en otro dominio: el
// navegador pide permiso (OPTIONS) por cada dirección distinta, y con ?q= eso duplicaba la
// espera de cada búsqueda. Aquí la dirección es fija y lo buscado va en un encabezado.
// `cache: "default"` es necesario: con "no-store" Chrome ignora el permiso ya recordado.
// La respuesta no se guarda, porque el servidor la manda con Cache-Control: no-store.
// La usan Buscar clave y Reclamos de servicio, cada una con su dirección.
const REPETIR_MS = 4 * 60_000; // el navegador suelta la conexión sin uso a los pocos minutos

export function crearConsulta(ruta) {
  let lista = false; // el servidor ya respondió que entiende el encabezado
  let preparada = 0;
  return {
    estaLista: () => lista,
    // Deja listos el permiso, la conexión y los índices antes de la primera búsqueda.
    async preparar(apiFetch, ahora = Date.now()) {
      if (preparada && ahora - preparada < REPETIR_MS) return;
      preparada = ahora;
      try {
        const respuesta = await apiFetch(ruta, { headers: { "X-Consulta": "preparar" }, cache: "default", sinAnotarFalla: true });
        lista = respuesta.status === 204;
      } catch { preparada = 0; }
    },
    // Sin preparar (o con un servidor anterior) pregunta como antes, con ?q=.
    consultar: (apiFetch, q, signal) => (lista
      ? apiFetch(ruta, { headers: { "X-Consulta": `q=${encodeURIComponent(q)}` }, cache: "default", signal })
      : apiFetch(`${ruta}?q=${encodeURIComponent(q)}`, { signal, cache: "no-store" }))
  };
}

export const { preparar: prepararConsulta, consultar } = crearConsulta("/claves/consulta");
