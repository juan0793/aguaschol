// Imprime un jsPDF: se carga en un marco oculto y se abre el diálogo de impresión.
// En teléfonos y tabletas el navegador no imprime un PDF oculto: ahí se guarda.
export const puedeImprimirPdf = () => !window.matchMedia("(pointer: coarse)").matches;

export function imprimirPdf(pdf, guardar) {
  if (!puedeImprimirPdf()) { guardar(); return Promise.resolve(); }
  const url = URL.createObjectURL(pdf.output("blob"));
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;width:1px;height:1px;bottom:0;opacity:0;pointer-events:none;border:0";
  const limpiar = () => { marco.remove(); URL.revokeObjectURL(url); };
  return new Promise((resolve) => {
    const fallo = () => { clearTimeout(espera); limpiar(); guardar(); resolve(); };
    const espera = setTimeout(fallo, 15000);
    marco.onerror = fallo;
    marco.onload = () => {
      try { marco.contentWindow.focus(); marco.contentWindow.print(); } catch { fallo(); return; }
      clearTimeout(espera); setTimeout(limpiar, 120000); resolve();
    };
    marco.src = url;
    document.body.append(marco);
  });
}
