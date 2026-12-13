import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { fechaCorta } from "./LotesCambios";
import { compararGrupos, corteInicial, grupo, limiteAtipico, servicios, tiposGrafica, escalaGrafica, serieGrafica } from "./cortes";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "./cortes.css";
import FichaAbonado from "./FichaAbonado";

const numero = (n, dec = 0) => n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const dinero = n => n == null ? "—" : numero(n/100, 2);
const signo = n => n > 0 ? "+" : "";
const millones = n => numero(n/1e8,1);
const variacion = (a,b) => b == null ? "—" : signo(a-b) + numero(a-b);
const dia = c => c?.etiqueta || fechaCorta(c?.fecha) || "Actual";
const fechaFiltro = c => c.etiqueta || (c.fecha ? new Date(c.fecha).toLocaleDateString("es-HN", {
  day:"numeric", month:"short", year:"numeric", timeZone:"America/Tegucigalpa"
}) : c.codigo || "Actual");
const normalizar = s => s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();

function useCortes(model) {
  const fetcher = useRef(model.fetchCorte);
  fetcher.current = model.fetchCorte;
  const [estado, setEstado] = useState({});
  const [intento, reintentar] = useState(0);
  const fecha = model.padronTotals.updatedAt;
  useEffect(() => {
    if (!fetcher.current) return;
    const ctrl = new AbortController();
    const { signal } = ctrl;
    async function cargar() {
      setEstado({ cargando:true });
      const { lotes, resumen, incompleto } = await fetcher.current({},signal);
      if (!lotes?.length || !resumen) throw new Error("Corte no disponible");
      const lista = lotes.map((l,i) => {
        const mismaFecha = lotes.filter(c => fechaFiltro(c) === fechaFiltro(l));
        const etiqueta = mismaFecha.length > 1 ? fechaFiltro(l)+" · "+new Date(l.fecha).toLocaleTimeString("es-HN", {
          hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false, timeZone:"America/Tegucigalpa"
        }) : undefined;
        return { ...l, etiqueta, datos: i ? null : resumen };
      });
      // El corte actual se puede consultar mientras llegan las copias históricas.
      let error = Boolean(incompleto);
      for (let i=1; i<lista.length; i++) {
        if (signal.aborted) return;
        setEstado({ lista:[...lista], cargando:true });
        try {
          const respuesta = await fetcher.current({ codigo:lista[i].codigo },signal);
          lista[i] = { ...lista[i], datos:respuesta.resumen };
          if (!respuesta.resumen) error = true;
        } catch { error = true; }
      }
      if (!signal.aborted) setEstado({ lista, error });
    }
    cargar().catch(() => { if (!signal.aborted) setEstado({error:true}); });
    return () => ctrl.abort();
  }, [fecha,intento]);
  return { ...estado, fetcher, recargar:()=>reintentar(n=>n+1),
    lista:estado.lista || [{ codigo:"", fecha, datos:corteInicial(model) }] };
}

