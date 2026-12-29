// Vista previa común de los documentos. Se abre encima de cualquier pantalla o cajón y se
// resuelve con { printed } al imprimir o cerrar.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Download, Printer, X } from "lucide-react";
import { imprimirPdf, puedeImprimirPdf } from "../../utils/imprimirPdf";
import { PIEZA_PERDIDA, esPiezaPerdida } from "../../utils/appVersion";
import { recordarPapel } from "./ajustes";
import { PAPELES } from "./papeles";
import "./vistaPrevia.css";

function VistaPrevia({ titulo, fija = false, papel: inicial, orientacion: propia, hacer, guardar, alImprimir, cerrar }) {
  const [papel, setPapel] = useState(inicial);
  const [orientacion, setOrientacion] = useState(propia);
  const [ajustar, setAjustar] = useState(true);
  const [hoja, setHoja] = useState({ pdf: null, url: "", n: 0 });
  const [estado, setEstado] = useState("armando");
  const [intento, setIntento] = useState(0);
  const [motivo, setMotivo] = useState("");
  const primero = useRef(null);
  const enMarco = puedeImprimirPdf();

  useEffect(() => { primero.current?.focus(); }, []);
  useEffect(() => {
    let vigente = true, url = "";
    setEstado("armando");
    hacer({ papel, orientacion, ajustar }).then((pdf) => {
      if (!vigente) return;
      pdf.setProperties?.({ title: titulo });
      url = URL.createObjectURL(pdf.output("blob"));
      setHoja({ pdf, url, n: pdf.getNumberOfPages() });
      setEstado("lista");
    }).catch((error) => { console.error(error); if (vigente) { setMotivo(esPiezaPerdida(error) ? PIEZA_PERDIDA : "Revisa la conexión y vuelve a intentarlo."); setEstado("fallo"); } });
    return () => { vigente = false; if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); };
  }, [papel, orientacion, ajustar, intento]); // eslint-disable-line react-hooks/exhaustive-deps

  const imprimir = async () => {
    setEstado("imprimiendo");
    let guardado = false;
    await imprimirPdf(hoja.pdf, () => { guardado = true; guardar(hoja.pdf); });
    if (!guardado) await alImprimir().catch(() => {});
    cerrar({ printed: true });
  };
  const lista = estado === "lista";
  return (
    <div className="vp">
      <header className="vp-barra">
        <h2 title={titulo}>{titulo}</h2>
        <p role="status">{estado === "fallo" ? "No se pudo armar el documento" : hoja.n && estado !== "armando" ? `${hoja.n} ${hoja.n === 1 ? "hoja" : "hojas"} · ${PAPELES[papel].medida}` : "Armando el documento…"}</p>
        <label>Papel
          <select ref={primero} value={papel} onChange={(e) => { setPapel(e.target.value); recordarPapel(e.target.value); }}>
            {Object.entries(PAPELES).map(([clave, { nombre }]) => <option key={clave} value={clave}>{nombre}</option>)}
          </select>
        </label>
        {fija ? null : <><label>Posición
          <select value={orientacion} onChange={(e) => setOrientacion(e.target.value)}><option value="portrait">Vertical</option><option value="landscape">Horizontal</option></select>
        </label>
        <label className="vp-casilla" title="Si solo sobran unas líneas en otra hoja, achica un poco la letra para que quepan"><input type="checkbox" checked={ajustar} onChange={(e) => setAjustar(e.target.checked)} />Ajustar para ahorrar hojas</label></>}
        <div className="vp-acciones">
          <button type="button" disabled={!lista} onClick={() => { guardar(hoja.pdf); if (!enMarco) cerrar({ printed: true }); }}><Download aria-hidden="true" />Guardar PDF</button>
          {enMarco ? <button type="button" className="is-principal" disabled={!lista} onClick={imprimir}><Printer aria-hidden="true" />Imprimir</button> : null}
          <button type="button" className="vp-cerrar" onClick={() => cerrar({ printed: false })} aria-label="Cerrar"><X aria-hidden="true" /></button>
        </div>
      </header>
      <div className="vp-hoja" aria-busy={estado === "armando"}>
        {estado === "fallo" ? <p className="vp-aviso">{motivo}<button type="button" onClick={() => setIntento((n) => n + 1)}>Volver a intentarlo</button></p>
          : hoja.url && enMarco ? <iframe key={hoja.url} title={`Vista previa de ${titulo}`} src={`${hoja.url}#toolbar=0&navpanes=0&view=FitH`} />
            : hoja.url ? <p className="vp-aviso">El teléfono no muestra el PDF aquí. Guárdalo y ábrelo para verlo o imprimirlo.</p> : null}
      </div>
    </div>
  );
}

export function abrirVistaPrevia(opciones) {
  return new Promise((resolve) => {
    const antes = document.activeElement;
    const dialogo = document.createElement("dialog");
    dialogo.className = "vp-dialogo";
    dialogo.setAttribute("aria-label", `Vista previa de ${opciones.titulo}`);
    // El cajón de atrás no debe tomar estos toques como "afuera" y cerrarse.
    ["pointerdown", "mousedown", "focusin", "focusout"].forEach((tipo) => dialogo.addEventListener(tipo, (evento) => evento.stopPropagation()));
    document.body.append(dialogo);
    const raiz = createRoot(dialogo);
    const cerrar = (resultado) => {
      window.removeEventListener("keydown", tecla, true);
      dialogo.close(); raiz.unmount(); dialogo.remove();
      antes?.focus?.({ preventScroll: true });
      resolve(resultado);
    };
    const tecla = (evento) => { if (evento.key === "Escape") { evento.preventDefault(); evento.stopImmediatePropagation(); cerrar({ printed: false }); } };
    window.addEventListener("keydown", tecla, true);
    raiz.render(<VistaPrevia {...opciones} cerrar={cerrar} />);
    dialogo.showModal();
  });
}
