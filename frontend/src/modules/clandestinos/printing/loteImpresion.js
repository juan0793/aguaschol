// Reglas de la impresión de avisos y fichas técnicas en lote.

// Más de esto vuelve lenta la vista previa (cada ficha lleva foto y consulta a Alcaldía).
export const LOTE_IMPRESION_MAX = 100;

// Ejecuta `worker` sobre cada elemento con a lo sumo `limit` a la vez y devuelve
// los resultados en el mismo orden. Avisa el avance con onProgress({ done, total }).
export const mapEnOrden = async (items, limit, worker, onProgress) => {
  const results = new Array(items.length);
  let next = 0;
  let done = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
      done += 1;
      onProgress?.({ done, total: items.length });
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, run));
  return results;
};

export const tituloLote = ({ total, avisos, fichas }) => {
  const que = avisos && fichas ? "Avisos y fichas técnicas" : avisos ? "Avisos" : "Fichas técnicas";
  return `${que} · ${total} ${total === 1 ? "inmueble" : "inmuebles"}`;
};
