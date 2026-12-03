import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/Icon";
import { barriosDe, planTraspaso, resumenTraspaso } from "../utils/traspaso.js";
import "../../clandestinos/styles/clandestinos.css";
import "../styles/traspaso.css";

const numero = (valor) => Number(valor || 0).toLocaleString("es-HN");
const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
const SIN_ASIGNAR = "sin";

// Pasar los barrios de un técnico a otro de una vez (cambio de roles). Guarda en el
// reparto de entregas, que es de donde salen los lotes, los reclamos y los mapas por
// técnico de Planos y croquis. Todo o nada: POST /entregas/reparto/lote.
export default function TraspasoBarrios({ barrios = [], personal = [], origenInicial = "", onAplicar, onClose, notify }) {
  const [origen, setOrigen] = useState(origenInicial ? String(origenInicial) : "");
  const [destino, setDestino] = useState("");
  const [marcados, setMarcados] = useState(() => new Set(barriosDe(barrios, origenInicial).map((barrio) => barrio.codigo)));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const primerCampo = useRef(null);

  const nombreDe = (id) => personal.find((persona) => Number(persona.id) === Number(id))?.nombre_completo || `Persona #${id}`;
  const conBarrios = useMemo(() => {
    const ids = [...new Set(barrios.filter((barrio) => barrio.responsable_id).map((barrio) => Number(barrio.responsable_id)))];
    const nombre = (id) => personal.find((persona) => Number(persona.id) === id)?.nombre_completo || `Persona #${id}`;
    return ids.map((id) => ({ id, nombre: nombre(id), barrios: barriosDe(barrios, id).length })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [barrios, personal]);
  const activos = useMemo(
    () => personal.filter((persona) => persona.activo !== false && persona.activo !== 0 && String(persona.id) !== origen)
      .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, "es")),
    [personal, origen]
  );
  const delOrigen = useMemo(() => barriosDe(barrios, origen), [barrios, origen]);
  const destinoId = destino === SIN_ASIGNAR ? "" : destino;
  const codigos = [...marcados];
  const resumen = resumenTraspaso({ barrios, origen, destino: destinoId, codigos });
  const listo = Boolean(origen && destino && marcados.size);

  useEffect(() => {
    primerCampo.current?.focus();
    const tecla = (event) => { if (event.key === "Escape" && !guardando) onClose(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [guardando, onClose]);

  const elegirOrigen = (valor) => {
    setOrigen(valor);
    if (valor === destino) setDestino("");
    setMarcados(new Set(barriosDe(barrios, valor).map((barrio) => barrio.codigo)));
    setError("");
  };
  const alternar = (codigo) => setMarcados((actual) => {
    const siguiente = new Set(actual);
    if (siguiente.has(codigo)) siguiente.delete(codigo); else siguiente.add(codigo);
    return siguiente;
  });
  const todos = delOrigen.length > 0 && delOrigen.every((barrio) => marcados.has(barrio.codigo));
  const algunos = !todos && delOrigen.some((barrio) => marcados.has(barrio.codigo));
  // Cómo queda la ruta de quien recibe: lo suyo y, al final, lo que le llega.
  const rutaDestino = useMemo(
    () => (destinoId ? [...barriosDe(barrios, destinoId), ...delOrigen.filter((barrio) => marcados.has(barrio.codigo)).map((barrio) => ({ ...barrio, nuevo: true }))] : []),
    [barrios, destinoId, delOrigen, marcados]
  );

  const aplicar = async (event) => {
    event.preventDefault();
    if (!listo || guardando) return;
    setGuardando(true);
    setError("");
    const para = destinoId ? nombreDe(destinoId) : "sin asignar";
    try {
      await onAplicar(planTraspaso({ barrios, origen, destino: destinoId, codigos }), `Traspaso de ${nombreDe(origen)} a ${para}`);
      notify?.(destinoId
        ? `${plural(marcados.size, "barrio pasó", "barrios pasaron")} de ${nombreDe(origen)} a ${para}.`
        : `${plural(marcados.size, "barrio quedó", "barrios quedaron")} sin asignar.`);
      onClose();
    } catch (problema) {
      setError(problema.message || "No se pudo hacer el traspaso. No se cambió nada.");
      setGuardando(false);
    }
  };

  return createPortal(
    <div className="cl-drawer-backdrop ent-traspaso-fondo" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !guardando) onClose(); }}>
      <aside className="cl-drawer ent-traspaso" role="dialog" aria-modal="true" aria-labelledby="ent-traspaso-titulo">
        <header>
          <div>
            <h2 id="ent-traspaso-titulo">Pasar barrios a otro técnico</h2>
            <p>Cambia el responsable en el reparto: los lotes nuevos y los mapas por técnico salen de ahí.</p>
          </div>
          <button type="button" className="cl-icon-button" onClick={onClose} disabled={guardando} aria-label="Cerrar"><Icon name="close" /></button>
        </header>
        <form onSubmit={aplicar}>
          <div className="cl-drawer-scroll ent-traspaso-cuerpo">
            <div className="ent-traspaso-quien">
              <label>
                <span>De</span>
                <select ref={primerCampo} value={origen} onChange={(event) => elegirOrigen(event.target.value)}>
                  <option value="">Elige quién entrega los barrios</option>
                  {conBarrios.map((persona) => <option key={persona.id} value={persona.id}>{persona.nombre} ({plural(persona.barrios, "barrio", "barrios")})</option>)}
                </select>
              </label>
              <Icon name="arrowRight" />
              <label>
                <span>A</span>
                <select value={destino} onChange={(event) => setDestino(event.target.value)} disabled={!origen}>
                  <option value="">Elige quién los recibe</option>
                  <optgroup label="Técnicos">
                    {activos.map((persona) => <option key={persona.id} value={persona.id}>{persona.nombre_completo}{barriosDe(barrios, persona.id).length ? ` (${plural(barriosDe(barrios, persona.id).length, "barrio", "barrios")})` : " (sin barrios)"}</option>)}
                  </optgroup>
                  <optgroup label="Sin responsable">
                    <option value={SIN_ASIGNAR}>Dejarlos sin asignar</option>
                  </optgroup>
                </select>
              </label>
            </div>

            {origen ? (
              <div className={`ent-traspaso-columnas${destinoId ? " is-doble" : ""}`}>
                <section aria-labelledby="ent-traspaso-van">
                  <header className="ent-traspaso-col-head">
                    <h3 id="ent-traspaso-van">Se van de {nombreDe(origen)}</h3>
                    <span>{numero(resumen.origen.antes)} → {plural(resumen.origen.despues, "barrio", "barrios")}</span>
                  </header>
                  <div className="ent-traspaso-lista-head">
                    <label><input type="checkbox" checked={todos} ref={(nodo) => { if (nodo) nodo.indeterminate = algunos; }} onChange={() => setMarcados(todos ? new Set() : new Set(delOrigen.map((barrio) => barrio.codigo)))} />Todos sus barrios</label>
                    <span>{plural(marcados.size, "marcado", "marcados")} · {numero(resumen.claves)} claves</span>
                  </div>
                  <ul className="ent-traspaso-lista">
                    {delOrigen.map((barrio) => (
                      <li key={barrio.codigo}>
                        <label>
                          <input type="checkbox" checked={marcados.has(barrio.codigo)} onChange={() => alternar(barrio.codigo)} />
                          <span className="ent-traspaso-codigo">{barrio.codigo}</span>
                          <span className="ent-traspaso-nombre">{barrio.nombre}</span>
                          <span className="ent-traspaso-claves">{numero(barrio.claves)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
                {destinoId ? (
                  <section aria-labelledby="ent-traspaso-ruta" className="ent-traspaso-destino">
                    <header className="ent-traspaso-col-head">
                      <h3 id="ent-traspaso-ruta">Ruta de {nombreDe(destinoId)} después</h3>
                      <span>{numero(resumen.destino.antes)} → {plural(resumen.destino.despues, "barrio", "barrios")} · {numero(resumen.destino.claves)} claves</span>
                    </header>
                    <ol className="ent-traspaso-ruta-lista">
                      {rutaDestino.map((barrio, indice) => (
                        <li key={barrio.codigo} className={barrio.nuevo ? "is-nuevo" : ""}>
                          <b>{indice + 1}</b>
                          <span className="ent-traspaso-nombre">{barrio.nombre}</span>
                          {barrio.nuevo ? <em>Recibe</em> : <span className="ent-traspaso-claves">{numero(barrio.claves)}</span>}
                        </li>
                      ))}
                      {!rutaDestino.length ? <li className="ent-traspaso-vacio">Marca al menos un barrio.</li> : null}
                    </ol>
                  </section>
                ) : null}
              </div>
            ) : <p className="ent-traspaso-vacio">Elige de quién son los barrios.</p>}
            {destino === SIN_ASIGNAR && marcados.size ? <p className="ent-traspaso-sin"><Icon name="warning" />{plural(marcados.size, "barrio queda", "barrios quedan")} sin responsable hasta que alguien lo tome en el reparto.</p> : null}
            <p className="ent-traspaso-nota">Los lotes que ya están abiertos no cambian de responsable; el cambio vale para lo que se abra desde ahora.</p>
            {error ? <p className="ent-traspaso-error" role="alert"><Icon name="warning" />{error}</p> : null}
          </div>
          <footer className="ent-traspaso-pie">
            <button type="button" className="cl-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
            <button type="submit" className="cl-primary" disabled={!listo || guardando}>
              {guardando ? "Guardando…" : !listo ? "Pasar barrios" : destinoId ? `Pasar ${plural(marcados.size, "barrio", "barrios")} a ${nombreDe(destinoId)}` : `Dejar ${plural(marcados.size, "barrio", "barrios")} sin asignar`}
            </button>
          </footer>
        </form>
      </aside>
    </div>,
    document.body
  );
}
