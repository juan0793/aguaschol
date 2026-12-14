// Las entradas de los módulos se completan sin añadir otro fundido.
const ENTRADA_MAX_MS = 1500;
const FUERA = ".app-chrome, .control-sidebar, .control-sidebar-backdrop, .app-bottom-nav, [role='dialog'], [aria-modal='true']";

export function esEntradaCorta(timing) {
  if (!timing) return false;
  if (!Number.isFinite(timing.iterations)) return false;
  return Number(timing.endTime) > 0 && Number(timing.endTime) <= ENTRADA_MAX_MS;
}

export function suavizarCambioDeVista({ doc = globalThis.document, view = globalThis.window } = {}) {
  const shell = doc?.querySelector?.(".page-shell");
  if (!shell || !view.CSSAnimation) return () => {};
  const terminar = (el) => {
    if (el.closest(FUERA)) return;
    for (const anim of el.getAnimations?.() ?? []) {
      if (anim instanceof view.CSSAnimation && esEntradaCorta(anim.effect.getComputedTiming())) {
        anim.finish();
      }
    }
  };
  // Suspense puede montar el contenido después del primer dibujo. Escuchamos
  // solo los inicios, sin consultar el documento en cada fotograma.
  const entrada = event => terminar(event.target);
  shell.addEventListener("animationstart", entrada);
  const limpiar = () => shell.removeEventListener("animationstart", entrada);
  const timer = view.setTimeout(limpiar, 900);
  return () => { view.clearTimeout(timer); limpiar(); };
}
