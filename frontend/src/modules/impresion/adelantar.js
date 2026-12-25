// Al acercarse a un botón de imprimir o de PDF (cursor, dedo o teclado) se bajan las piezas de las
// hojas: cuando llega el clic, la vista previa ya no espera a la red. Vale para toda la app.
export const esBotonDeHoja = (texto) => /\b(imprimir|impresi[oó]n|pdf|descargar|vista previa)\b/i.test(String(texto || ""));

export function adelantarImpresion(documento, preparar) {
  const eventos = ["pointerover", "pointerdown", "focusin"];
  const soltar = () => eventos.forEach((tipo) => documento.removeEventListener(tipo, mirar, true));
  function mirar({ target }) {
    const boton = target?.closest?.("button, a, [role=menuitem]");
    if (!boton || !esBotonDeHoja(`${boton.getAttribute("aria-label") || ""} ${boton.title || ""} ${boton.textContent}`)) return;
    soltar();
    // Sin señal se vuelve a intentar con el siguiente botón.
    Promise.resolve(preparar()).catch(() => eventos.forEach((tipo) => documento.addEventListener(tipo, mirar, { capture: true, passive: true })));
  }
  eventos.forEach((tipo) => documento.addEventListener(tipo, mirar, { capture: true, passive: true }));
  return soltar;
}
