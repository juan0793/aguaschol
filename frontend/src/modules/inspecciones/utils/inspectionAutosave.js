export const createInspectionAutosave = (save) => {
  let pending = {};
  let inFlight = {};
  let active = null;
  let todo = false; // seguir hasta que no quede nada pendiente

  const enqueue = (patch) => {
    pending = { ...pending, ...patch };
  };

  const correr = () => {
    if (active) return active;
    active = (async () => {
      while (Object.keys(pending).length) {
        const patch = pending;
        pending = {};
        inFlight = patch;
        try {
          await save(patch, () => pending);
        } catch (error) {
          pending = { ...patch, ...pending };
          throw error;
        } finally {
          inFlight = {};
        }
        if (!todo) break;
      }
    })().finally(() => {
      active = null;
      todo = false;
    });
    return active;
  };

  // Mientras se escribe: una sola petición. Lo que se teclee entretanto espera la siguiente pausa.
  const guardar = () => correr();
  // Al cerrar o finalizar: hasta que no quede nada.
  const flush = () => {
    todo = true;
    return correr();
  };

  // Descarta lo pendiente cuando otra escritura ya lo guardó (p. ej. al finalizar).
  const clear = () => {
    pending = {};
  };

  return { enqueue, guardar, flush, clear, getPending: () => ({ ...inFlight, ...pending }) };
};
