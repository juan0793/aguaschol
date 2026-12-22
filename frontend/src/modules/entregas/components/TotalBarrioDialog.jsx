import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil } from "lucide-react";
import { fechaCorreccion, opcionesTotal, totalValido } from "../utils/totalBarrio.js";
import { formatNumber } from "../utils/entregasFormatters";
import "../styles/totalBarrio.css";

// Botón con el total de facturas de un barrio: dice el número vigente y abre la corrección.
export function BotonTotal({ barrio, onAbrir, prefijo = "" }) {
  const corregido = barrio.corregido;
  return (
    <button type="button" className={`tb-boton${corregido ? " is-corregido" : ""}`} aria-haspopup="dialog" onClick={() => onAbrir(barrio)}
      title={corregido ? `Total corregido${corregido.por ? ` por ${corregido.por}` : ""}${corregido.nota ? `: ${corregido.nota}` : ""}` : "Corregir el total de facturas del barrio"}>
      {prefijo}{barrio.actual ? `${corregido ? "" : "≈"}${formatNumber(barrio.actual)} facturas` : "Poner total"}
      <Pencil size={13} aria-hidden="true" />
      <span className="sr-only"> de {barrio.nombre}. {corregido ? "Total corregido a mano. " : ""}Cambiar el total.</span>
    </button>
  );
}

// Corregir cuántas facturas lleva un barrio. Las repetidas inflan el total que calcula el
// sistema y parece que al técnico le faltan; el número escrito aquí manda hasta quitarlo.
// barrio: { codigo, nombre, corregido, padron, anteriores, registradas } (utils/totalBarrio.js).
export default function TotalBarrioDialog({ api, barrio, notify, onCerrar, onGuardado }) {
  const { corregido } = barrio;
  const [facturas, setFacturas] = useState(String(corregido?.facturas ?? barrio.actual ?? ""));
  const [nota, setNota] = useState(corregido?.nota || "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const campo = useRef(null);
  const caja = useRef(null);
  const cerrar = () => { if (!guardando) onCerrar(); };
  useEffect(() => {
    const dialogo = caja.current;
    dialogo.showModal();
    campo.current.select();
    return () => dialogo.close();
  }, []);

  const total = totalValido(facturas);
  const cambiado = total !== (corregido?.facturas ?? null) || nota.trim() !== (corregido?.nota || "");

  const enviar = async (accion, mensaje) => {
    setGuardando(true);
    setError("");
    try {
      await accion();
      notify?.(mensaje);
      onGuardado?.();
      onCerrar();
    } catch (fallo) {
      setError(fallo.message || "No se pudo guardar el total.");
      setGuardando(false);
    }
  };
  const guardar = (event) => {
    event.preventDefault();
    if (!total || !cambiado || guardando) return;
    enviar(() => api.corregirTotalBarrio(barrio.codigo, { facturas: total, nota: nota.trim() }), `${barrio.nombre} queda con ${formatNumber(total)} facturas.`);
  };

  return createPortal(
    <dialog ref={caja} className="tb-capa" aria-labelledby="tb-titulo" onCancel={(event) => { event.preventDefault(); cerrar(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) cerrar(); }}>
      <form className="tb-caja" onSubmit={guardar} noValidate>
        <h2 id="tb-titulo">Total de facturas</h2>
        <p className="tb-barrio">{barrio.nombre}</p>

        <label className="tb-numero">
          <input ref={campo} autoFocus type="text" inputMode="numeric" autoComplete="off" value={facturas} maxLength={7} aria-label={`Facturas de ${barrio.nombre}`}
            aria-invalid={Boolean(facturas) && !total} onChange={(event) => setFacturas(event.target.value.replace(/[^\d,]/g, ""))} />
          <span>facturas por ciclo</span>
        </label>

        <div className="tb-opciones" role="group" aria-label="Usar una de estas cifras">
          {opcionesTotal(barrio).map((opcion) => (
            <button key={opcion.clave} type="button" aria-pressed={total === opcion.valor} onClick={() => setFacturas(String(opcion.valor))}>
              <strong>{formatNumber(opcion.valor)}</strong><small>{opcion.etiqueta}</small>
            </button>
          ))}
        </div>

        <label className="tb-nota">
          Por qué se corrige (opcional)
          <input type="text" value={nota} maxLength={200} placeholder="Ej.: venían facturas repetidas" onChange={(event) => setNota(event.target.value)} />
        </label>

        <p className="tb-ayuda">
          Con este número se revisa si faltan facturas y si el barrio ya se completó. Se mantiene en los próximos ciclos hasta que lo quites.
        </p>
        {corregido ? <p className="tb-ayuda">Corregido{corregido.por ? ` por ${corregido.por}` : ""}{corregido.en ? ` el ${fechaCorreccion(corregido.en)}` : ""}.</p> : null}
        {error ? <p className="tb-error" role="alert">{error}</p> : null}

        <div className="tb-acciones">
          {corregido ? (
            <button type="button" className="tb-quitar" disabled={guardando} onClick={() => enviar(() => api.quitarTotalBarrio(barrio.codigo), `${barrio.nombre} vuelve al total automático.`)}>Volver al automático</button>
          ) : null}
          <button type="button" className="tb-cancelar" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="tb-guardar" disabled={!total || !cambiado || guardando}>{guardando ? "Guardando…" : "Guardar total"}</button>
        </div>
      </form>
    </dialog>,
    document.body
  );
}
