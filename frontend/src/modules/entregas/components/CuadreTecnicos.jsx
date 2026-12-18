import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import "../styles/cuadre.css";
import { ESTADOS_CUADRE, diaCorto, filasDelDia, pendientesDeOtrosDias, sumarDias, textoDiferencia, valorCasilla } from "../utils/cuadre";
import { formatNumber } from "../utils/entregasFormatters";

// Cuadre por técnico: el supervisor anota cuántos documentos le dio a cada técnico y
// cuántos le devolvió; la app lo compara con lo que el técnico registró en sus lotes.
const DIAS_DEL_RANGO = 30;
const TIPOS = [["FACTURA", "Facturas"], ["NOTA_COBRO", "Notas de cobro"]];
const hoyHonduras = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa" }).format(new Date());
const rangoQueTermina = (dia, hoy) => {
  const hasta = dia > hoy ? hoy : dia;
  return { desde: sumarDias(hasta, -(DIAS_DEL_RANGO - 1)), hasta };
};
const borradorDe = (fila) => ({
  entregadas: fila?.cuadre ? String(fila.cuadre.entregadas) : "",
  devueltas: fila?.cuadre && fila.cuadre.devueltas !== null ? String(fila.cuadre.devueltas) : "",
  nota: fila?.cuadre?.nota || ""
});

function Estado({ fila }) {
  const estado = ESTADOS_CUADRE[fila.estado];
  if (!estado) return <span className="cq-estado is-gris">Sin datos</span>;
  return <span className={`cq-estado is-${estado.tono}`}>{estado.etiqueta}</span>;
}

