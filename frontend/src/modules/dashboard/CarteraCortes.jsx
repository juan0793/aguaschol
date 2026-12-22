import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AccionesFicha from "./AccionesFicha";
import { Icon } from "../../components/Icon";
import { compararGrupos, corteInicial, grupo, limiteAtipico, servicios, tiposGrafica, escalaGrafica, serieGrafica } from "./cortes";
import { serieConSaldo } from "./areasDatos.js";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "./cortes.css";
import { cargarCortes } from "./cacheCortes.js";
import FichaAbonado from "./FichaAbonado";

const formatos = new Map();
const numero = (n, dec = 0) => {
  if (n == null) return "—";
  if (!formatos.has(dec)) formatos.set(dec,new Intl.NumberFormat("en-US",{minimumFractionDigits:dec,maximumFractionDigits:dec}));
  return formatos.get(dec).format(n);
};
const dinero = n => n == null ? "—" : numero(n/100, 2);
const signo = n => n > 0 ? "+" : "";
const millones = n => numero(n/1e8,1);
const variacion = (a,b) => b == null ? "—" : signo(a-b) + numero(a-b);
const dia = c => c?.etiqueta || fechaCorta(c?.fecha) || "Actual";
const formatoFecha = {day:"numeric",month:"short",timeZone:"America/Tegucigalpa"};
const corto = new Intl.DateTimeFormat("es-HN",formatoFecha);
const largo = new Intl.DateTimeFormat("es-HN",{...formatoFecha,year:"numeric"});
function fechaCorta(iso) { return iso ? corto.format(new Date(iso)).replace(".","") : ""; }
const fechaFiltro = c => c.etiqueta || (c.fecha ? largo.format(new Date(c.fecha)) : c.codigo || "Actual");
// El corte que se carga primero, antes de conocer los lotes, trae la fecha de carga
// del padrón y no la del corte: por eso solo se nombra "corte" si tiene código.
const nombreCorte = c => c?.codigo && c.fecha ? "Corte del "+dia(c) : "Padrón vigente";
const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();

