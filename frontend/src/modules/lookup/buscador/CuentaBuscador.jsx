import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { antecedentes, comparacion, datosMunicipales, estadoDe, facturaDe, nombreDe, serviciosDe } from "./buscadorDatos";

function Copiable({ rotulo, valor }) {
  const [copiado, marcar] = useState(false);
  useEffect(() => {
    if (!copiado) return undefined;
    const reloj = setTimeout(() => marcar(false), 1600);
    return () => clearTimeout(reloj);
  }, [copiado]);
  const copiar = async () => { try { await navigator.clipboard.writeText(valor); marcar(true); } catch { /* sin permiso de portapapeles */ } };
  return (
    <button type="button" className={`bq-copiar${copiado ? " is-listo" : ""}`} onClick={copiar} aria-label={`Copiar ${rotulo.toLowerCase()} ${valor}`}>
      <span><span>{copiado ? "Copiado" : rotulo}</span><strong>{valor}</strong></span>
      {copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

const hoy = new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Tegucigalpa" });

// Fichas, banco, reclamos e inspecciones de esa clave. Llega aparte: la cuenta no lo espera.
function useExpediente(clave, apiFetch) {
  const [estado, guardar] = useState({ clave: "", datos: null, fallo: false });
  const [intento, reintentar] = useState(0);
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;
  const sirve = /^\d{2,3}(-\d{2,3}){2,3}$/.test(clave);
  useEffect(() => {
    if (!sirve) return undefined;
    const control = new AbortController();
    const reloj = setTimeout(async () => {
      try {
        const r = await pedir.current(`/clandestinos/expediente?clave=${encodeURIComponent(clave)}`, { signal: control.signal });
        if (!r.ok) throw new Error();
        const datos = await r.json();
        if (!Array.isArray(datos.eventos)) throw new Error();
        if (!control.signal.aborted) guardar({ clave, datos, fallo: false });
      } catch { if (!control.signal.aborted) guardar({ clave, datos: null, fallo: true }); }
    }, 220);
    return () => { clearTimeout(reloj); control.abort(); };
  }, [clave, sirve, intento]);
  const propio = estado.clave === clave ? estado : { datos: null, fallo: false };
  return { ...propio, cargando: sirve && !propio.datos && !propio.fallo, sirve, reintentar: () => { guardar({ clave: "", datos: null, fallo: false }); reintentar((n) => n + 1); } };
}

export default function CuentaBuscador({ fila, apiFetch, enHoja, alternar, imprimirSola, ocupado, ficha, volver }) {
  const [abierto, abrir] = useState(false);
  const expediente = useExpediente(fila.clave, apiFetch);
  const { aguas, alcaldia } = fila;
  const estado = estadoDe(fila), factura = facturaDe(aguas), datos = expediente.datos;
  const propia = datos?.fichas.find((f) => f.estado !== "Archivada");
  const identidad = alcaldia.find((m) => m.identidad)?.identidad;
  return (
    <>
      <div className="bq-cabeza">
        {volver ? <button type="button" className="bq-volver" onClick={volver.ir}>← {volver.texto}</button> : null}
        <h2>{nombreDe(fila)}</h2>
        <p className={`bq-estado is-${estado.tono}`}>{estado.texto}</p>
        <div className="bq-copiables">
          {fila.clave ? <Copiable rotulo="Clave" valor={fila.clave} /> : null}
          {aguas ? <Copiable rotulo="Abonado" valor={String(aguas.abonado)} /> : null}
          {identidad ? <Copiable rotulo="Identidad" valor={identidad} /> : null}
        </div>
        <div className="bq-acciones">
          <button type="button" className={enHoja ? "bq-boton is-borde" : "bq-boton is-lleno"} onClick={alternar}>{enHoja ? "Quitar de la hoja" : "Agregar a la hoja"}</button>
          {imprimirSola ? <button type="button" className="bq-boton" disabled={Boolean(ocupado)} onClick={imprimirSola}>{ocupado === "sola" ? "Preparando…" : "Imprimir"}</button> : null}
          {ficha && expediente.sirve && !expediente.fallo ? (
            <button type="button" className="bq-boton" disabled={expediente.cargando} onClick={() => (propia ? ficha.abrir(propia.id, fila) : ficha.crear(fila))}>
              {propia ? `Abrir ficha #${propia.id}` : "Crear ficha"}
            </button>
          ) : null}
        </div>
      </div>
      <table className="bq-tabla">
        <thead><tr><th scope="col">Dato</th><th scope="col">Aguas</th><th scope="col">Alcaldía</th></tr></thead>
        <tbody>
          {comparacion(fila).map((f) => (
            <tr key={f.dato} className={[f.distinto && "is-distinto", f.total && "is-total"].filter(Boolean).join(" ") || undefined}>
              <th scope="row">{f.dato}</th><td className={f.faltaA ? "is-falta" : undefined}>{f.aguas}</td><td className={f.faltaM ? "is-falta" : undefined}>{f.alcaldia}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {fila.soloLote ? <p className="bq-nota">La Alcaldía lo tiene por lote ({alcaldia[0].clave}): su saldo es de todo el lote.</p> : null}
      {aguas ? (
        <div className="bq-tramo">
          <p><strong>Servicios:</strong> {serviciosDe(aguas)}</p>
          {factura ? <p><strong className={`is-${factura.tono}`}>{factura.titulo}.</strong> {factura.detalle}</p> : null}
        </div>
      ) : null}
      {alcaldia.map((m, i) => (
        <div className="bq-tramo" key={`${m.clave}-${i}`}>
          <h3>{i ? `Otro registro de la Alcaldía: ${m.nombre || "sin nombre"}` : "Lo demás que tiene la Alcaldía"}</h3>
          <dl>{datosMunicipales(m).map(([dato, valor]) => <div key={dato}><dt>{dato}</dt><dd className={valor === "Sin dato" ? "is-falta" : undefined}>{valor}</dd></div>)}</dl>
        </div>
      ))}
      <div className="bq-pie">
        <div>
          <span>{!expediente.sirve ? "Sin clave completa: no tiene expediente" : expediente.fallo ? "No se pudieron consultar sus antecedentes" : expediente.cargando ? "Consultando antecedentes…" : antecedentes(datos)}</span>
          {expediente.fallo ? <button type="button" className="bq-enlace" onClick={expediente.reintentar}>Reintentar</button> : null}
          {datos?.eventos.length ? <button type="button" className="bq-enlace" aria-expanded={abierto} onClick={() => abrir(!abierto)}>{abierto ? "Ocultar historial" : "Ver historial"}</button> : null}
          {ficha && propia && aguas ? <button type="button" className="bq-enlace" onClick={() => ficha.actualizar(fila)}>Pasar los datos de Aguas a la ficha</button> : null}
        </div>
        {abierto && datos ? <ol>{datos.eventos.map((e, i) => <li key={i}><time dateTime={e.fecha}>{hoy.format(new Date(e.fecha))}</time><span><b>{e.tipo} #{e.id}</b> · {e.detalle}</span></li>)}</ol> : null}
      </div>
    </>
  );
}
