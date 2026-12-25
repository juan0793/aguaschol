import { useState } from "react";
import { FileDown, Printer, Trash2 } from "lucide-react";
import { fechaCorta, tipoDe } from "./constanciaTexto";

// Una constancia ya extendida: se vuelve a imprimir, se guarda en PDF o se elimina (pregunta antes).
export default function FilaConstancia({ item, etiqueta, preview, sacar, eliminar }) {
  const [preguntando, preguntar] = useState(false);
  const [paso, marcar] = useState("");
  const [error, avisar] = useState("");
  const hacer = async (nombre, accion, fallo) => {
    marcar(nombre); avisar("");
    try { await accion(); } catch (razon) { avisar(fallo || razon.message); marcar(""); return; }
    marcar("");
  };
  const ocupada = Boolean(paso);
  return (
    <div className={`cst-fila${paso === "eliminar" ? " is-saliendo" : ""}`}>
      <span className="cst-cuando">{etiqueta ? <small>{etiqueta}</small> : null}{fechaCorta(item.fecha)}</span>
      <span className="cst-quien"><b>{item.nombre}</b><small>{item.clave} · {item.barrio}</small></span>
      <span className="cst-para">{tipoDe(item.tipo).etiqueta}</span>
      {preguntando ? (
        <span className="cst-pregunta" role="group" aria-label={`Eliminar la constancia de ${item.nombre}`}>
          <button type="button" className="is-peligro" autoFocus disabled={ocupada} onClick={() => hacer("eliminar", () => eliminar(item))}>{ocupada ? "Eliminando…" : "Sí, eliminar"}</button>
          <button type="button" disabled={ocupada} onClick={() => { preguntar(false); avisar(""); }}>No</button>
        </span>
      ) : (
        <span className="cst-botones">
          <button type="button" disabled={ocupada} onClick={() => hacer("imprimir", () => sacar(item, "imprimir"), "No se pudo preparar la hoja.")} title="Volver a imprimir" aria-label={`Volver a imprimir la constancia de ${item.nombre}`}><Printer aria-hidden="true" /></button>
          <button type="button" disabled={ocupada} onClick={() => hacer("pdf", () => sacar(item, "pdf"), "No se pudo preparar la hoja.")} title="Guardar PDF" aria-label={`Guardar en PDF la constancia de ${item.nombre}`}><FileDown aria-hidden="true" /></button>
          <button type="button" disabled={ocupada || preview} onClick={() => preguntar(true)} title={preview ? "En la prueba de perfil no se elimina" : "Eliminar"} aria-label={`Eliminar la constancia de ${item.nombre}`}><Trash2 aria-hidden="true" /></button>
        </span>
      )}
      {error ? <span className="cst-error" role="alert">{error}</span> : null}
    </div>
  );
}
