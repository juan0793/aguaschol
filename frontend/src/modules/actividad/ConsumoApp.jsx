import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { DEPARTAMENTOS, MEDIDAS, avisoConsulta, cambio, departamentoDe, nombrePantalla, pantallasConsumo, porciento, resumenConsumo, textoNumero } from "./consumoDatos";
import { columnasDe, mayorColumna, repartir } from "./jornadas";
import TableroPersonas from "./TableroPersonas";

// Cuánto usa la aplicación cada persona y departamento, y qué pantallas y consultas pesan más:
// ahí es donde se puede ahorrar. Consulta una vez al abrir y al tocar Actualizar; nunca sola.
const VISIBLES = 8;
const fechaLarga = (dia) => new Date(`${dia}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "long", year: "numeric" });
const ANTES = { hoy: "ayer a esta hora", "7d": "los 7 días anteriores", "30d": "los 30 días anteriores" };

function Lista({ titulo, nota, filas, children }) {
  const [todas, setTodas] = useState(false);
  return <section className="ta-lista" aria-label={titulo}>
    <header><h2>{titulo}</h2><p>{nota}</p></header>
    {filas.length ? <ol>{(todas ? filas : filas.slice(0, VISIBLES)).map(children)}</ol> : <p className="ta-empty">Sin datos en este periodo.</p>}
    {filas.length > VISIBLES ? <button type="button" className="ta-mas" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? "Ver menos" : `Ver las ${filas.length}`}<Icon name="chevronDown" /></button> : null}
  </section>;
}

export default function ConsumoApp({ apiFetch, desde, hasta, periodo, recarga, onCargando, copia, onDia }) {
  const [medida, setMedida] = useState("bytes");
  const [filtro, setFiltro] = useState({ depto: "", persona: "" });
  const [data, setData] = useState(copia.current.data || null);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const turno = useRef(0);
  const [loading, setLoading] = useState(false);

  // Volver del registro sin cambiar de fechas no pide nada: se usa lo que ya se había traído.
  useEffect(() => {
    const clave = `${desde}|${hasta}|${recarga}|${intento}`;
    const mio = ++turno.current;
    setError("");
    if (copia.current.clave === clave) { setData(copia.current.data); setLoading(false); return; }
    setLoading(true);
    (async () => {
      try {
        const response = await apiFetch(`/admin/team-activity/consumo?desde=${desde}&hasta=${hasta}`);
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || "No se pudo cargar el consumo.");
        if (mio !== turno.current) return;
        copia.current = { clave, data: body };
        setData(body);
      } catch (reason) { if (mio === turno.current) setError(reason.message); } finally { if (mio === turno.current) setLoading(false); }
    })();
  }, [apiFetch, copia, desde, hasta, intento, recarga]);
  useEffect(() => { onCargando(loading); }, [loading, onCargando]);

  const { texto, frase, ayuda } = MEDIDAS[medida];
  const resumen = useMemo(() => resumenConsumo(data || {}, medida), [data, medida]);
  const pantallas = useMemo(() => pantallasConsumo(data?.pantallas, medida, filtro), [data, medida, filtro]);
  const consultas = useMemo(() => [...(data?.consultas || [])].sort((a, b) => b[medida] - a[medida]), [data, medida]);
  const columnas = useMemo(() => (data ? columnasDe(data) : []), [data]);
  const filas = useMemo(() => {
    const reparto = repartir(data?.celdas || [], columnas, { filaDe: (fila) => `${departamentoDe(fila)}|${fila.id}`, parteDe: departamentoDe, valorDe: (fila) => fila[medida] });
    // "Sin persona" siempre al final: no es alguien a quien preguntarle.
    return resumen.departamentos.flatMap((depto) => depto.personas.map((persona) => ({ ...persona, depto, reparto: reparto.get(persona.llave) })))
      .filter((fila) => fila.reparto).sort((a, b) => Boolean(b.id) - Boolean(a.id) || b[medida] - a[medida]);
  }, [columnas, data, medida, resumen]);

  const total = resumen.total[medida];
  const mayor = resumen.orden.find(({ clave }) => clave !== "nadie");
  const quien = filas.find(({ id }) => id);
  const elegirDepto = (clave) => setFiltro((actual) => ({ persona: "", depto: actual.depto === clave && !actual.persona ? "" : clave }));
  const elegirPersona = (llave) => setFiltro((actual) => (actual.persona === llave ? { depto: "", persona: "" } : { depto: llave.split("|")[0], persona: llave }));
  const elegida = filas.find(({ llave }) => llave === filtro.persona);
  const viendo = elegida?.nombre || resumen.departamentos.find(({ clave }) => clave === filtro.depto)?.nombre;
  const maxPantalla = pantallas[0]?.[medida] || 1;
  const maxConsulta = consultas[0]?.[medida] || 1;
  const porMejorar = (fila) => avisoConsulta(fila, resumen.total.peticiones);
  const reintentar = error ? <p className="ta-error" role="alert">{error} <button type="button" onClick={() => setIntento((n) => n + 1)}>Reintentar</button></p> : null;

  if (!data) return reintentar || <div className="ta-espera" aria-label="Cargando">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div>;
  if (!total) return <>{reintentar}<p className="ta-empty">{data.inicio ? `No hay consumo medido en estas fechas. Se mide desde el ${fechaLarga(data.inicio)}.` : "La medición acaba de empezar. En unos minutos se verá aquí quién usa más la aplicación."}</p></>;

  return <div className={loading ? "ta-cuerpo is-loading" : "ta-cuerpo"} aria-busy={loading}>
    {reintentar}
    <div className="ta-medidas" role="group" aria-label="Medida">
      {Object.entries(MEDIDAS).map(([clave, item]) => {
        const contra = cambio(resumen.total[clave], data.previo?.[clave]);
        return <button type="button" key={clave} aria-pressed={medida === clave} onClick={() => setMedida(clave)}><span>{item.nombre}</span><strong>{item.texto(resumen.total[clave])}</strong>{contra ? <small>{contra.texto} {ANTES[periodo] || "el periodo anterior"}</small> : null}</button>;
      })}
    </div>

    <section className="ta-deptos" aria-label="Por departamento">
      <p className="ta-respuesta">{mayor ? <><b>{mayor.nombre}</b> usa el {porciento(mayor[medida], total)} {frase}{quien ? <>; quien más usa es <b>{quien.nombre}</b>, con el {porciento(quien[medida], total)}</> : null}.</> : null}</p>
      <p>{ayuda}</p>
      <div className="ta-parte" aria-hidden="true">{resumen.departamentos.filter((depto) => depto[medida]).map((depto) => <i key={depto.clave} className={filtro.depto && filtro.depto !== depto.clave ? "is-off" : undefined} style={{ flexGrow: depto[medida], background: depto.color }} />)}</div>
      <div className="ta-leyenda" role="group" aria-label="Filtrar por departamento">
        {resumen.departamentos.map((depto) => <button type="button" key={depto.clave} aria-pressed={filtro.depto === depto.clave} onClick={() => elegirDepto(depto.clave)}><i style={{ background: depto.color }} /><span>{depto.nombre}</span><b>{porciento(depto[medida], total)}</b><small>{texto(depto[medida])}</small></button>)}
      </div>
    </section>

    <TableroPersonas clase="is-medida" titulo="Quién y cuándo" nota={data.por === "hora" ? "De quien más usa a quien menos. Toca un nombre para ver sus pantallas." : "De quien más usa a quien menos. Toca un nombre para ver sus pantallas, o un día para verlo por horas."}
      columnas={columnas} partes={DEPARTAMENTOS} maximo={mayorColumna(filas.map(({ reparto }) => reparto))} texto={texto}
      cifras={[{ titulo: MEDIDAS[medida].corto }, { titulo: "Parte", clase: "is-hoy-cifra" }]}
      filas={filas.map((fila) => ({ ...fila, detalle: fila.id ? fila.depto.nombre : "Sin sesión iniciada", activa: fila.llave === filtro.persona,
        apagada: Boolean(filtro.persona ? fila.llave !== filtro.persona : filtro.depto && fila.depto.clave !== filtro.depto), cifras: [texto(fila[medida]), porciento(fila[medida], total)] }))}
      tituloColumna={(columna, n) => `${columna.titulo}: ${texto(n)}. Ver por horas`} onColumna={data.por === "hora" || columnas[0]?.semana ? null : ({ clave }) => onDia(clave)}
      onFila={({ llave }) => elegirPersona(llave)} onCelda={({ llave }) => elegirPersona(llave)} />

    <div className="ta-listas">
      <Lista titulo="Pantallas más usadas" nota={viendo ? <>Solo <b>{viendo}</b>. <button type="button" onClick={() => setFiltro({ depto: "", persona: "" })}>Ver a todos</button></> : "Dónde se va el consumo, con el color de cada departamento."} filas={pantallas}>
        {(fila) => <li key={fila.pantalla}>
          <span className="ta-lista-nombre">{fila.nombre}</span><b>{texto(fila[medida])}</b><small>{porciento(fila[medida], filtro.persona ? elegida?.[medida] : filtro.depto ? resumen.departamentos.find(({ clave }) => clave === filtro.depto)?.[medida] : total)}</small>
          <span className="ta-pista" aria-hidden="true"><span style={{ width: `${(fila[medida] / maxPantalla) * 100}%` }}>{DEPARTAMENTOS.filter(({ clave }) => fila.partes.get(clave)).map(({ clave, color }) => <i key={clave} style={{ flexGrow: fila.partes.get(clave), background: color }} />)}</span></span>
        </li>}
      </Lista>
      <Lista titulo="Consultas que más pesan" nota={`De toda la aplicación${viendo ? ", no solo de lo elegido" : ""}.${consultas.some(porMejorar) ? " Lo marcado es lo primero que conviene mejorar." : ""}`} filas={consultas}>
        {(fila) => {
          const [metodo, ruta] = fila.consulta.split(" ");
          const aviso = porMejorar(fila);
          return <li key={fila.consulta}>
            <span className="ta-lista-nombre">{nombrePantalla(fila.pantalla)}<code>{metodo === "GET" ? "" : `${metodo} `}{ruta}</code></span><b>{texto(fila[medida])}</b><small>{textoNumero(fila.peticiones)} {fila.peticiones === 1 ? "vez" : "veces"}</small>
            <span className="ta-pista" aria-hidden="true"><span className="is-neutra" style={{ width: `${(fila[medida] / maxConsulta) * 100}%` }} /></span>
            {aviso ? <em>{aviso}</em> : null}
          </li>;
        }}
      </Lista>
    </div>
    <p className="ta-pie">Se mide desde el {fechaLarga(data.inicio)}. Se guardan totales de los últimos {data.dias_guardados} días; nunca lo que alguien buscó o escribió. No cuenta lo que pesa abrir la aplicación la primera vez.</p>
  </div>;
}