function Grafica({ serie, seleccionar, tipo, cargando }) {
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
}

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
function Desglose({ cortes, lista, cargando, error, actual, anterior, barrio, seleccionarBarrio, vista, cambiar, fetcher }) {
  const { tab, filtro, servicio, buscar, pagina } = vista;
  const cuenta = tab==="abonado";
  const porServicio = tab==="servicio";
  const [seleccion, abrir] = useState(null);
  const detalle = useDetalle(fetcher, cuenta && !cargando && { detalle:1, codigo:actual.codigo, anterior:anterior?.codigo || "",
    disponibles:lista.filter(c=>c.datos).map(c=>c.codigo).join(","), barrio, servicio, filtro, buscar, pagina });
  const grupos = cuenta ? [] : compararGrupos(actual.datos,anterior?.datos,barrio,porServicio);
  const limite = porServicio ? Infinity : limiteAtipico(grupos);
  const resultados = grupos.filter(f=>normalizar(f.nombre).includes(normalizar(buscar.trim())));
  const filas = cuenta ? (detalle.filas || []) : resultados.slice(pagina*10,pagina*10+10);
  const cantidad = cuenta ? detalle.cantidad || 0 : resultados.length;
  const max = Math.max(1,...(cuenta ? filas : grupos).map(f=>f.antes==null || f.total==null ? 0 : Math.abs(f.total-f.antes)));
  const primero = grupos[0];
  const descenso = anterior && actual.datos.global.total < anterior.datos.global.total;
  return <section className="ct-breakdown">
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
    {porServicio && <p>Saldo completo de las cuentas con cada servicio activo. Una cuenta puede aparecer en varios servicios.</p>}
    {!barrio && tab==="barrio" && primero?.cambio>0 && <p>
      {descenso ? "La mora bajó en el padrón, pero subió " : "El mayor aumento fue de "}
      <strong className="ct-red">L {dinero(primero.cambio)}</strong> en <button onClick={()=>seleccionarBarrio(primero.id)}>{primero.nombre}</button>.
    </p>}
    <div className="ct-scroll"><table>
      <thead><tr><th>{cuenta?"Abonado":porServicio?"Servicio":"Barrio o colonia"}</th><th>{cuenta?"Barrio":"En mora"}</th>
        <th>{anterior?"Saldo al "+dia(anterior):"Sin comparar"}</th><th>Saldo al {dia(actual)}</th><th>Variación</th><th>Cambio en L ↓</th></tr></thead>
      <tbody>{filas.map(f=>{
        const delta = f.antes==null || f.total==null ? null : f.total-f.antes;
        const serie = cuenta ? [] : cortes.map(c=>grupo(c.datos,porServicio?barrio:f.id,porServicio?f.id:"")?.total);
        const historial = serie.map((n,i)=>dia(cortes[i])+" · "+(n==null?"Sin dato":"L "+dinero(n))).join("    /    ");
        const accion = ()=>{
          if (!cuenta) return porServicio ? cambiar({tab:"abonado",servicio:f.id}) : seleccionarBarrio(f.id);
          const saldos = lista.map((c,i) => f.serie[detalle.codigos ? detalle.codigos.indexOf(c.codigo) : i] ?? null);
          abrir({fila:{...f,serie:saldos}, cortes:lista, actual, anterior, incompleto:error});
        };
        return <tr key={f.nombre} title={cuenta ? "Ver ficha del abonado" : historial} onClick={accion}>
            <td><button type="button" aria-haspopup={cuenta ? "dialog" : undefined}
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
}

const inicio = { tab:"barrio", buscar:"", pagina:0, servicio:"", filtro:"" };
export default function CarteraCortes({model, separador, columnas, oculto, alternar, activas, plazos}) {
  const { lista, cargando, error, recargar, fetcher } = useCortes(model);
  const [codigo, setCodigo] = useState("");
  const [comparar, setComparar] = useState("");
  const [zona,setZona] = useState("");
  const [cantidad,setCantidad] = useState(0);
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
  const cambiar = v => setVista({...inicio,...v});
  const indice = Math.max(0,lista.findIndex(c=>c.codigo===codigo && c.datos));
  const cortes = lista.slice(indice);
  const actual = cortes[0];
  const previos = cortes.slice(1).filter(c=>c.datos);
  const anterior = previos.find(c=>c.codigo===comparar) || previos[0];
  const barrios = [...new Set(lista.flatMap(c=>c.datos?.barrios.map(b=>b.nombre) || []))].sort((a,b)=>a.localeCompare(b,"es"));
  const barrio = barrios.includes(zona) ? zona : "";
  const seleccionarBarrio = nombre => { setZona(nombre); cambiar({tab:nombre?"abonado":"barrio"}); };
  const seleccionar = id => { setCodigo(id); setComparar(""); cambiar({tab:vista.tab}); };
  const resumen = c=>grupo(c?.datos,barrio);
  const hoy = resumen(actual), antes = resumen(anterior);
  const delta = antes && hoy ? hoy.total-antes.total : null;
  const serie = cortes.slice(0,cantidad || cortes.length).reverse().map(corte=>({corte,valor:resumen(corte)?.total}));
  const fotos = model.alertas?.noPhoto ?? model.attention?.find(a=>a.title==="Fichas sin foto")?.count;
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
      <select aria-label="Filtrar el padrón por barrio" value={barrio} onChange={e=>seleccionarBarrio(e.target.value)}>
        <option value="">Todos los barrios</option>
        {barrios.map(b=><option key={b}>{b}</option>)}
      </select>
      {cargando && <span role="status">Cargando cortes · {lista.filter(c=>c.datos).length} de {lista.length}</span>}
      {error && <button onClick={recargar}>Historial incompleto · Reintentar</button>}
      <button className="ct-eye" onClick={alternar} aria-label={oculto?"Mostrar montos":"Ocultar montos"}><Icon name={oculto?"eyeOff":"eye"}/></button>
    </div>
    <div className="dw-grid" style={columnas}>
      <section id="ct-main">
        <div className="ct-heading"><h2>Cartera en mora</h2>
          <div className="ct-grafica-tools">
          <select aria-label="Tipo de gráfica" value={tipo} onChange={cambiarTipo}>
            {Object.entries(tiposGrafica).map(([id,texto])=><option key={id} value={id}>{texto}</option>)}
          </select>
          <select aria-label="Cortes visibles" value={cantidad} onChange={e=>setCantidad(Number(e.target.value))}>
            {[4,8,12].map(n=><option key={n} value={n}>Últimos {n} cortes</option>)}
            <option value={0}>Todos los cortes ({cortes.length})</option>
          </select>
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
        <table><thead><tr><th>Estado</th><th>{dia(actual)}</th><th>Cambio</th></tr></thead>
        <tbody>{[["Total","",s=>s.cuentas],["Al día","dia",s=>s.cuentas-s.mora],["En mora","mora",s=>s.mora],["Mora alta","alta",s=>s.alta]].map(([nombre,filtro,leer])=>
          <tr key={nombre} onClick={()=>cambiar({tab:"abonado",filtro})} title={cortes.filter(c=>resumen(c)).map(c=>dia(c)+" · "+numero(leer(resumen(c)))).join("\n")}>
            <td><button disabled={oculto}>{nombre}</button></td><td>{hoy ? numero(leer(hoy)) : "—"}</td><td>{hoy && antes?variacion(leer(hoy),leer(antes)):"—"}</td>
          </tr>)}</tbody>
        </table>
        {!model.hideDeadlines && <>
          <h2>Seguimiento de fichas <small>Hoy · todas las zonas</small></h2>
          <button className="ct-link" onClick={()=>model.navigate("records")}>Activas <span>{numero(activas)}　›</span></button>
          {plazos.map((p,i)=>p.value>0 && <button className="ct-link" key={p.key} onClick={()=>mostrar(["critical","today","upcoming"][i])}>{p.label}<span className={i?"":"ct-red"}>{numero(p.value)}　›</span></button>)}
          {fotos!=null && <button className="ct-link" onClick={()=>mostrar("no-photo")}>Sin fotografía <span>{numero(fotos)}　›</span></button>}
        </>}
      </aside>
    </div>
    {!oculto && <Desglose key={actual.codigo+barrio+vista.tab} {...{cortes,lista,cargando,error,actual,anterior,barrio,seleccionarBarrio,vista,cambiar,fetcher}}/>}
  </section>;
}
