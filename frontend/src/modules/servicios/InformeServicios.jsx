import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "../reclamos/FiltroFecha";
import { textoError } from "../reclamos/reclamosFormato";

const ESTADOS = [["ABIERTOS", "Sin resolver"], ["ATRASADOS", "Atrasados"], ["RESUELTO", "Resueltos"], ["TODOS", "Todos"]];

// El informe por barrio y problema, del día, mes o año que se elija aquí mismo.
export default function InformeServicios({ apiFetch, filtros, primero, impresoPor, onCerrar }) {
  const dialogo = useRef(null);
  const [estado, setEstado] = useState(filtros.estado);
  const [fecha, setFecha] = useState(filtros.fecha);
  const [conLista, setConLista] = useState(false);
  const [paso, setPaso] = useState("");
  const [error, setError] = useState("");
  const ocupado = Boolean(paso);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);

  const generar = async (modo) => {
    setError(""); setPaso("Preparando…");
    try {
      const { generarInformeServicios } = await import("./serviciosReporte");
      await generarInformeServicios({ apiFetch, filtros: { ...filtros, estado, fecha }, conLista, impresoPor, modo });
      onCerrar();
    } catch (reason) { setError(textoError(reason, "Sin conexión: el informe necesita señal.")); setPaso(""); }
  };

  return <dialog ref={dialogo} className="rc rc-rep sv-informe" aria-labelledby="sv-inf-titulo" onCancel={(event) => { event.preventDefault(); if (!ocupado) onCerrar(); }}>
    <div className="rc-rep-hoja">
      <header>
        <h2 id="sv-inf-titulo">Informe de reclamos de servicio</h2>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={ocupado} aria-label="Cerrar"><Icon name="close" /></button>
      </header>
      <div className="rc-campo"><span className="rc-label">De qué fecha</span><FiltroFecha valor={fecha} primero={primero} onCambiar={setFecha} /></div>
      <div className="rc-campo" role="radiogroup" aria-label="Cuáles"><span className="rc-label">Cuáles</span>
        <div className="rc-chips">{ESTADOS.map(([valor, rotulo]) => <label key={valor} className={estado === valor ? "is-activo" : ""}><input type="radio" name="sv-inf-estado" checked={estado === valor} disabled={ocupado} onChange={() => setEstado(valor)} />{rotulo}</label>)}</div>
      </div>
      <label className="rc-rep-separar"><input type="checkbox" checked={conLista} disabled={ocupado} onChange={(event) => setConLista(event.target.checked)} />Agregar la lista de abonados, barrio por barrio</label>
      {filtros.tipo || filtros.q ? <p className="rc-nota">Respeta también el problema y la búsqueda que tienes puestos en la pantalla.</p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
      <footer>
        <span role="status">{paso || "Barrios con más reclamos y de qué servicio"}</span>
        <button type="button" className="rc-boton" disabled={ocupado} onClick={() => generar("pdf")}><Icon name="download" />Guardar PDF</button>
        <button type="button" className="rc-boton is-primario" disabled={ocupado} onClick={() => generar("imprimir")}><Icon name="print" />Imprimir</button>
      </footer>
    </div>
  </dialog>;
}
