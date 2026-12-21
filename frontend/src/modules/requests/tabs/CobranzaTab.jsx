import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import { crearBuscador } from "../buscarCobranza";
import { fichaDeReporte } from "../datosFichaCobranza";
import AbonosCobranza from "./AbonosCobranza";
import ResumenCobranza, { EsperaResumen } from "./ResumenCobranza";
import GraficasCobranza from "./GraficasCobranza";
import { useFiltro } from "../useVistaConsulta";
import FichasConsulta from "./FichasConsulta";
import SalidaBotones from "./SalidaBotones";
import { Casilla, ConBarra, Franja, L, MenuMas, Paginas, cantidad, cuentas, texto } from "./cobranzaPiezas";
import { abonosDe, analizar, balance, dia, fechaVigente, motivos, portadaDe, sumar, tendencia } from "../cartera";
import "../cobranza.css";

const base = "/claves/cobranza";
// `revalidate`: si nada cambió, el servidor contesta 304 y no se baja la lista otra vez.
const alDia = signal => ({signal,revalidate:true});
const OTRO_CORTE = {error:"Los datos cambiaron. Toca Actualizar."};
const PAGINA = 50;
const vacio = [];
const MONTOS = [["1000|","Desde L 1,000"],["1000|4999.99","L 1,000 a 5,000"],["5000|9999.99","L 5,000 a 10,000"],["10000|49999.99","L 10,000 a 50,000"],["50000|","Más de L 50,000"]];
const TENDENCIAS = ["Mora creciente","Mora persistente","En descenso","Nueva mora","Aumentó","Sin cambios","Sin comparación"];
// Los grupos de Seguimiento juntan estados; "verificar" son las que no se pudieron comparar.
const ROTULOS = { baja:"Bajaron", igual:"Sin cambios", sube:"Aumentaron", verificar:"Por verificar" };
const GRUPOS = {
  baja: f => f.saldo!=null && f.saldo<f.antes, igual: f => f.saldo===f.antes,
  sube: f => f.saldo!=null && f.saldo>f.antes, verificar: f => f.saldo==null
};

async function consultar(api, ruta, config) {
  const res = await api(base + ruta, config);
  const datos = await res.json();
  if (!res.ok) throw new Error(datos.message || "No se pudo consultar Cobranza.");
  return datos;
}

