// Entrada y salida de la sesión con un fundido (View Transitions). El navegador guarda una
// foto de la pantalla anterior mientras React arma la nueva: no se ven pasos a medias.
// Sin soporte, con movimiento reducido o con la pestaña oculta, el cambio es directo.
const ASENTAR_MS = 60;

export async function cambiarSesion(tipo, aplicar, { doc = globalThis.document, view = globalThis.window } = {}) {
  const reducido = view.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof doc.startViewTransition !== "function" || doc.visibilityState === "hidden" || reducido) {
    aplicar();
    return;
  }
  const raiz = doc.documentElement;
  raiz.dataset.sesion = tipo;
  const transicion = doc.startViewTransition(async () => {
    aplicar();
    // El módulo ya bajado se dibuja un instante después: así entra completo.
    await new Promise((resolve) => view.setTimeout(resolve, ASENTAR_MS));
  });
  transicion.ready?.catch(() => {}); // el navegador puede saltarse la animación; el cambio igual se aplica
  const limpiar = () => { delete raiz.dataset.sesion; };
  transicion.finished.then(limpiar, limpiar);
  await transicion.updateCallbackDone;
}
