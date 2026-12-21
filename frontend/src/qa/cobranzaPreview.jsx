import React, { useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import PadronRequestsWorkspace from "../modules/requests/PadronRequestsWorkspace";
import { crear, CORTE } from "./cobranzaQa";
import { portadaDe } from "../modules/requests/cartera";

// Banco de Cobranza con datos ficticios. ?sinPrevio=1: sin corte anterior; ?falla=1: falla la
// comparación; ?lento=1: respuestas lentas; ?portada=1: con el resumen ya leído al iniciar sesión; ?cuentas=N. window.__registro guarda lo enviado.
const q=new URLSearchParams(location.search);
const banco=crear({cuentas:Number(q.get("cuentas"))||1900,sinPrevio:q.has("sinPrevio")});
const portada=q.has("portada")?structuredClone(portadaDe(banco.datos,banco.cambios)):null;
const registro=window.__registro=[];
let reportes=20;
const responder=(datos,status=200)=>({ok:status<400,status,json:async()=>structuredClone(datos),blob:async()=>new Blob(["x"])});
async function apiFetch(ruta,opciones={}) {
  registro.push([opciones.method||"GET",ruta,opciones.body||""]);
  const p=new URL(ruta,location.origin).searchParams;
  if(q.has("lento")) await new Promise(r=>setTimeout(r,p.get("cambios")?4000:900));
  if(opciones.method==="POST") {
    const b=JSON.parse(opciones.body);
    if(b.accion==="reporte") return responder({id:++reportes,creado:new Date().toISOString(),corte:CORTE,filas:banco.datos.filas.filter(f=>b.ids.includes(f.id))});
    return responder({ok:true});
  }
  if(p.get("cambios")) return q.has("falla")?responder({message:"No se pudo comparar."},500):responder(banco.cambios);
  if(p.get("historial")) return responder(banco.historial);
  if(p.get("reporte")) return responder({corte:CORTE,filas:banco.reporte(Number(p.get("reporte")))});
  if(ruta.startsWith("/claves/cobranza")) return responder(banco.datos);
  return responder({message:"Sin datos en el banco."},404);
}
function Preview() {
  const [destino,dirigir]=useState({vista:q.get("vista")||"resumen"});
  const [,redibujar]=useState(0);
  const historial=useRef(null), lista=useRef(null), cambios=useRef(null);
  window.__redibujar=()=>redibujar(n=>n+1);
  window.__abrir=vista=>dirigir({vista});
  return <PadronRequestsWorkspace model={{
    serviceReport:null,serviceData:{services:[],barrios:[],totalRecords:0,deuda:{total:0,deudores:0},profiles:{},hasData:false},
    loadingServices:false,loadError:"",onRefresh:()=>{},selectedBarrios:[],onToggleBarrio:()=>{},onSetSelectedBarrios:()=>{},notify:m=>console.log(m),
    apiFetch:(...a)=>apiFetch(...a),templates:[],form:{},requestResult:null,formatClave:f=>f.clave_catastral,
    cobranza:{resumen:portada,destino,consumir:()=>dirigir(null),refrescar:()=>{},historial,lista,cambios}
  }}/>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Preview/>);