function useCortes(model) {
  const fetcher = useRef(model.fetchCorte);
  fetcher.current = model.fetchCorte;
  const local = useRef({});
  const cache = model.cacheCortes || local.current;
  const [estado, setEstado] = useState(() => cache.estado || {});
  const fecha = model.padronTotals.updatedAt;
  const manual = useRef(false);
  useEffect(() => {
    if (!fetcher.current) return;
    const forzar = manual.current && !model.manualRefreshing;
    manual.current = model.manualRefreshing;
    cargarCortes(cache,fecha,fetcher.current,setEstado,forzar);
    return () => { if (cache.observador === setEstado) cache.observador = null; };
  }, [cache,fecha,model.manualRefreshing]);
  return { ...estado, fetcher, recargar:()=>cargarCortes(cache,fecha,fetcher.current,setEstado,true),
    lista:estado.lista || [{ codigo:"", fecha, datos:corteInicial(model) }] };
}
const Grafica = memo(function Grafica({ serie, seleccionar, tipo, cargando }) {
  const puntos = serieGrafica(serie, tipo);
  const valores = puntos.map(p=>p.valor).filter(Number.isFinite);
  const linea = tipo === "linea", cambio = tipo === "cambio";
  if (serie.length < 2 || !valores.length) return <p className="ct-empty">
    {cambio ? "Se necesitan dos cortes consecutivos con saldo para calcular la variación." : "Se necesitan cortes con datos para mostrar la evolución."}
  </p>;
  const { base, paso, tramos, amplitud } = escalaGrafica(valores,tipo);
  const x = i => linea ? 100*i/(puntos.length-1) : 100*(i+.5)/puntos.length;
  const y = n => 100-(n-base)*100/(tramos*paso);
  const divisor = amplitud >= 1e8 ? 1e8 : amplitud >= 1e5 ? 1e5 : 100;
  const dec = [0,1,2,3,4,5,6,7,8].find(n=>Number.isInteger(paso*10**n/divisor)) ?? 8;
  const salto = Math.ceil(puntos.length/7);
  const ausentes = puntos.filter(p=>p.valor == null);
  const unidad = divisor===1e8 ? "Millones de L" : divisor===1e5 ? "Miles de L" : "Lempiras";
  return <>
    <figure className="ct-chart" aria-label={cambio ? "Variación entre cortes consecutivos" : "Evolución de la cartera"}>
      <figcaption>{cambio ? "Cambio entre cortes · " : ""}{unidad}</figcaption>
      {Array.from({length:tramos+1},(_,i)=>(
        <div key={i} className={"ct-guide"+(base+i*paso===0 ? " ct-origin":"")} style={{bottom:i*100/tramos+"%"}}>
          <span>{numero((base+i*paso)/divisor,dec)}</span>
        </div>
      ))}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {linea && puntos.map(({valor},i)=> i && valor!=null && puntos[i-1].valor!=null ?
          <line key={i} x1={x(i-1)} x2={x(i)} y1={y(puntos[i-1].valor)} y2={y(valor)} vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2"/> : null)}
      </svg>
      {puntos.map(({valor,corte,desde},i)=>{
        const etiqueta = (desde ? dia(desde)+" → " : "")+dia(corte)+" · "+(valor==null ? "Sin dato" : (cambio?signo(valor):"")+"L "+dinero(valor));
        const posicion = valor==null ? 50 : y(valor);
        const estilo = linea ? {top:posicion+"%"} : {
          top:Math.min(posicion,y(0))+"%", height:Math.abs(posicion-y(0))+"%",
          background:cambio && valor ? (valor>0?"#b5412c":"#12806e") : "#1265ad"
        };
        return <div className="ct-tick" key={corte.codigo} style={{left:x(i)+"%", "--ancho-barra":65/puntos.length+"cqw"}}>
          {valor==null ? <span className="ct-missing" title={etiqueta}>—</span> :
            <button type="button" className={linea?"":"ct-bar"} style={estilo} onClick={()=>seleccionar(corte.codigo)} aria-label={etiqueta}>
              <span style={x(i)<30 ? {left:0,transform:"none"} : x(i)>70 ? {left:"auto",right:0,transform:"none"} : undefined}>{etiqueta}</span>
            </button>}
          {(i===puntos.length-1 || (i%salto===0 && puntos.length-1-i>=salto)) && <small>{fechaCorta(corte.fecha)}</small>}
        </div>;
      })}
    </figure>
    {!cargando && ausentes.length>0 && <p className="ct-gap-note">{cambio?"Sin comparación":"Sin dato"} · {ausentes.map(p=>dia(p.corte)).join(", ")}</p>}
  </>;
});

function useDetalle(fetcher, params) {
  const [estado,setEstado] = useState({});
  const clave = params && JSON.stringify(params);
  useEffect(()=>{
    if (!clave || !fetcher.current) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async ()=>{
      try {
        const data = await fetcher.current(JSON.parse(clave),ctrl.signal);
        if (!ctrl.signal.aborted) setEstado({clave,...data});
      } catch { if (!ctrl.signal.aborted) setEstado({clave,error:true}); }
    },200);
    return ()=>{ clearTimeout(timer); ctrl.abort(); };
  },[clave,fetcher]);
  return estado.clave===clave ? estado : { cargando:true };
}

const filtros = { "":"Todos", mora:"En mora", alta:"Mora alta", dia:"Al día", reincidente:"Reincidentes" };
const Desglose = memo(function Desglose({ cortes, lista, cargando, error, actual, anterior, barrio, seleccionarBarrio, vista, cambiar, fetcher }) {
  const { tab, filtro, servicio, buscar, pagina } = vista;
  const cuenta = tab==="abonado";
  const porServicio = tab==="servicio";
  const [seleccion, abrir] = useState(null);
  const [marcados, setMarcados] = useState(()=>new Map());
  const detalle = useDetalle(fetcher, cuenta && !cargando && { detalle:1, codigo:actual.codigo, anterior:anterior?.codigo || "",
    disponibles:lista.filter(c=>c.datos).map(c=>c.codigo).join(","), barrio, servicio, filtro, buscar, pagina });
  const grupos = useMemo(()=>cuenta ? [] : compararGrupos(actual.datos,anterior?.datos,barrio,porServicio),
    [cuenta,actual,anterior,barrio,porServicio]);
  const limite = porServicio ? Infinity : limiteAtipico(grupos);
  const resultados = grupos.filter(f=>normalizar(f.nombre).includes(normalizar(buscar.trim())));
  const filas = cuenta ? (detalle.filas || []) : resultados.slice(pagina*10,pagina*10+10);
  const ficha = f => {
    const serie = lista.map((c,i) => f.serie[detalle.codigos ? detalle.codigos.indexOf(c.codigo) : i] ?? null);
    return {fila:{...f,serie}, cortes:lista, actual, anterior, incompleto:error};
  };
  const marcar = (items, incluir) => {
    const copia = new Map(marcados);
    for (const item of items) {
      if (incluir) copia.set(item.nombre,ficha(item));
      else copia.delete(item.nombre);
    }
    setMarcados(copia);
  };
  const enPagina = cuenta ? filas.filter(f=>marcados.has(f.nombre)).length : 0;
  const cantidad = cuenta ? detalle.cantidad || 0 : resultados.length;
  const max = Math.max(1,...(cuenta ? filas : grupos).map(f=>f.antes==null || f.total==null ? 0 : Math.abs(f.total-f.antes)));
  const primero = grupos[0];
  const descenso = anterior && actual.datos.global.total < anterior.datos.global.total;
  return <section className="ct-breakdown">
    <h2>Detalle de la mora</h2>
    <p className="ct-ref">{anterior ? "Cambio del "+dia(anterior)+" al "+dia(actual) : nombreCorte(actual)+" · sin corte anterior para comparar"} · {barrio || "todos los barrios"}</p>
    <div className="ct-tabs">
      {["barrio","servicio","abonado"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>cambiar({tab:t})}>Por {t}</button>)}
      <input type="search" value={buscar} aria-label={"Buscar "+tab} placeholder={"Buscar "+tab} onChange={e=>cambiar({...vista,buscar:e.target.value,pagina:0})}/>
    </div>
    {cuenta && <div className="ct-tools">
      <select aria-label="Estado del abonado" value={filtro} onChange={e=>cambiar({...vista,filtro:e.target.value,pagina:0})}>
        {Object.entries(filtros).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
      {servicio && <button onClick={()=>cambiar({...vista,servicio:"",pagina:0})}>{servicios[servicio]} ×</button>}
      <span>Reincidencia en tres cortes consecutivos · en mora → al día → en mora</span>
    </div>}
    {cuenta && marcados.size>0 && <div className="ct-lote">
      <div className="ct-elegidos">
        <strong>{marcados.size} en el PDF</strong>
        {[...marcados.keys()].map(nombre=><button type="button" key={nombre} aria-label={"Quitar abonado "+nombre}
          onClick={()=>marcar([{nombre}],false)}>{nombre} ×</button>)}
        <button type="button" onClick={()=>setMarcados(new Map())}>Limpiar selección</button>
      </div>
      <div className="ct-exportar"><AccionesFicha datos={[...marcados.values()]}/></div>
    </div>}
    {porServicio && <p>Saldo completo de las cuentas con cada servicio activo. Una cuenta puede aparecer en varios servicios.</p>}
    {!barrio && tab==="barrio" && primero?.cambio>0 && <p>
      {descenso ? "La mora bajó en el padrón, pero subió " : "El mayor aumento fue de "}
      <strong className="ct-red">L {dinero(primero.cambio)}</strong> en <button onClick={()=>seleccionarBarrio(primero.id)}>{primero.nombre}</button>.
    </p>}
    <div className="ct-scroll"><table>
      <thead><tr><th>{cuenta && <input type="checkbox" aria-label="Seleccionar todos los abonados de esta página"
        disabled={!filas.length} checked={enPagina>0 && enPagina===filas.length}
        ref={el=>{if(el) el.indeterminate = enPagina>0 && enPagina<filas.length;}}
        onChange={e=>marcar(filas,e.target.checked)}/>}{cuenta?"Abonado":porServicio?"Servicio":"Barrio o colonia"}</th><th>{cuenta?"Barrio":"Cuentas en mora"}</th>
        <th>{anterior?"Saldo al "+dia(anterior):"Sin comparar"}</th><th>Saldo al {dia(actual)}</th><th>Variación</th><th>Cambio en L ↓</th></tr></thead>
      <tbody>{filas.map(f=>{
        const delta = f.antes==null || f.total==null ? null : f.total-f.antes;
        const serie = cuenta ? [] : cortes.map(c=>grupo(c.datos,porServicio?barrio:f.id,porServicio?f.id:"")?.total);
        const historial = serie.map((n,i)=>dia(cortes[i])+" · "+(n==null?"Sin dato":"L "+dinero(n))).join("    /    ");
        const accion = ()=>{
          if (!cuenta) return porServicio ? cambiar({tab:"abonado",servicio:f.id}) : seleccionarBarrio(f.id);
          abrir(ficha(f));
        };
        return <tr key={f.nombre} className={cuenta && marcados.has(f.nombre) ? "ct-marcado":""} title={cuenta ? "Ver ficha del abonado" : historial} onClick={accion}>
            <td>{cuenta && <input type="checkbox" aria-label={"Seleccionar abonado "+f.nombre}
              checked={marcados.has(f.nombre)} onClick={e=>e.stopPropagation()} onChange={e=>marcar([f],e.target.checked)}/>}
              <button type="button" aria-haspopup={cuenta ? "dialog" : undefined}
              aria-label={cuenta ? "Ver ficha del abonado "+f.nombre : undefined}>{f.nombre}</button>
              {f.reincidente && <small> · Reincidente</small>}
              {delta>limite && <small className="ct-red" title="Aumento superior al tercer cuartil más 1.5 veces el rango intercuartílico"> · Atípico</small>}
            </td>
            <td>{cuenta?f.barrio || "Varios":numero(f.mora)}</td><td>{dinero(f.antes)}</td><td>{dinero(f.total)}</td>
            <td>{delta!=null && f.antes>0?signo(delta)+numero(100*delta/f.antes,1)+" %":"—"}</td>
            <td><div className="ct-change"><span><i style={{width:50*Math.abs(delta)/max+"%",[delta>0?"left":"right"]:"50%",background:delta>0?"#bc4935":"#158274"}}/></span>{signo(delta)}{dinero(delta)} ›</div></td>
          </tr>;
      })}</tbody>
    </table></div>
    {!filas.length && <p>{cuenta && (!fetcher.current || !actual.codigo) ? "Detalle no disponible." : cuenta && detalle.cargando ? "Consultando abonados…" :
      cuenta && detalle.error ? "No se pudieron consultar los abonados." : filtro==="reincidente" && (!cortes[1]?.datos || !cortes[2]?.datos) ? "Se requieren tres cortes consecutivos." : "Sin coincidencias."}</p>}
    {cantidad>0 && <div className="ct-pages">{pagina*10+1}–{pagina*10+filas.length} de {numero(cantidad)}
      <button disabled={!pagina} onClick={()=>cambiar({...vista,pagina:pagina-1})}>Anterior</button>
      <button disabled={(pagina+1)*10>=cantidad} onClick={()=>cambiar({...vista,pagina:pagina+1})}>Siguiente</button>
    </div>}
    {seleccion && <FichaAbonado {...seleccion} cerrar={()=>abrir(null)} />}
  </section>;
});

const inicio = { tab:"barrio", buscar:"", pagina:0, servicio:"", filtro:"" };
export default function CarteraCortes({model, separador, columnas, oculto, alternar, activas, plazos, imprimir}) {
  const { lista, cargando, actualizando, progreso, total, error, recargar, fetcher } = useCortes(model);
  const filtrosPrevios = model.cacheCortes?.filtros;
  const [codigo, setCodigo] = useState(filtrosPrevios?.codigo || "");
  const [comparar, setComparar] = useState(filtrosPrevios?.comparar || "");
  const [zona,setZona] = useState(filtrosPrevios?.zona || "");
  const [cantidad,setCantidad] = useState(filtrosPrevios?.cantidad || 0);
  useEffect(()=>{
    if (model.cacheCortes) model.cacheCortes.filtros = {codigo,comparar,zona,cantidad};
  },[model.cacheCortes,codigo,comparar,zona,cantidad]);
  const [tipo,setTipo] = useState(()=>{
    try {
      const guardado = localStorage.getItem("aguas.cartera.grafica");
      return Object.hasOwn(tiposGrafica,guardado) ? guardado : "linea";
    } catch { return "linea"; }
  });
  const cambiarTipo = evento => {
    const valor = evento.target.value;
    setTipo(valor);
    try { localStorage.setItem("aguas.cartera.grafica",valor); } catch { /* Preferencia solo en esta sesión. */ }
  };
  const [vista,setVista] = useState(inicio);
  const cambiar = useCallback(v => setVista({...inicio,...v}),[]);
  const indice = Math.max(0,lista.findIndex(c=>c.codigo===codigo && c.datos));
  const cortes = useMemo(()=>lista.slice(indice),[lista,indice]);
  const actual = cortes[0];
  const previos = cortes.slice(1).filter(c=>c.datos);
  const anterior = previos.find(c=>c.codigo===comparar) || previos[0];
  const barrios = useMemo(()=>[...new Set(lista.flatMap(c=>c.datos?.barrios.map(b=>b.nombre) || []))].sort((a,b)=>a.localeCompare(b,"es")),[lista]);
  const barrio = barrios.includes(zona) ? zona : "";
  const seleccionarBarrio = useCallback(nombre => { setZona(nombre); cambiar({tab:nombre?"abonado":"barrio"}); },[cambiar]);
  const seleccionar = useCallback(id => { setCodigo(id); setComparar(""); setVista(v=>({...inicio,tab:v.tab})); },[]);
  const resumen = c=>grupo(c?.datos,barrio);
  const hoy = resumen(actual), antes = resumen(anterior);
  const delta = antes && hoy ? hoy.total-antes.total : null;
  const serie = useMemo(()=>serieConSaldo(cortes.slice(0,cantidad || cortes.length).reverse().map(corte=>({corte,valor:grupo(corte.datos,barrio)?.total}))),[cortes,cantidad,barrio]);
  const fotos = model.alertas?.noPhoto ?? model.attention?.find(a=>a.title==="Fichas sin foto")?.count;
  const comparado = anterior ? "comparado con el "+dia(anterior) : cargando ? "cargando el corte anterior…" : "sin corte anterior para comparar";
  const referencia = nombreCorte(actual)+" · "+comparado+" · "+(barrio || "todos los barrios");
  const mostrar = filtro => model.abrirAlertas ? model.abrirAlertas(filtro) : model.navigate("records");
  return <section className="ct" aria-label="Análisis del padrón">
    <div className="ct-tools">
      <label>Corte <select value={actual.codigo} onChange={e=>seleccionar(e.target.value)}>
        {lista.map(c=><option key={c.codigo} disabled={!c.datos} value={c.codigo} title={c.codigo}>{fechaFiltro(c)}</option>)}
      </select></label>
      <label>Comparar con <select disabled={!anterior} value={anterior?.codigo || ""} onChange={e=>{setComparar(e.target.value);cambiar({tab:vista.tab});}}>
        {!anterior && <option value="">Sin corte previo</option>}
        {previos.map(c=><option key={c.codigo} value={c.codigo} title={c.codigo}>{fechaFiltro(c)}</option>)}
      </select></label>
      <label>Barrio <select aria-label="Filtrar el padrón por barrio" value={barrio} onChange={e=>seleccionarBarrio(e.target.value)}>
        <option value="">Todos los barrios</option>
        {barrios.map(b=><option key={b}>{b}</option>)}
      </select></label>
      {cargando && <span role="status">Cargando cortes{total ? ` · ${progreso} de ${total}` : ""}</span>}
      {actualizando && <span role="status">Actualizando cortes…</span>}
      {error && <button onClick={recargar}>Historial incompleto · Reintentar</button>}
      <button className="ct-eye" onClick={alternar} aria-label={oculto?"Mostrar montos":"Ocultar montos"}><Icon name={oculto?"eyeOff":"eye"}/></button>
    </div>
    <div className="dw-grid" style={columnas}>
      <section id="ct-main">
        <div className="ct-heading"><div><h2>Cartera en mora</h2><p className="ct-ref">{referencia}</p></div>
          <div className="ct-grafica-tools">
          <select aria-label="Tipo de gráfica" value={tipo} onChange={cambiarTipo}>
            {Object.entries(tiposGrafica).map(([id,texto])=><option key={id} value={id}>{texto}</option>)}
          </select>
          <select aria-label="Cortes visibles" value={cantidad} onChange={e=>setCantidad(Number(e.target.value))}>
            {[4,8,12].map(n=><option key={n} value={n}>Últimos {n} cortes</option>)}
            <option value={0}>Todos los cortes ({cortes.length})</option>
          </select>
          {imprimir && <>
            <button type="button" className="ct-imprimir" onClick={imprimir.cartera} title="Una hoja con la mora, los servicios y los 15 barrios con más mora"><Icon name="print"/>Cartera</button>
            <button type="button" className="ct-imprimir" onClick={imprimir.barrios} title="Todos los barrios, de mayor a menor mora"><Icon name="print"/>Por barrio</button>
          </>}
          </div>
        </div>
        {oculto ? <p>Montos ocultos</p> : <>
          <div className="ct-value"><strong title={cortes.filter(c=>resumen(c)).map(c=>dia(c)+" · L "+dinero(resumen(c).total)).join("\n")}>{hoy ? "L "+dinero(hoy.total) : "Sin dato"}</strong>
            {delta!=null && <span className={delta>0?"ct-red":delta<0?"ct-green":""} title={"L "+dinero(Math.abs(delta))}>
              {delta>0?"↑":delta<0?"↓":"="} L {Math.abs(delta)>=1e8 ? millones(Math.abs(delta))+" M" : dinero(Math.abs(delta))} desde el {dia(anterior)}
            </span>}
          </div>
          <Grafica tipo={tipo} serie={serie} seleccionar={seleccionar} cargando={cargando}/>
          <div className="ct-money">{[["capital","Capital"],["intereses","Intereses"]].map(([k,label])=>
            <span key={k} title={cortes.filter(c=>resumen(c)).map(c=>dia(c)+" · L "+dinero(resumen(c)[k])).join("\n")}>{label} <strong>{hoy ? "L "+dinero(hoy[k]) : "Sin dato"}</strong></span>)}</div>
        </>}
      </section>
      {separador}
      <aside>
        <h2>Cuentas del padrón</h2>
        <p className="ct-ref">{referencia}</p>
        <table><thead><tr><th>Estado</th><th>{dia(actual)}</th><th>{anterior ? "Cambio desde el "+dia(anterior) : "Cambio"}</th></tr></thead>
        <tbody>{[["Total","",s=>s.cuentas],["Al día","dia",s=>s.cuentas-s.mora],["En mora","mora",s=>s.mora],["Mora alta","alta",s=>s.alta]].map(([nombre,filtro,leer])=>
          <tr key={nombre} onClick={()=>cambiar({tab:"abonado",filtro})} title={cortes.filter(c=>resumen(c)).map(c=>dia(c)+" · "+numero(leer(resumen(c)))).join("\n")}>
            <td><button disabled={oculto}>{nombre}</button></td><td>{hoy ? numero(leer(hoy)) : "—"}</td><td>{hoy && antes?variacion(leer(hoy),leer(antes)):"—"}</td>
          </tr>)}</tbody>
        </table>
        {!model.hideDeadlines && <>
          <h2>Seguimiento de fichas</h2>
          <p className="ct-ref">Hoy, todas las zonas. No depende del corte ni del barrio</p>
          <button className="ct-link" onClick={()=>model.navigate("records")}>Activas <span>{numero(activas)}　›</span></button>
          {plazos.map((p,i)=>p.value>0 && <button className="ct-link" key={p.key} onClick={()=>mostrar(["critical","today","upcoming"][i])}>{p.label}<span className={i?"":"ct-red"}>{numero(p.value)}　›</span></button>)}
          {fotos!=null && <button className="ct-link" onClick={()=>mostrar("no-photo")}>Sin fotografía <span>{numero(fotos)}　›</span></button>}
        </>}
      </aside>
    </div>
    {!oculto && <Desglose key={[actual.codigo,anterior?.codigo,vista.tab,model.padronTotals.updatedAt].join("|")} {...{cortes,lista,cargando,error,actual,anterior,barrio,seleccionarBarrio,vista,cambiar,fetcher}}/>}
  </section>;
}