function Fila({ fila, editable, guardando, onGuardar, onQuitar, onAbrirLote }) {
  const [borrador, setBorrador] = useState(() => borradorDe(fila));
  const [conNota, setConNota] = useState(Boolean(fila.cuadre?.nota));
  useEffect(() => { setBorrador(borradorDe(fila)); setConNota(Boolean(fila.cuadre?.nota)); }, [fila]);
  const original = borradorDe(fila);
  const cambiado = ["entregadas", "devueltas", "nota"].some((campo) => borrador[campo].trim() !== original[campo].trim());
  const entregadas = valorCasilla(borrador.entregadas);
  const devueltas = valorCasilla(borrador.devueltas);
  const error = Number.isNaN(entregadas) || Number.isNaN(devueltas) ? "Escribe números enteros."
    : entregadas === null && (devueltas !== null || borrador.nota.trim()) ? "Anota primero cuántos le diste."
      : devueltas !== null && entregadas !== null && devueltas > entregadas ? "No puede devolver más de lo que recibió." : "";
  const { registro } = fila;
  const enRuta = registro.abiertos > 0;
  const diferencia = textoDiferencia(fila);
  const guardar = (event) => {
    event.preventDefault();
    if (!cambiado || error || entregadas === null) return;
    onGuardar({ responsable_id: fila.responsable_id, entregadas, devueltas, nota: borrador.nota });
  };
  const nombre = fila.tecnico || "Técnico";

  return (
    <li className={`cq-fila is-${ESTADOS_CUADRE[fila.estado]?.tono || "gris"}`}>
      <div className="cq-tecnico">
        <strong>{nombre}</strong>
        <small>
          {registro.lotes ? (
            <>{registro.lote_ids.map((id, indice) => (
              <span key={id}>{indice ? ", " : ""}{onAbrirLote ? <button type="button" className="cq-enlace" onClick={() => onAbrirLote(id)}>lote #{id}</button> : `lote #${id}`}</span>
            ))}{enRuta ? ` · ${registro.abiertos === 1 ? "1 en ruta" : `${registro.abiertos} en ruta`}` : ""}</>
          ) : "Sin lote ese día"}
        </small>
      </div>
      <dl className="cq-registro" aria-label={`Lo que registró ${nombre}`}>
        <div><dt>Registró</dt><dd>{formatNumber(registro.asignadas)}</dd></div>
        <div><dt>Sobrantes</dt><dd>{enRuta ? "—" : formatNumber(registro.sobrantes)}</dd></div>
      </dl>
      <form className="cq-anotado" onSubmit={guardar}>
        <label><span>Le diste</span>
          {editable ? <input inputMode="numeric" pattern="[0-9]*" maxLength={5} value={borrador.entregadas} aria-invalid={Number.isNaN(entregadas) || undefined}
            onChange={(event) => setBorrador((actual) => ({ ...actual, entregadas: event.target.value }))} placeholder="—" />
            : <output>{fila.cuadre ? formatNumber(fila.cuadre.entregadas) : "—"}</output>}
        </label>
        <label><span>Te devolvió</span>
          {editable ? <input inputMode="numeric" pattern="[0-9]*" maxLength={5} value={borrador.devueltas} aria-invalid={Number.isNaN(devueltas) || undefined}
            onChange={(event) => setBorrador((actual) => ({ ...actual, devueltas: event.target.value }))} placeholder={enRuta ? "Al volver" : "—"} />
            : <output>{fila.cuadre?.devueltas ?? "—"}</output>}
        </label>
        {editable ? (
          <div className="cq-botones">
            <button type="submit" className="cl-primary" disabled={!cambiado || Boolean(error) || entregadas === null || guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
            {!conNota ? <button type="button" className="cl-quiet" onClick={() => setConNota(true)}>Nota</button> : null}
          </div>
        ) : null}
        {editable && conNota ? (
          <label className="cq-nota"><span>Nota</span>
            <input maxLength={300} value={borrador.nota} placeholder="Ej. le faltaron 2 del paquete de El Centro"
              onChange={(event) => setBorrador((actual) => ({ ...actual, nota: event.target.value }))} />
          </label>
        ) : null}
      </form>
      <div className="cq-resultado">
        <Estado fila={fila} />
        {error ? <small className="cq-error" role="alert">{error}</small> : diferencia ? <small>{diferencia}</small>
          : fila.estado === "FALTA_DEVOLUCION" ? <small>Anota cuántos te devolvió al terminar.</small>
            : fila.estado === "EN_RUTA" ? <small>Lo devuelto se compara al cerrar el lote.</small> : null}
        {!editable && fila.cuadre?.nota ? <small>{fila.cuadre.nota}</small> : null}
        {fila.cuadre?.actualizado_por_nombre ? <small className="cq-quien">Anotó {fila.cuadre.actualizado_por_nombre}</small> : null}
        {editable && fila.cuadre ? <button type="button" className="cq-enlace cq-quitar" disabled={guardando} onClick={() => onQuitar(fila.cuadre.id)}>Quitar lo anotado</button> : null}
      </div>
    </li>
  );
}

export default function CuadreTecnicos({ api, notify, onAbrirLote }) {
  const hoy = useMemo(hoyHonduras, []);
  const [dia, setDia] = useState(hoy);
  const [tipo, setTipo] = useState("FACTURA");
  const [rango, setRango] = useState(() => rangoQueTermina(hoy, hoy));
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(null);
  const [extras, setExtras] = useState([]);

  const cargar = useCallback(async (actual) => {
    setCargando(true);
    setError("");
    try {
      setDatos(await api.cuadre(actual));
    } catch (fallo) {
      setError(fallo.message || "No se pudo cargar el cuadre.");
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(rango); }, [cargar, rango]);
  useEffect(() => { setExtras([]); }, [dia, tipo]);

  const irA = (nuevo) => {
    if (!nuevo || nuevo > hoy) return;
    setDia(nuevo);
    if (nuevo < rango.desde || nuevo > rango.hasta) setRango(rangoQueTermina(nuevo, hoy));
  };

  const editable = Boolean(datos?.puede_anotar);
  const filas = datos?.filas || [];
  const delDia = filasDelDia(filas, dia, tipo);
  const conExtras = [...delDia, ...extras.filter((extra) => !delDia.some((fila) => fila.responsable_id === extra.responsable_id))];
  const otrosDias = pendientesDeOtrosDias(filas, dia, tipo).slice(0, 12);
  const sinFila = (datos?.tecnicos || []).filter((tecnico) => !conExtras.some((fila) => fila.responsable_id === tecnico.id));
  const cuenta = (estado) => delDia.filter((fila) => fila.estado === estado).length;

  const guardar = async (payload) => {
    setGuardando(payload.responsable_id);
    try {
      setDatos(await api.guardarCuadre({ ...payload, fecha: dia, tipo_documento: tipo, ...rango }));
      setExtras((actual) => actual.filter((extra) => extra.responsable_id !== payload.responsable_id));
      notify?.("Cuadre guardado.");
    } catch (fallo) {
      notify?.(fallo.message || "No se pudo guardar el cuadre.", "error");
    } finally {
      setGuardando(null);
    }
  };
  const quitar = async (id, responsableId) => {
    setGuardando(responsableId);
    try {
      setDatos(await api.quitarCuadre(id, rango));
      notify?.("Se quitó lo anotado.");
    } catch (fallo) {
      notify?.(fallo.message || "No se pudo quitar.", "error");
    } finally {
      setGuardando(null);
    }
  };
  const agregar = (id) => {
    const tecnico = sinFila.find((item) => String(item.id) === String(id));
    if (!tecnico) return;
    setExtras((actual) => [...actual, { fecha: dia, responsable_id: tecnico.id, tecnico: tecnico.nombre_completo, tipo_documento: tipo, estado: null,
      registro: { lotes: 0, abiertos: 0, asignadas: 0, sobrantes: 0, lote_ids: [] }, cuadre: null }]);
  };

  return (
    <section className={`cq${cargando ? " is-cargando" : ""}`} aria-busy={cargando}>
      <header className="cq-cab">
        <div>
          <h2>Cuadre por técnico</h2>
          <p>Lo que le diste a cada técnico y lo que te devolvió, contra lo que registró en sus lotes.</p>
        </div>
        <div className="cq-dia" role="group" aria-label="Día del cuadre">
          <button type="button" className="cq-flecha" onClick={() => irA(sumarDias(dia, -1))} aria-label="Día anterior"><ChevronLeft size={18} /></button>
          <label><span className="cq-oculto">Ir a un día</span>
            <input type="date" max={hoy} value={dia} onChange={(event) => irA(event.target.value)} />
          </label>
          <button type="button" className="cq-flecha" onClick={() => irA(sumarDias(dia, 1))} disabled={dia >= hoy} aria-label="Día siguiente"><ChevronRight size={18} /></button>
          {dia !== hoy ? <button type="button" className="cl-quiet" onClick={() => irA(hoy)}>Hoy</button> : null}
        </div>
      </header>

      <div className="cq-barra">
        <div className="cq-tipos" role="radiogroup" aria-label="Tipo de documento">
          {TIPOS.map(([valor, etiqueta]) => (
            <button key={valor} type="button" role="radio" aria-checked={tipo === valor} onClick={() => setTipo(valor)}>{etiqueta}</button>
          ))}
        </div>
        <p className="cq-resumen" aria-live="polite">
          {datos ? <>
            <strong>{diaCorto(dia)}</strong>
            {cuenta("DIFERENCIA") ? <span className="is-rojo">{cuenta("DIFERENCIA")} no cuadra{cuenta("DIFERENCIA") === 1 ? "" : "n"}</span> : null}
            {cuenta("SIN_CUADRE") ? <span className="is-ocre">{cuenta("SIN_CUADRE")} sin anotar</span> : null}
            {cuenta("FALTA_DEVOLUCION") ? <span className="is-ocre">{cuenta("FALTA_DEVOLUCION")} sin lo devuelto</span> : null}
            {cuenta("CUADRA") ? <span className="is-verde">{cuenta("CUADRA")} cuadra{cuenta("CUADRA") === 1 ? "" : "n"}</span> : null}
          </> : null}
        </p>
      </div>

      {error ? <p className="cq-fallo" role="alert">{error} <button type="button" className="cl-quiet" onClick={() => cargar(rango)}>Reintentar</button></p> : null}

      {datos ? (
        conExtras.length ? (
          <ul className="cq-lista">
            {conExtras.map((fila) => (
              <Fila key={`${fila.responsable_id}-${fila.fecha}-${fila.tipo_documento}`} fila={fila} editable={editable} guardando={guardando === fila.responsable_id}
                onGuardar={guardar} onQuitar={(id) => quitar(id, fila.responsable_id)} onAbrirLote={onAbrirLote} />
            ))}
          </ul>
        ) : (
          <p className="cq-vacio">{tipo === "FACTURA" ? "Ningún técnico tuvo lote de facturas" : "Ningún técnico tuvo lote de notas de cobro"} este día{editable ? ". Si le diste documentos a alguien, agrégalo abajo." : "."}</p>
        )
      ) : !error ? <p className="cq-vacio">Cargando el cuadre…</p> : null}

      {editable && datos && sinFila.length ? (
        <label className="cq-agregar"><Plus size={16} aria-hidden="true" />
          <span className="cq-oculto">Agregar técnico sin lote</span>
          <select value="" onChange={(event) => agregar(event.target.value)}>
            <option value="">Agregar un técnico sin lote este día…</option>
            {sinFila.map((tecnico) => <option key={tecnico.id} value={tecnico.id}>{tecnico.nombre_completo}</option>)}
          </select>
        </label>
      ) : null}

      {otrosDias.length ? (
        <section className="cq-otros" aria-labelledby="cq-otros-titulo">
          <h3 id="cq-otros-titulo">Por atender en los últimos {DIAS_DEL_RANGO} días</h3>
          <ul>
            {otrosDias.map((fila) => (
              <li key={`${fila.fecha}-${fila.responsable_id}`}>
                <button type="button" onClick={() => irA(fila.fecha)}>
                  <span>{diaCorto(fila.fecha)}</span>
                  <strong>{fila.tecnico}</strong>
                  <Estado fila={fila} />
                  {textoDiferencia(fila) ? <small>{textoDiferencia(fila)}</small> : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