export default function CobranzaTab({model, vista}) {
  const api = useRef(model.apiFetch);
  api.current = model.apiFetch;
  const [modo, cambiar] = useFiltro(vista, "vista", "resumen");
  const [busqueda, buscar] = useFiltro(vista, "busqueda", "");
  const [barrio, zona] = useFiltro(vista, "barrio", "");
  const [min,minimo] = useFiltro(vista,"min","1000");
  const [max,maximo] = useFiltro(vista,"max","");
  const [comparado, compararImpresos] = useState(()=>model.cobranza.cambios?.current ?? null);
  const [entrada, entrar] = useState({n:0});
  const [impresion,mostrar] = useFiltro(vista,"impresion","");
  const [mensaje,confirmar] = useState("");
  const desde = Math.round(Number(min)*100);
  const hasta = max === "" ? null : Math.round(Number(max)*100);
  const invalido = !Number.isSafeInteger(desde) || desde < 0 ||
    (hasta !== null && (!Number.isSafeInteger(hasta) || hasta < desde));
  // La última lista queda en memoria: al volver a entrar se ve al instante y se
  // actualiza por detrás. Se borra al cambiar de usuario y al recargar la página.
  const memoria=model.cobranza.lista;
  const [datos, guardar] = useState(()=>memoria?.current ?? null);
  const vigente=useRef(datos);
  useLayoutEffect(()=>{ vigente.current=datos; if(memoria && datos) memoria.current=datos; },[datos,memoria]);
  const [reporte, elegir] = useState("");
  const [historia, comparar] = useState(null);
  const [estado, filtrar] = useState("");
  const [seleccion, marcar] = useState(new Set());
  const [pagina, ir] = useState(0);
  const [ficha, abrir] = useState("");
  const [editar, modificar] = useState(null);
  const [ocupado, esperar] = useState(false);
  const [leyendo, leer] = useState(false);
  const [error, avisar] = useState("");
  const [adjuntar, manual] = useState(false);
  const [intento, recargar] = useState(0);
  const [emitido, emitir] = useState(null);
  const [historico, cargar] = useState(null);
  const [patron, clasificar] = useState("");
  const [rangoLibre,abrirRango] = useState(false);
  const [porMarcar,preguntar] = useState(null);
  const [graficas, verGraficas]=useState(false);
  const [inicio,desdeFila]=useState("");
  const [fin,hastaFila]=useState("");
  const ancla=useRef(null);
  const pestanasRef=useRef(null);
  const cache=model.cobranza.historial;
  const revisar = modo === "revisar" || modo === "nuevos";
  const corte=datos?.corte;
  useEffect(()=>{
    if(!corte || !revisar) return;
    const c=new AbortController();
    cargar(null); clasificar("");
    if(cache?.current?.corte===corte) {cargar(cache.current); return;}
    consultar(api.current,"?historial=1",{signal:c.signal}).then(h=>{
      if(cache && !c.signal.aborted && !h.incompleto && h.corte===corte) cache.current=h;
      if(!c.signal.aborted) cargar(h.corte===corte?h:{error:true});
    }).catch(()=>{if(!c.signal.aborted)cargar({error:true});});
    return ()=>c.abort();
  },[corte,cache,revisar]);
  const memoriaCambios=model.cobranza.cambios;
  useEffect(()=>{
    // Va a la par de la lista. Lo ya comparado sigue a la vista mientras se actualiza.
    compararImpresos(c=>c?.error?null:c);
    const c = new AbortController();
    consultar(api.current,"?cambios=1",alDia(c.signal)).then(r=>{
      if (c.signal.aborted) return;
      if(memoriaCambios) memoriaCambios.current=r;
      compararImpresos(r);
    }).catch(e=>{if (!c.signal.aborted) compararImpresos(previo=>previo && !previo.error?previo:{error:e.message});});
    return ()=>c.abort();
  },[intento,memoriaCambios]);
  const cambios = !comparado || comparado.error || !corte || comparado.corte===corte ? comparado :
    leyendo ? null : OTRO_CORTE;
  const hist=historico?.corte===corte && corte?historico:null;
  const seguimiento = modo === "seguimiento";
  const resumen = model.cobranza.resumen;

  useEffect(() => {
    const c = new AbortController();
    const previo=vigente.current;
    const reiniciar=()=>{ emitir(null); marcar(new Set()); modificar(null); ir(0); };
    avisar("");
    if(intento>0) reiniciar();
    leer(true);
    consultar(api.current, "?rapido=1", alDia(c.signal)).then(async d => {
      if(c.signal.aborted) return;
      if(previo) {
        // Si mientras tanto se guardó una nota o una marca, lo que hay en pantalla es más nuevo.
        if(previo.corte===d.corte && vigente.current!==previo) return;
        if(previo.corte!==d.corte) reiniciar();
        else if(previo.comparado && !d.comparado) {
          const nuevas=new Set(previo.filas.filter(f=>f.nuevo).map(f=>f.indice));
          d={...d,comparado:true,nuevos:previo.nuevos,filas:d.filas.map(f=>nuevas.has(f.indice)?{...f,nuevo:true}:f)};
        }
      }
      guardar(d);
      if(!d.comparado) {
        const nuevos=await consultar(api.current,"?nuevos=1",{signal:c.signal});
        if(c.signal.aborted || nuevos.corte!==d.corte || !nuevos.comparado) return;
        const ids=new Set(nuevos.indices);
        guardar(actual=>actual?.corte===d.corte?{...actual,comparado:true,
          nuevos:actual.filas.filter(f=>ids.has(f.indice)&&!f.excluido).length,
          filas:actual.filas.map(f=>ids.has(f.indice)?{...f,nuevo:true}:f)}:actual);
      }
    }).catch(e => { if (!c.signal.aborted) avisar(e.message); })
      .finally(() => { if (!c.signal.aborted) leer(false); });
    return () => c.abort();
  }, [intento]);
  useEffect(()=>{
    if(resumen?.corte && corte && resumen.corte!==corte) recargar(n=>n+1);
  },[resumen?.corte]);

  const elegido = datos?.reportes.find(r => String(r.id) === reporte) || datos?.reportes[0];
  const id = seguimiento && elegido?.id;
  useEffect(() => {
    comparar(null);
    if (!id) return;
    const c = new AbortController();
    consultar(api.current, "?reporte=" + id, {signal:c.signal}).then(d => {
      if (!c.signal.aborted) comparar({...d,id});
    }).catch(e => { if (!c.signal.aborted) avisar(e.message); });
    return () => c.abort();
  }, [id, datos?.corte]);

  const coincide = useMemo(()=>crearBuscador(true), []);
  const listaPropia = modo==="resumen" || modo==="abonos";
  const reporteCargado = seguimiento && historia && historia.id === id;
  const filas = listaPropia ? vacio : seguimiento ? (reporteCargado ? historia.filas : vacio) : datos?.filas || vacio;
  const grupo = useMemo(() => filas.filter(f => {
    if (seguimiento) return !estado || (GRUPOS[estado]?GRUPOS[estado](f):f.estado===estado);
    if (modo === "inconsistencias") return !!f.motivo && (!estado || f.motivo.split(" · ").includes(estado));
    if (modo === "excluidos") return f.excluido;
    if (modo === "notas") return !!f.nota;
    if (invalido || f.saldo < desde || (hasta !== null && f.saldo > hasta)) return false;
    if (impresion && f.impreso !== (impresion === "impresos")) return false;
    if (patron && tendencia(hist?.series[f.id])!==patron) return false;
    return !f.motivo && !f.excluido && (modo !== "nuevos" || f.nuevo);
  }), [filas,modo,desde,hasta,invalido,impresion,patron,hist,estado,seguimiento]);
  const barrios = useMemo(() => [...new Set(filas.map(f => f.barrio).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")), [filas]);
  const lista = useMemo(() => {
    const q = texto(busqueda);
    return grupo.filter(f => (!barrio || f.barrio === barrio) &&
      coincide(f,q));
  }, [grupo, barrio, busqueda, coincide]);
  const elegidas = useMemo(()=>seleccion.size ? lista.filter(f => seleccion.has(f.indice)) : vacio,[lista,seleccion]);
  const salida = elegidas.length ? elegidas : lista;
  const analisis=useMemo(()=>revisar?analizar(lista,hist,{detalle:graficas}):null,[lista,hist,revisar,graficas]);
  const abonos=useMemo(()=>abonosDe(cambios),[cambios]);
  // Mientras llega la lista, el Resumen sale con lo que el servidor ya mandó sumado.
  const portada=useMemo(()=>{
    if(!datos) return resumen?.deudores?resumen:null;
    const p=portadaDe(datos,cambios,abonos);
    return p.abonos || resumen?.corte!==datos.corte ? p : {...p,abonos:resumen.abonos};
  },[datos,cambios,abonos,resumen]);
  const abonaron=portada?.abonos?.todo.n;
  const correcciones=useMemo(()=>modo==="inconsistencias" ? motivos(filas) : vacio,[modo,filas]);
  const {conNota,excluidos}=useMemo(()=>{
    let conNota=0, excluidos=0;
    for(const f of datos?.filas || vacio) {
      if(f.nota) conNota++;
      if(f.excluido) excluidos++;
    }
    return {conNota,excluidos};
  },[datos?.filas]);
  const pag = Math.min(pagina, Math.max(0,Math.ceil(lista.length / PAGINA)-1));
  const visibles = lista.slice(pag*PAGINA, pag*PAGINA+PAGINA);
  function seleccionar(s) {
    marcar(s); emitir(null); manual(false); confirmar(""); avisar(""); preguntar(null);
  }
  function tramo(a,b) {
    const primero=Number(a),ultimo=Number(b);
    if(!Number.isInteger(primero)||!Number.isInteger(ultimo)||primero<1||ultimo<primero||ultimo>lista.length)
      return avisar("Escribe un rango entre 1 y "+cantidad(lista.length)+".");
    seleccionar(new Set(lista.slice(primero-1,ultimo).map(f=>f.indice)));
    ir(Math.floor((primero-1)/PAGINA)); ancla.current=primero-1;
  }
  function alternar(i,shift) {
    const s=new Set(seleccion);
    const origen=shift && ancla.current!=null && ancla.current<lista.length?ancla.current:i;
    const agregar=!s.has(lista[i].indice);
    for(let j=Math.min(origen,i);j<=Math.max(origen,i);j++){
      if(agregar) s.add(lista[j].indice); else s.delete(lista[j].indice);
    }
    ancla.current=i; seleccionar(s);
  }
  // En el teléfono las pestañas se deslizan: la abierta queda a la vista.
  useEffect(()=>{
    const barra=pestanasRef.current, activa=barra?.querySelector(".is-active");
    if(activa && barra.scrollWidth>barra.clientWidth) barra.scrollLeft=activa.offsetLeft-barra.offsetLeft-(barra.clientWidth-activa.offsetWidth)/2;
  },[modo,Boolean(datos)]);
  const limpiar = () => { ir(0); seleccionar(new Set()); modificar(null); ancla.current=null; desdeFila(""); hastaFila(""); };
  const ver = m => { limpiar(); cambiar(m); buscar(""); zona(""); filtrar(""); clasificar(""); mostrar(""); minimo("1000"); maximo(""); abrirRango(false); };
  // Los accesos del Resumen: abren la lista ya filtrada.
  const irA = (m,{q="",barrio:zonaElegida="",impresion:marca="",grupo:g}={}) => {
    ver(m==="barrios"?"revisar":m);
    if(m==="barrios") verGraficas(true);
    if(m==="abonos") entrar(e=>({n:e.n+1,grupo:g,q})); else { buscar(q); zona(zonaElegida); mostrar(marca); }
    pestanasRef.current?.scrollIntoView({block:"start"});
  };
  const actualizar = () => { recargar(n=>n+1); model.onRefresh?.(); model.cobranza.refrescar(); };
  const post = body => consultar(api.current, "", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({corte:datos.corte,...body})});

  async function accion(modoSalida, original = false, formato = "lista") {
    if (ocupado || !salida.length) return;
    esperar(true); avisar(""); manual(false); preguntar(null);
    try {
      let ficha = null;
      let doc = {filas:salida, corte:datos.corte, fecha:datos.fecha, seguimiento, inconsistencias:modo==="inconsistencias",
        titulo: seguimiento ? "Seguimiento #" + id : modo === "notas" ? "Notas de cobranza" : modo === "excluidos" ? "Cuentas excluidas" : "Inconsistencias"};
      if (modoSalida==="excel") {
        const res=await api.current(base,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({accion:"excel",corte,indices:salida.map(f=>f.indice),reporte:seguimiento?id:null})});
        if(!res.ok) throw new Error("No se pudo descargar Excel. Actualiza el listado.");
        const link=document.createElement("a");
        link.href=URL.createObjectURL(await res.blob());
        link.download="Cobranza-"+new Date().toISOString().slice(0,10)+".xlsx";
        link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        return;
      }
      if (revisar && formato!=="lista") {
        doc={...doc,formato,analisis:analizar(salida,hist),titulo:formato==="barrios"?"Cartera por barrio":"Estado de cartera"};
      } else if (revisar) {
        let r = emitido;
        if (!r) {
          r = await post({accion:"reporte",desde,hasta,ids:salida.map(f => f.id)});
          emitir(r);
          guardar(d => ({...d,reportes:[{id:r.id,creado:r.creado,corte:r.corte,cantidad:r.filas.length}, ...d.reportes]}));
        }
        ficha = fichaDeReporte(r, datos);
        doc = {...doc,filas:r.filas,titulo:"Cuentas por cobrar",reporte:r.id};
      } else if (original) {
        doc = {titulo:"Cuentas por cobrar",reporte:id,corte:elegido.corte,fecha:elegido.corte,
          filas:filas.map(f=>({...f,saldo:f.antes}))};
      }
      if(!original) doc.filtros=[
        barrio,
        revisar && desde>0 && (hasta===null?"desde "+L(desde):L(desde)+" a "+L(hasta)),
        revisar && patron && patron.toLowerCase(),
        revisar && impresion && (impresion==="impresos"?"impresas":"sin imprimir"),
        modo==="nuevos" && "nuevas en este corte",
        estado && (ROTULOS[estado]||estado).toLowerCase(),
        busqueda && "búsqueda «"+busqueda+"»",
        elegidas.length>0 && "solo las elegidas"
      ].filter(Boolean);
      const {informeCobranza,fichaCobranza}=await import("../informeCobranza");
      const resultadoSalida = ficha ? await fichaCobranza(ficha,modoSalida) : await informeCobranza(doc,modoSalida);
      manual(resultadoSalida === "adjuntar");
      if (revisar && formato==="lista" && modoSalida==="imprimir" && !original && doc.filas.some(f=>!datos.filas.find(d=>d.id===f.id)?.impreso)) preguntar(doc.filas);
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  async function guardarNota() {
    esperar(true);
    try {
      const { id,nota,excluido } = editar;
      await post({accion:"nota",id,nota,excluido});
      guardar(d=>({...d, filas:d.filas.map(f=>f.id===id ? {...f,nota,excluido} : f)}));
      modificar(null); emitir(null); marcar(new Set()); avisar("");
      confirmar("Abonado "+id+" · "+(nota?"Nota guardada":"Cambios guardados")+(excluido?" · Excluido en este corte":""));
      model.cobranza.refrescar();
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  async function marcarImpresion(rows, impreso) {
    const ids = new Set(rows.map(f=>f.id));
    esperar(true);
    try {
      await post({accion:"impresion", ids:[...ids], impreso});
      guardar(d=>({...d,filas:d.filas.map(f=>ids.has(f.id)?{...f,impreso}:f)}));

      marcar(new Set()); emitir(null); avisar(""); preguntar(null);
      confirmar(cuentas(ids.size)+(impreso?(ids.size===1?" marcada como impresa":" marcadas como impresas"):(ids.size===1?" pendiente":" pendientes")));
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  const limite = salida.length > 1000;
  const cambiando = f => { limpiar(); f(); };
  const pestanas = [["resumen","Resumen"],["revisar","Por revisar",portada?.revisar],["abonos","Abonos",abonaron],["inconsistencias","Inconsistencias",portada?.inconsistencias],["seguimiento","Seguimiento",portada?.reportes]];
  const nombres = [["notas","Con nota",conNota],["excluidos","Excluidas",excluidos]];
  const monto = min+"|"+max;
  const libre = rangoLibre || !MONTOS.some(([v])=>v===monto);
  const resultado = seguimiento ? balance(lista) : null;
  const capital = analisis?.capital ?? sumar(lista,"capital"), intereses = analisis?.intereses ?? sumar(lista,"intereses"), saldo = analisis?.total ?? sumar(lista,"saldo");
  const conDesglose = !seguimiento && modo!=="inconsistencias";

  let casillas = null;
  if (datos && revisar) casillas = [
    {titulo:"Por cobrar",valor:L(saldo),detalle:cuentas(lista.length)},
    {titulo:"Capital",valor:L(capital),parte:saldo?100*capital/saldo:0,detalle:(saldo?100*capital/saldo:0).toFixed(1)+" %"},
    {titulo:"Intereses",valor:L(intereses),parte:saldo?100*intereses/saldo:0,tono:"amb",detalle:(saldo?100*intereses/saldo:0).toFixed(1)+" %"},
    {titulo:"Desde el corte anterior",valor:analisis.cambio==null?"—":(analisis.cambio>0?"+":"")+L(analisis.cambio),tono:analisis.cambio>0?"sube":analisis.cambio<0?"baja":"",
      detalle:!historico?"Comparando…":analisis.cambio==null?"Sin corte para comparar":dia(hist.fechas[1])}
  ];
  else if (datos && modo==="inconsistencias") casillas = [
    {k:"",titulo:"Por corregir",valor:cantidad(datos.inconsistencias),detalle:"fuera de la lista de cobro"},
    ...correcciones.slice(0,3).map(([m,n])=>({k:m,titulo:m,valor:cantidad(n),detalle:(100*n/datos.inconsistencias).toFixed(1)+" %"}))
  ];
  else if (reporteCargado) {
    const n = Object.fromEntries(Object.entries(GRUPOS).map(([k,f])=>[k,filas.filter(f).length]));
    const b = balance(filas);
    casillas = [
      {k:"",titulo:"Cambio del reporte",valor:(b.cambio>0?"+":"")+L(b.cambio),detalle:cuentas(b.n)+(n.verificar?" · "+n.verificar+" por verificar":"")},
      {k:"baja",titulo:"Bajaron",valor:cantidad(n.baja),detalle:n.baja===1?"cuenta":"cuentas"},
      {k:"igual",titulo:"Sin cambios",valor:cantidad(n.igual),detalle:n.igual===1?"cuenta":"cuentas"},
      {k:"sube",titulo:"Aumentaron",valor:cantidad(n.sube),detalle:n.sube===1?"cuenta":"cuentas"}
    ];
  }
  const posicion = datos?.reportes.indexOf(elegido);
  const verReporte = valor => {
    ver("seguimiento");
    elegir(String(valor));
  };
  const todos = visibles.length>0 && visibles.every(f=>seleccion.has(f.indice));

  return <div className="pq-panel cz">
    <div className="cz-alto">
      <div className="pq-segmented" role="group" aria-label="Cobranza" ref={pestanasRef}>
        {pestanas.map(([k,rotulo,n])=>{ const activa=k==="revisar"?revisar:modo===k;
          return <button type="button" key={k} className={activa?"is-active":""} aria-pressed={activa} onClick={()=>{ver(k);entrar(e=>({n:e.n+1}));}}>{rotulo}{n!=null && <span>{cantidad(n)}</span>}</button>; })}
      </div>
      <p>
        {modo==="resumen" && <span className="cz-sal"><SalidaBotones disabled={!datos || !cambios} imprimir="Imprimir resumen" notify={avisar} onSalida={async m=>{ try { const {informeResumen}=await import("../informeCobranza"); await informeResumen(datos,cambios,m); } catch(e) { avisar(e.message); } }}/></span>}
        <button type="button" className="pq-btn" onClick={actualizar} disabled={leyendo} title={portada?"Datos del "+dia(fechaVigente(portada),true):undefined} aria-label="Actualizar datos">
          <Icon name="refresh" className={leyendo?"ds-icon-spin":""}/><span className="pq-btn-label">Actualizar</span></button>
      </p>
    </div>
    {modo==="resumen" ? <>{error && <p role="alert">{error} <button type="button" className="pq-link" onClick={()=>recargar(n=>n+1)}>Reintentar</button></p>}
      {portada ? <ResumenCobranza r={portada} datos={datos} falla={cambios?.error} ir={irA} reintentar={()=>recargar(n=>n+1)}/> : !error && <EsperaResumen/>}</> :
    !datos ? <div className="cb-mensaje" role="status">{error || "Leyendo las cuentas…"} {error && <button type="button" className="pq-btn" onClick={()=>recargar(n=>n+1)}>Reintentar</button>}</div> :
    modo==="abonos" ? <>{mensaje && <p className="cz-aviso" role="status">{mensaje}</p>}{error && <p role="alert">{error}</p>}
      <AbonosCobranza key={entrada.n} inicial={entrada} datos={datos} abonos={abonos} cambios={cambios} actualizar={()=>recargar(n=>n+1)} abrirFicha={abrir}/></> : <>
    {seguimiento && elegido && <div className="cz-reportes">
      <div>
        <button type="button" className="pq-btn" aria-label="Reporte más reciente en la lista" disabled={posicion===0} onClick={()=>verReporte(datos.reportes[posicion-1].id)}>←</button>
        <select aria-label="Reporte" value={id} onChange={e=>verReporte(e.target.value)}>
          {datos.reportes.map(r=><option value={r.id} key={r.id}>Reporte {r.id} · {dia(r.creado)} · {cuentas(r.cantidad)}</option>)}
        </select>
        <button type="button" className="pq-btn" aria-label="Reporte más antiguo en la lista" disabled={posicion===datos.reportes.length-1} onClick={()=>verReporte(datos.reportes[posicion+1].id)}>→</button>
      </div>
      <span aria-live="polite">Saldo del <b>{dia(elegido.corte)}</b> frente al lote FoxPro del <b>{dia(fechaVigente(datos))}</b></span>
    </div>}
    {casillas && <Franja casillas={casillas} activa={estado} par={revisar} elegir={k=>cambiando(()=>filtrar(estado===k?"":k))}/>}
    {(modo==="notas"||modo==="excluidos") && <p className="cz-aviso">{nombres.find(([k])=>k===modo)[1]} en este corte · {cuentas(lista.length)} <button type="button" className="pq-link" onClick={()=>ver("revisar")}>Volver a Por revisar</button></p>}
    <div className="cz-her">
      <label className="pq-search"><Icon name="search"/><input type="search" value={busqueda} placeholder="Abonado, titular o clave" aria-label="Buscar en cobranza" onChange={e=>cambiando(()=>buscar(e.target.value))}/></label>
      <select value={barrio} aria-label="Barrio" className={barrio?"act":""} onChange={e=>cambiando(()=>zona(e.target.value))}>
        <option value="">Barrio</option>{barrios.map(b=><option key={b}>{b}</option>)}</select>
      {modo==="inconsistencias" && <select aria-label="Qué corregir" className={estado?"act":""} value={estado} onChange={e=>cambiando(()=>filtrar(e.target.value))}>
        <option value="">Qué corregir</option>{correcciones.map(([m,n])=><option key={m} value={m}>{m} · {cantidad(n)}</option>)}</select>}
      {seguimiento && filas.length>0 && <select aria-label="Estado" className={estado?"act":""} value={estado} onChange={e=>cambiando(()=>filtrar(e.target.value))}>
        <option value="">Estado</option>{Object.entries(ROTULOS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        {[...new Set(filas.map(f=>f.estado))].filter(s=>s==="Al día"||s==="Ausente").map(s=><option key={s} value={s}>{s}</option>)}</select>}
      {revisar && <>
        <select aria-label="Monto" className={libre||monto!==MONTOS[0][0]?"act":""} value={libre?"otro":monto} onChange={e=>{ const v=e.target.value; if(v==="otro") return abrirRango(true); cambiando(()=>{abrirRango(false);const [a,b]=v.split("|");minimo(a);maximo(b);}); }}>
          {MONTOS.map(([v,rotulo])=><option key={v} value={v}>{rotulo}</option>)}<option value="otro">Otro monto…</option></select>
        <select aria-label="Impresión" className={impresion?"act":""} value={impresion} onChange={e=>cambiando(()=>mostrar(e.target.value))}>
          <option value="">Impresión</option><option value="pendientes">Sin imprimir</option><option value="impresos">Impresas</option></select>
        <select aria-label="Tendencia" className={patron||modo==="nuevos"?"act":""} value={modo==="nuevos"?"nuevos":patron} onChange={e=>cambiando(()=>{ const v=e.target.value; cambiar(v==="nuevos"?"nuevos":"revisar"); clasificar(v==="nuevos"?"":v); })}>
          <option value="">Tendencia</option>{(datos.nuevos>0||modo==="nuevos") && <option value="nuevos">Nuevas en este corte · {cantidad(datos.nuevos)}</option>}
          {TENDENCIAS.map(p=><option key={p} disabled={!hist}>{p}</option>)}</select>
      </>}
      <div className="cz-sal">
        <SalidaBotones primario onSalida={accion} disabled={ocupado || !salida.length || limite} notify={avisar}/>
        <MenuMas>
          <button type="button" disabled={ocupado||!salida.length} onClick={()=>accion("excel")}>Excel con detalle</button>
          <button type="button" disabled={ocupado||!salida.length||limite} onClick={()=>accion("whatsapp")}>Enviar por WhatsApp</button>
          {seguimiento && <button type="button" disabled={ocupado||!filas.length} onClick={()=>accion("pdf",true)}>PDF original del reporte</button>}
          {revisar && <>
            <button type="button" disabled={ocupado||!salida.length} onClick={()=>accion("imprimir",false,"barrios")}>Informe por barrio</button>
            <button type="button" disabled={ocupado||!salida.length} onClick={()=>accion("imprimir",false,"estado")}>Estado de cartera</button>
            <button type="button" disabled={!lista.length} onClick={()=>verGraficas(true)}>Gráficas</button>
          </>}
          {nombres.filter(([k,,n])=>n>0&&k!==modo).map(([k,rotulo,n])=><button type="button" key={k} onClick={()=>ver(k)}>{rotulo} <span>{cantidad(n)}</span></button>)}
        </MenuMas>
      </div>
    </div>
    {revisar && libre && <div className="cz-linea cz-monto">
      <label>Desde L <input type="number" min="0" step="0.01" value={min} placeholder="0" onChange={e=>cambiando(()=>minimo(e.target.value))}/></label>
      <label>Hasta L <input type="number" min="0" step="0.01" value={max} placeholder="Sin límite" onChange={e=>cambiando(()=>maximo(e.target.value))}/></label>
      {invalido && <span role="alert">Revisa el rango: «hasta» debe ser mayor que «desde».</span>}
    </div>}
    {porMarcar && <div className="cz-linea on" role="status"><b>¿Salieron bien en papel? Márcalas para saber después cuáles abonaron.</b>
      <button type="button" className="pq-btn is-primary" disabled={ocupado} onClick={()=>marcarImpresion(porMarcar,true)}>Sí, marcar {cuentas(porMarcar.length)}</button>
      <button type="button" className="pq-btn" onClick={()=>preguntar(null)}>No</button></div>}
    {elegidas.length>0 ? <div className="cz-linea on"><b>{cantidad(elegidas.length)} {elegidas.length===1?"elegida":"elegidas"} · {L(sumar(elegidas,"saldo"))}</b>
        {limite && <span>Hasta 1,000 por listado; Excel las lleva todas.</span>}
        {revisar && !limite && <button type="button" className="pq-btn" disabled={ocupado} onClick={()=>marcarImpresion(elegidas,!elegidas.every(f=>f.impreso))}>{elegidas.every(f=>f.impreso)?"Marcar pendientes":"Marcar impresas"}</button>}
        {conDesglose && elegidas.length===1 && <button type="button" className="pq-btn" onClick={()=>modificar({...elegidas[0]})}>Nota</button>}
        <button type="button" className="pq-btn" onClick={()=>{seleccionar(new Set());ancla.current=null;}}>Quitar</button></div> :
      lista.length>0 && !porMarcar && <div className="cz-linea"><span>Elegir</span>
        <button className="pq-link" type="button" onClick={()=>tramo(pag*PAGINA+1,pag*PAGINA+visibles.length)}>Esta página</button>
        {revisar && lista.length>100 && <button className="pq-link" type="button" onClick={()=>tramo(1,100)}>Las 100 que más deben</button>}
        {revisar && analisis.mitad>0 && <button className="pq-link" type="button" title={cuentas(analisis.mitad)+" suman la mitad de lo que se debe"} onClick={()=>tramo(1,analisis.mitad)}>La mitad del dinero</button>}
        <button className="pq-link" type="button" onClick={()=>tramo(1,lista.length)}>Todas</button>
        <span className="cz-tramo"><label>Filas <input type="number" min="1" max={lista.length} placeholder="1" aria-label="Desde la fila" value={inicio} onChange={e=>desdeFila(e.target.value)}/></label>
          <label>a <input type="number" min="1" max={lista.length} placeholder={String(Math.min(PAGINA,lista.length))} aria-label="Hasta la fila" value={fin} onChange={e=>hastaFila(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter") tramo(inicio||1,fin||Math.min(PAGINA,lista.length));}}/></label>
          <button className="pq-link" type="button" onClick={()=>tramo(inicio||1,fin||Math.min(PAGINA,lista.length))}>Elegir filas</button></span>
        {limite && <span className="fin">Para imprimir, filtra o elige hasta 1,000. Excel las lleva todas.</span>}
      </div>}
    {mensaje && <p className="cz-aviso" role="status">{mensaje}</p>}
    {error && <p role="alert">{error}</p>}
    {adjuntar && <p>Adjunta el PDF descargado en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</p>}
    {editar && <div className="cz-linea on cz-editar">
      <strong>Abonado {editar.id}</strong>
      <input aria-label="Nota" placeholder="Nota" maxLength={300} autoFocus value={editar.nota} onChange={e=>modificar({...editar,nota:e.target.value})}/>
      <label><input type="checkbox" checked={editar.excluido} onChange={e=>modificar({...editar,excluido:e.target.checked})}/> Excluir en este corte</label>
      <button className="pq-btn is-primary" type="button" disabled={ocupado} onClick={guardarNota}>Guardar</button>
      <button className="pq-btn" type="button" onClick={()=>modificar(null)}>Cancelar</button>
    </div>}
    <div className="pq-table-wrap is-flat">
      <table className="pq-table cz-tabla">
        <thead><tr>
          <th className="ck"><Casilla etiqueta="Elegir página" marcada={todos} parcial={visibles.some(f=>seleccion.has(f.indice))}
            cambiar={()=>{const s=new Set(seleccion); visibles.forEach(f=>todos?s.delete(f.indice):s.add(f.indice)); seleccionar(s); ancla.current=null;}}/></th>
          <th className="iz">Abonado y titular</th>
          {modo==="inconsistencias" && <th className="iz">Qué corregir</th>}
          {conDesglose && <><th>Capital</th><th>Intereses</th></>}
          {seguimiento && <th>Saldo inicial</th>}
          <th className={seguimiento?"":"foco"}>Saldo actual</th>
          {seguimiento && <th className="foco v">Cambio</th>}
          {revisar && <th className="iz">Impresión</th>}
          {conDesglose && <th className="iz">Nota</th>}
        </tr></thead>
        <tbody>{lista.length>0 && <tr className="tt"><td/><td className="iz quien">TOTAL<small>{cuentas(lista.length)}</small></td>
          {modo==="inconsistencias" && <td/>}
          {conDesglose && <><td>{L(capital)}</td><td><ConBarra valor={L(intereses)} parte={saldo?100*intereses/saldo:0}/></td></>}
          {seguimiento && <td>{L(resultado.inicial)}</td>}<td className={seguimiento?"":"foco"}>{L(seguimiento?resultado.actual:saldo)}</td>
          {seguimiento && <td className="foco v">{(resultado.cambio>0?"+":"")+L(resultado.cambio)}</td>}
          {revisar && <td/>}{conDesglose && <td/>}</tr>}
        {visibles.map((f,i)=><tr key={f.indice} className={seleccion.has(f.indice)?"is-selected":""}
          onClick={e=>{if(!e.target.closest("button,input,label,a") && !window.getSelection()?.toString()) alternar(pag*PAGINA+i,e.shiftKey);}}
          onMouseDown={e=>{if(e.shiftKey)e.preventDefault();}}>
          <td className="ck"><label title="Shift + clic para elegir varias filas"><input type="checkbox" aria-label={"Elegir fila "+(pag*PAGINA+i+1)} checked={seleccion.has(f.indice)}
            onChange={e=>alternar(pag*PAGINA+i,e.nativeEvent.shiftKey)}/><small>{cantidad(pag*PAGINA+i+1)}</small></label></td>
          <td className="iz quien">{(seguimiento ? f.saldo != null : f.unica) ? <button className="cz-id" type="button" title="Ver ficha del abonado" onClick={()=>abrir(f.id)}>{f.id}</button> : <b>{f.id || "Sin abonado"}</b>}<span className="pt"> · </span>{f.nombre || "Sin titular"}
            <small>{f.clave || "Sin clave"} · {f.barrio || "Sin barrio"}</small>
            {modo==="inconsistencias" && <small className="solo">{f.motivo}</small>}{revisar && f.impreso && <small className="solo si">Impresa</small>}{conDesglose && f.nota && <small className="solo">{f.nota}</small>}
            {seguimiento && <small className="solo">{L(f.antes)} → <b>{L(f.saldo)}</b></small>}</td>
          {modo==="inconsistencias" && <td className="iz motivo">{f.motivo}</td>}
          {conDesglose && <><td>{L(f.capital)}</td><td>{f.intereses==null?"Sin dato":<ConBarra valor={L(f.intereses)} parte={100*f.intereses/f.saldo}/>}</td></>}
          {seguimiento && <td>{L(f.antes)}</td>}
          <td className={seguimiento?"":"foco"}><b>{L(f.saldo)}</b>{revisar && hist && <small>{tendencia(hist.series[f.id])}</small>}</td>
          {seguimiento && <td className="foco v">{f.saldo==null?f.estado:f.saldo===f.antes?"Sin cambio":<b className={f.saldo<f.antes?"baja":"sube"}>{(f.saldo>f.antes?"+":"")+L(f.saldo-f.antes)}</b>}{f.saldo!=null&&f.saldo<=0&&<small>Al día</small>}</td>}
          {revisar && <td className="iz"><button className={"cz-marca"+(f.impreso?" si":"")} type="button" disabled={ocupado} aria-pressed={!!f.impreso}
            title={f.impreso?"Marcar pendiente":"Marcar impresa"} onClick={()=>marcarImpresion([f],!f.impreso)}>{f.impreso?"Impresa":"Pendiente"}</button></td>}
          {conDesglose && <td className="iz nota"><button type="button" className="pq-link" onClick={()=>modificar({...f})}>{f.nota || (f.excluido?"Reincorporar":"Agregar")}</button></td>}
        </tr>)}</tbody>
      </table>
      {!lista.length && <p className="pq-table-empty">{seguimiento && !id ? "Aún no hay reportes. Cada listado que imprimes en Por revisar queda aquí." : seguimiento && !historia && !error ? "Comparando saldos…" : "Ninguna cuenta con esos filtros."}</p>}
    </div>
    <Paginas pagina={pag} porPagina={PAGINA} total={lista.length} ir={ir}/>
    {seguimiento && lista.length>0 && <p className="cz-nota">Una baja del saldo puede ser un pago o un ajuste.</p>}
    </>}
    {graficas && analisis && <GraficasCobranza a={analisis} n={lista.length} cargando={!historico} cerrar={()=>verGraficas(false)}/>}
    {ficha && <FichasConsulta key={ficha} individual ids={[ficha]} apiFetch={api.current} cerrar={()=>abrir("")}/>}
  </div>;
}
