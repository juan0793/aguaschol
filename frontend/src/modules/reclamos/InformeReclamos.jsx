import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "./FiltroFecha";
import { resumirReclamos, unDecimal } from "./reclamosMesa";
import { modoFecha, plural, textoError, tituloPeriodo } from "./reclamosFormato";

export const PARTES = [["barrios", "Barrios con más reclamos"], ["personas", "Personas que más reclaman"], ["motivos", "Por qué reclaman"], ["tecnicos", "Por técnico"], ["lista", "Lista de reclamos"]];
const VISIBLES = 10;

// Reportes de un día, un mes o un año, según cuándo entró el reclamo. Se leen aquí mismo y se
// imprimen con la vista previa de siempre.
export default function InformeReclamos({ apiFetch, primero, hoy, impresoPor, onVolver }) {
  const [fecha, setFecha] = useState(hoy.slice(0, 7));
  const [partes, setPartes] = useState({ barrios: true, personas: true, motivos: true, tecnicos: true, lista: false });
  const [leido, setLeido] = useState(null); // { fecha, lista, resumen }
  const [error, setError] = useState("");
  const [paso, setPaso] = useState("");
  const [intento, setIntento] = useState(0);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  useEffect(() => {
    let vigente = true;
    setError("");
    import("./reclamosReporte").then(({ leerTodos }) => leerTodos(api.current, { estado: "TODOS", fecha })).then((lista) => {
      if (vigente) setLeido({ fecha, lista, resumen: resumirReclamos(lista) });
    }).catch((reason) => { if (vigente) setError(textoError(reason, "Sin conexión: el reporte necesita señal.")); });
    return () => { vigente = false; };
  }, [fecha, intento]);

  const periodo = fecha ? tituloPeriodo(fecha, modoFecha(fecha)).replace(" · ", ", ") : "Todas las fechas";
  const listo = leido?.fecha === fecha;
  const resumen = leido?.resumen;
  const elegidas = PARTES.filter(([llave]) => partes[llave]);
  const sacar = async (modo) => {
    setPaso("Preparando…");
    try {
      const { generarInformeReclamos } = await import("./reclamosReporte");
      await generarInformeReclamos({ lista: leido.lista, resumen, partes, periodo, impresoPor, modo });
    } catch (reason) { setError(textoError(reason, "Sin conexión: la hoja necesita señal la primera vez.")); }
    setPaso("");
  };
  return <>
    <header className="rcm-cabeza is-informe">
      <div><h1 id="rc-titulo">Reportes de reclamos</h1><p>{periodo[0].toUpperCase() + periodo.slice(1)}, según el día en que entraron</p></div>
      <div className="rcm-cabeza-acciones"><button type="button" className="rc-boton" onClick={onVolver}><Icon name="arrowLeft" />Volver a los reclamos</button></div>
    </header>
    <div className="rcm-informe">
      <section className="rcm-informe-opciones" aria-label="Opciones del reporte">
        <h2>¿De cuándo?</h2>
        <FiltroFecha valor={fecha} primero={primero} onCambiar={setFecha} />
        <h2>¿Qué incluir?</h2>
        {PARTES.map(([llave, rotulo]) => <label key={llave}><input type="checkbox" checked={partes[llave]} onChange={() => setPartes({ ...partes, [llave]: !partes[llave] })} />{rotulo}</label>)}
        <button type="button" className="rc-boton is-primario" disabled={!listo || !leido.lista.length || !elegidas.length || Boolean(paso)} onClick={() => sacar("imprimir")}><Icon name="print" />{paso || "Imprimir"}</button>
        <button type="button" className="rc-boton" disabled={!listo || !leido.lista.length || !elegidas.length || Boolean(paso)} onClick={() => sacar("pdf")}><Icon name="download" />Guardar PDF</button>
      </section>
      <div className={`rcm-informe-hoja${listo ? "" : " is-vieja"}`} aria-busy={!listo && !error}>
        {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={() => setIntento(intento + 1)}>Reintentar</button></p> : null}
        {!resumen && !error ? <p className="rc-nota">Sumando los reclamos…</p> : null}
        {resumen ? <>
          <p className="rcm-informe-frase">{resumen.frase}</p>
          <dl className="rcm-informe-cifras">
            {[[resumen.total, "entraron"], [resumen.archivados, "ya se archivaron"], [resumen.abiertos, "siguen abiertos"], [unDecimal(resumen.dias_promedio), "días en promedio para resolver"]].map(([valor, rotulo]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}
          </dl>
          {resumen.total ? <>
            {partes.barrios ? <Barras titulo="Barrios con más reclamos" filas={resumen.barrios} varios="barrios" /> : null}
            {partes.personas ? <section><h2>Personas que más reclaman</h2>{resumen.personas.length ? <Tabla columnas={["Abonado", "Clave", "Barrio", "Reclamos"]} filas={resumen.personas.map((persona) => [persona.abonado ? `${persona.nombre}, ab. ${persona.abonado}` : persona.nombre, persona.clave || "–", persona.barrio || "–", persona.total])} varios="personas" /> : <p className="rc-nota">Nadie reclamó más de una vez en estas fechas.</p>}</section> : null}
            {partes.motivos ? <Barras titulo="Por qué reclaman" filas={resumen.motivos} varios="motivos" /> : null}
            {partes.tecnicos ? <section><h2>Por técnico</h2><Tabla columnas={["Técnico", "Sin respuesta", "Respondidos", "Archivados", "Total"]} filas={resumen.tecnicos.map((fila) => [fila.nombre, fila.sin_respuesta || "–", fila.respondidos || "–", fila.archivados || "–", fila.total])} varios="técnicos" /></section> : null}
            {partes.lista ? <p className="rc-nota">La lista de {plural(resumen.total, "reclamo", "reclamos")} sale completa en la hoja.</p> : null}
          </> : null}
        </> : null}
      </div>
    </div>
  </>;
}

function Barras({ titulo, filas, varios }) {
  const mayor = Math.max(1, ...filas.map((fila) => fila.total));
  return <section><h2>{titulo}</h2>
    <ul className="rcm-barras">{filas.slice(0, VISIBLES).map((fila) => <li key={fila.nombre}><span>{fila.nombre}</span><i aria-hidden="true"><b style={{ "--escala": fila.total / mayor }} /></i><strong>{fila.total}</strong></li>)}</ul>
    {filas.length > VISIBLES ? <p className="rc-nota">Se ven {VISIBLES} de {filas.length} {varios}. En la hoja salen todos.</p> : null}
  </section>;
}

function Tabla({ columnas, filas, varios }) {
  return <><div className="rcm-tabla"><table><thead><tr>{columnas.map((columna) => <th key={columna} scope="col">{columna}</th>)}</tr></thead>
    <tbody>{filas.slice(0, VISIBLES).map((fila, n) => <tr key={n}>{fila.map((celda, columna) => <td key={columna}>{celda}</td>)}</tr>)}</tbody></table></div>
    {filas.length > VISIBLES ? <p className="rc-nota">Se ven {VISIBLES} de {filas.length} {varios}. En la hoja salen todos.</p> : null}</>;
}
