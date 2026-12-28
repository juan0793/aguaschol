import { useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { plural, textoError } from "../reclamos/reclamosFormato";
import useDialogo from "../reclamos/useDialogo";
import { ICONO } from "./serviciosDatos";
import SolucionServicio, { SIN_SOLUCION } from "./SolucionServicio";

// Cuando vuelve el agua, vuelve para todos: cierra de una vez los reclamos de un barrio con el
// mismo problema.
export default function ResolverBarrio({ fila, tipo: inicial, tipos, soluciones, onAplicar, onCerrar }) {
  const problemas = tipos.filter((item) => fila.celdas[item.codigo]?.abiertos).sort((a, b) => fila.celdas[b.codigo].abiertos - fila.celdas[a.codigo].abiertos);
  const [tipo, setTipo] = useState(() => (fila.celdas[inicial]?.abiertos ? inicial : problemas.length === 1 ? problemas[0].codigo : ""));
  const [valor, setValor] = useState(SIN_SOLUCION);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const dialogo = useDialogo(onCerrar, ocupado);
  const celda = fila.celdas[tipo];
  const corto = tipos.find((item) => item.codigo === tipo)?.corto.toLowerCase();

  const aplicar = async (estado) => {
    setOcupado(true); setError("");
    try {
      await onAplicar([{ grupo: { tipo, barrio_codigo: fila.codigo, hasta_id: celda.hasta_id }, estado, ...(estado === "RESUELTO" ? valor : {}) }],
        (n) => (estado === "RESUELTO" ? `${plural(n, "reclamo cerrado", "reclamos cerrados")} en ${fila.nombre}: ${corto}.` : `${fila.nombre}, ${corto}: ${plural(n, "reclamo", "reclamos")} en atención.`));
      onCerrar();
    } catch (reason) { setError(textoError(reason, "Sin conexión: no se cerró nada. Inténtalo cuando vuelva la señal.")); setOcupado(false); }
  };

  return createPortal(<dialog {...dialogo} className="rc rcm-ventana sv-ventana" aria-labelledby="sv-barrio-t">
    <header className="rcm-pasos-cabeza">
      <div><h2 id="sv-barrio-t">{fila.nombre}</h2><button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={ocupado} aria-label="Cerrar"><Icon name="close" /></button></div>
      <p>Cierra varios reclamos de una sola vez</p>
    </header>
    <div className="sv-cuerpo">
      <h3 id="sv-cual">¿Qué problema se resolvió?</h3>
      <div className="sv-opciones is-dos" role="group" aria-labelledby="sv-cual">{problemas.map((item) => <button type="button" key={item.codigo} data-tipo={item.codigo} aria-pressed={tipo === item.codigo} disabled={ocupado} onClick={() => setTipo(item.codigo)}>
        <Icon name={ICONO[item.codigo]} />{item.corto}<b>{fila.celdas[item.codigo].abiertos}</b></button>)}</div>
      {celda ? <SolucionServicio opciones={soluciones} valor={valor} onCambiar={setValor} ocupado={ocupado} rotulo={celda.abiertos === 1 ? "Cerrar el reclamo" : `Cerrar los ${celda.abiertos}`} onCerrar={() => aplicar("RESUELTO")} /> : null}
      {celda && !valor.solucion && celda.en_atencion < celda.abiertos ? <p className="sv-todavia">¿Todavía no? <button type="button" className="rc-enlace" disabled={ocupado} onClick={() => aplicar("EN_ATENCION")}>Anotar que ya lo atienden</button></p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    </div>
  </dialog>, document.body);
}
