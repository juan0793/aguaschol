import { Icon } from "../../components/Icon";

const ICONOS = { VOLVIO: "refresh", REPARADO: "settings", NO_PROCEDIA: "close" };
export const SIN_SOLUCION = { solucion: "", nota: "" };

// ¿Cómo se solucionó? Al elegir sale la nota y el botón para cerrar. La usan la ventana de una
// persona y la de un barrio entero.
export default function SolucionServicio({ opciones, valor, onCambiar, rotulo, ocupado, onCerrar, children }) {
  const elegida = opciones.find((opcion) => opcion.codigo === valor.solucion);
  return <form className="sv-solucion" onSubmit={(event) => { event.preventDefault(); onCerrar(); }}>
    <h3 id="sv-como">¿Cómo se solucionó?</h3>
    <div className="sv-opciones" role="group" aria-labelledby="sv-como">{opciones.map((opcion) => <button type="button" key={opcion.codigo} aria-pressed={valor.solucion === opcion.codigo} disabled={ocupado} onClick={() => onCambiar({ ...valor, solucion: opcion.codigo })}>
      <Icon name={ICONOS[opcion.codigo] || "check"} />{opcion.etiqueta}</button>)}</div>
    {elegida ? <>
      <label className="rcm-campo"><span>{elegida.pide_nota ? "¿Por qué no procedía?" : "Nota (opcional)"}</span>
        <textarea rows={2} maxLength={450} value={valor.nota} disabled={ocupado} onChange={(event) => onCambiar({ ...valor, nota: event.target.value })} /></label>
      {children}
      <button type="submit" className="rc-boton is-primario" disabled={ocupado || (elegida.pide_nota && valor.nota.trim().length < 5)}>{ocupado ? "Guardando…" : rotulo}</button>
    </> : null}
  </form>;
}
