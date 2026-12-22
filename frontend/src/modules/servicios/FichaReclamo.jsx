import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { fechaHora, nombrePropio, textoError, textoLegible } from "../reclamos/reclamosFormato";
import { DIAS_LARGO, ICONO, diasEntre, numerosDe, pasosDe, personaDe, tardo, textoDias } from "./serviciosDatos";

// La ventana pequeña de una persona: su información, lo que se puede hacer y la hoja impresa.
export default function FichaReclamo({ items, puede, impresoPor, onPasar, onBorrar, onCerrar }) {
  const dialogo = useRef(null);
  const desde = useRef(0);
  const [paso, setPaso] = useState("");
  const [error, setError] = useState("");
  const [borrando, setBorrando] = useState(null);
  const [primero] = items;
  const resuelto = primero.estado === "RESUELTO";
  const dias = Math.max(...items.map((item) => diasEntre(item.created_at)));
  // La hora del toque, no la de ahora: con la computadora ocupada el segundo llega tarde.
  const deDobleClic = (event) => event.detail > 1 || (event.detail === 1 && event.timeStamp - desde.current < 450);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    desde.current = performance.now();
    return () => elemento.close();
  }, []);

  const generar = async (modo) => {
    setError(""); setPaso("Preparando…");
    try {
      const { generarFichaServicio } = await import("./serviciosReporte");
      await generarFichaServicio({ personas: [items], impresoPor, modo });
    } catch (reason) { setError(textoError(reason, "Sin conexión: la hoja necesita señal la primera vez.")); }
    setPaso("");
  };
  const hacer = (accion) => { onCerrar(); accion(); };

  return createPortal(<dialog ref={dialogo} className="rc rc-rep sv-informe sv-ventana" aria-labelledby="sv-ventana-titulo" onCancel={(event) => { event.preventDefault(); onCerrar(); }}
    // El segundo toque de un doble clic cae aquí: no debe tocar un botón ni cerrar la ventana.
    onClickCapture={(event) => { if (deDobleClic(event)) { event.stopPropagation(); event.preventDefault(); } }}
    onClick={(event) => { if (event.target === dialogo.current) onCerrar(); }}>
    <div className="rc-rep-hoja">
      <header>
        <div>
          <h2 id="sv-ventana-titulo">{nombrePropio(personaDe(primero))}</h2>
          <p>{primero.barrio_nombre}</p>
          <p className={`sv-ventana-estado${resuelto ? " is-lista" : dias > DIAS_LARGO ? " is-larga" : ""}`}>{resuelto ? `Resuelto. ${tardo(primero)}` : `Sin resolver, ${dias ? textoDias(dias) : "de hoy"}`}</p>
        </div>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} aria-label="Cerrar"><Icon name="close" /></button>
      </header>
      <dl>
        <div><dt>Reclamo</dt><dd>{numerosDe(items)}</dd></div>
        {primero.numero_abonado ? <div><dt>Abonado</dt><dd>{primero.numero_abonado}</dd></div> : null}
        {primero.clave_catastral ? <div><dt>Clave</dt><dd>{primero.clave_catastral}</dd></div> : null}
        {primero.telefono ? <div><dt>Teléfono</dt><dd><a href={`tel:${primero.telefono.replace(/[^\d+]/g, "")}`}>{primero.telefono}</a></dd></div> : null}
      </dl>
      {items.map((item) => <section key={item.id}>
        <h3 className="sv-tipo" data-tipo={item.tipo}><Icon name={ICONO[item.tipo]} />{item.tipo_etiqueta}</h3>
        {item.detalle ? <p>{textoLegible(item.detalle)}</p> : null}
        <ol>{pasosDe(item).map(({ rotulo, cuando }, n) => <li key={rotulo} className={cuando ? "" : "is-falta"}><strong>{rotulo}</strong>{cuando ? ` el ${fechaHora(cuando)}` : ""}{n === 0 && item.created_by_nombre ? ` por ${item.created_by_nombre}` : ""}</li>)}</ol>
        {item.llamadas > 1 ? <p className="sv-ventana-llamo">Llamó {item.llamadas} veces, la última el {fechaHora(item.ultima_llamada)}</p> : null}
        {item.nota ? <p><strong>Qué se hizo:</strong> {item.nota}</p> : null}
        {!puede ? null : borrando === item.id ? <div className="sv-opciones"><span>¿Borrar este reclamo?</span>
          <button type="button" className="rc-boton is-peligro" onClick={() => hacer(() => onBorrar(item))}>Sí, borrar</button>
          <button type="button" className="rc-boton" onClick={() => setBorrando(null)}>No</button></div>
          : <div className="sv-opciones">
            {item.estado === "RESUELTO" ? <button type="button" className="rc-boton" onClick={() => hacer(() => onPasar(item, "PENDIENTE", "abierto otra vez"))}>Volver a abrir</button>
              : <button type="button" className="rc-boton is-listo" onClick={() => hacer(() => onPasar(item, "RESUELTO", "resuelto"))}><Icon name="checkCircle" />Ya se resolvió</button>}
            {item.estado === "PENDIENTE" ? <button type="button" className="rc-boton" onClick={() => hacer(() => onPasar(item, "EN_ATENCION", "en atención"))}>Ya lo atienden</button> : null}
            <button type="button" className="rc-enlace" onClick={() => setBorrando(item.id)}>Borrar</button>
          </div>}
      </section>)}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
      <footer>
        <span role="status">{paso}</span>
        <button type="button" className="rc-boton" disabled={Boolean(paso)} onClick={() => generar("pdf")}><Icon name="download" />Guardar PDF</button>
        <button type="button" className="rc-boton is-primario" disabled={Boolean(paso)} onClick={() => generar("imprimir")}><Icon name="print" />Imprimir</button>
      </footer>
    </div>
  </dialog>, document.body);
}
