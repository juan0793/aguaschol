import { dibujarFicha, dibujarResumen } from "./fichaCobranzaPdf";
import logoAguasCholuteca from "../../assets/logo-aguas-choluteca.png";
import { urlToDataUrl } from "../../utils/imageUtils";
import { saveReportPdf } from "../../utils/printDocument";
import { cargarFuentesPdf, nombreArchivo, prepararLetra } from "./padronDocumento";
import { abonosDe, analizar, balance, dia, fechaCorta, fechaVigente, periodo, porCobrar, porMonto, porciento, sumar } from "./cartera";
import { L, cantidad, crearHojas, monto, redondo } from "./cobranzaHojas";

const mayuscula=s=>s.charAt(0).toUpperCase()+s.slice(1);
const corto=barrio=>String(barrio||"—").replace(/^(BO|COL|RES)\. /,"");

async function documento() {
  const [{jsPDF},logo,fuentes]=await Promise.all([import("jspdf"),urlToDataUrl(logoAguasCholuteca).catch(()=>null),cargarFuentesPdf()]);
  const pdf=new jsPDF({unit:"mm",format:"letter",compress:true});
  return {pdf,logo,letra:prepararLetra(pdf,fuentes)};
}

async function abrir({titulo,fecha,nota}) {
  const {pdf,logo,letra}=await documento();
  return {pdf,hojas:crearHojas(pdf,{letra,logo,titulo,fecha:dia(fecha,true),nota})};
}

// Imprimir usa el mismo PDF: se carga en un marco oculto y se abre el diálogo de impresión.
function imprimir(pdf,guardar) {
  const url=URL.createObjectURL(pdf.output("blob"));
  const marco=document.createElement("iframe");
  marco.setAttribute("aria-hidden","true");
  marco.style.cssText="position:fixed;width:1px;height:1px;bottom:0;opacity:0;pointer-events:none;border:0";
  const limpiar=()=>{ marco.remove(); URL.revokeObjectURL(url); };
  return new Promise(resolve=>{
    const fallo=()=>{ clearTimeout(espera); limpiar(); guardar(); resolve(); };
    const espera=setTimeout(fallo,15000);
    marco.onerror=fallo;
    marco.onload=()=>{
      try { marco.contentWindow.focus(); marco.contentWindow.print(); }
      catch { return fallo(); }
      clearTimeout(espera); setTimeout(limpiar,120000); resolve();
    };
    marco.src=url;
    document.body.append(marco);
  });
}

async function sacar(pdf,titulo,modo) {
  const nombre=nombreArchivo(titulo)+"-"+new Date().toISOString().slice(0,10)+".pdf";
  const guardar=()=>saveReportPdf(pdf,nombre,{title:titulo,reportType:"cobranza"});
  if(modo==="whatsapp") {
    const files=[new File([pdf.output("blob")],nombre,{type:"application/pdf"})];
    if(navigator.share && navigator.canShare?.({files})) {
      try { await navigator.share({files}); return; }
      catch(error) { if(error.name==="AbortError") return; }
    }
    guardar();
    return "adjuntar";
  }
  // En teléfonos y tabletas el navegador no imprime un PDF oculto: se guarda.
  if(modo==="pdf" || window.matchMedia("(pointer: coarse)").matches) { guardar(); return; }
  pdf.setProperties?.({title:titulo});
  await imprimir(pdf,guardar);
}

const N={titulo:"N.º",ancho:7.6,tipo:"gris"}, ID={titulo:"Abonado",ancho:14,tipo:"id",fuerte:true}, QUIEN={titulo:"Titular",ancho:0,tipo:"nombre"},
  CLAVE={titulo:"Clave",ancho:20,tipo:"clave"}, BARRIO={titulo:"Barrio",ancho:25,tipo:"gris"};
const num=(titulo,ancho,otros)=>({titulo,ancho,tipo:"num",...otros});
const base=(f,i)=>[cantidad(i+1),f.id||"—",f.nombre||"Sin titular",f.clave||"—",corto(f.barrio)];

function tablasFinancieras(a,formato) {
  const barrios={titulo:"Por barrio",columnas:[{titulo:"N.º",ancho:9,tipo:"gris"},{titulo:"Barrio",ancho:0,tipo:"nombre"},num("Cuentas",24),num("Promedio",32),num("Saldo",36,{fuerte:true}),num("%",18,{gris:true})],
    filas:a.barrios.map((b,i)=>[cantidad(i+1),b.nombre||"Sin barrio",cantidad(b.n),monto(Math.round(b.saldo/b.n)),monto(b.saldo),porciento(b.saldo,a.total)]),
    total:["","Total en lempiras",cantidad(a.barrios.reduce((n,b)=>n+b.n,0)),monto(a.media),monto(a.total),""]};
  if(formato==="barrios") return [{...barrios,titulo:""}];
  return [{titulo:"Si se recupera una parte",columnas:[{titulo:"Parte",ancho:0,tipo:"nombre"},num("Lempiras",40,{fuerte:true})],
      filas:[10,25,50].map(t=>["El "+t+" % de lo que se debe",monto(Math.round(a.total*t/100))])},
    {titulo:"Las mismas cuentas en cada corte",columnas:[{titulo:"Corte",ancho:0,tipo:"nombre"},num("Cuentas",30),num("Saldo",40,{fuerte:true})],
      filas:a.serie.map(p=>[fechaCorta(p.fecha),cantidad(p.cuentas),monto(p.saldo)]),vacio:"Historial no disponible."},barrios];
}

export async function informeCobranza({filas,titulo,corte,fecha,seguimiento,inconsistencias,analisis,formato,reporte,filtros=[]},modo) {
  const nota=seguimiento?undefined:"Uso interno. Documento de revisión; no autoriza suspensiones.";
  const {pdf,hojas}=await abrir({titulo,fecha:fechaVigente({corte,fecha}),nota});
  const detalle=mayuscula([reporte&&"reporte "+reporte,...filtros].filter(Boolean).join(" · "))||"Todas las cuentas";
  let y=hojas.encabezado(hojas.inicio,titulo,detalle);
  if(analisis) {
    y=hojas.cifras(y,[["Por cobrar · "+cantidad(filas.length),L(analisis.total)],...(analisis.completo?[["Capital",L(analisis.capital)],["Intereses",L(analisis.intereses)]]:[]),
      ["Desde el corte anterior",analisis.cambio==null?"—":(analisis.cambio>0?"+":"")+L(analisis.cambio)]]);
    for(const t of tablasFinancieras(analisis,formato)) y=hojas.tabla(y+1.5,t);
  } else if(seguimiento) {
    const b=balance(filas);
    y=hojas.cifras(y,[["Cambio del reporte",(b.cambio>0?"+":"")+L(b.cambio)],["Debían",L(b.inicial)],["Deben",L(b.actual)],["Cuentas",cantidad(filas.length)]]);
    hojas.tabla(y+1.5,{columnas:[N,ID,QUIEN,{...CLAVE,ancho:19},{...BARRIO,ancho:23},num("Debía",22),num("Debe",22),num("Cambio",20,{fuerte:true}),{titulo:"Estado",ancho:18,tipo:"gris"}],
      filas:filas.map((f,i)=>[...base(f,i),monto(f.antes),monto(f.saldo),f.saldo==null?"—":monto(f.saldo-f.antes),f.saldo==null&&f.estado!=="Ausente"?"Verificar":f.estado]),
      total:["","Total en lempiras","","","",monto(b.inicial),monto(b.actual),monto(b.cambio),""]});
  } else if(inconsistencias) {
    y=hojas.cifras(y,[["Saldo",L(sumar(filas,"saldo"))],["Cuentas",cantidad(filas.length)]]);
    hojas.tabla(y+1.5,{columnas:[N,ID,QUIEN,CLAVE,BARRIO,{titulo:"Qué corregir",ancho:46,tipo:"nombre"},num("Saldo",22,{fuerte:true})],
      filas:filas.map((f,i)=>[...base(f,i).map((v,j)=>j===2?f.nombre||"—":v),f.motivo,monto(f.saldo)]),total:["","Total en lempiras","","","","",monto(sumar(filas,"saldo"))]});
  } else {
    const suma=campo=>filas.every(f=>f[campo]!=null)?monto(sumar(filas,campo)):"—";
    const completas=filas.every(f=>f.capital!=null&&f.intereses!=null);
    y=hojas.cifras(y,[[reporte?"Por cobrar":"Saldo",L(sumar(filas,"saldo"))],...(completas?[["Capital",L(sumar(filas,"capital"))],["Intereses",L(sumar(filas,"intereses"))]]:[]),["Cuentas",cantidad(filas.length)]]);
    hojas.tabla(y+1.5,{columnas:[N,ID,QUIEN,CLAVE,BARRIO,num("Capital",22),num("Intereses",22),num("Saldo",22,{fuerte:true})],
      filas:filas.map((f,i)=>({celdas:[...base(f,i),monto(f.capital),monto(f.intereses),monto(f.saldo)],nota:[f.motivo,f.nota].filter(Boolean).join(" · ")})),
      total:["","Total en lempiras","","","",suma("capital"),suma("intereses"),monto(sumar(filas,"saldo"))]});
  }
  hojas.pie();
  return sacar(pdf,"Cobranza "+titulo,modo);
}

export async function informeAbonos(filas,{corte,fecha,titulo,grupo,filtros=[]},modo) {
  const {pdf,hojas}=await abrir({titulo,fecha:fechaVigente({corte,fecha})});
  const origenes=new Set(filas.map(f=>dia(f.origen)));
  const cuando=origenes.size===1?periodo(filas[0].origen,fechaVigente({corte,fecha})):"cada impresa, desde el día en que se imprimió";
  const total=sumar(filas,"abono"), debian=sumar(filas,"antes"), marcadas=filas.filter(f=>f.marcada);
  let y=hojas.encabezado(hojas.inicio,titulo,mayuscula([cuando,...filtros].join(" · ")));
  y=hojas.cifras(y,grupo==="igual"?[["Deben",L(sumar(filas,"saldo"))],["Cuentas",cantidad(filas.length)]]:
    [["Abonaron",L(total)],["Cuentas",cantidad(filas.length)],...(grupo==="todo"?[["Impresas · "+cantidad(marcadas.length),L(sumar(marcadas,"abono"))],
      ["Sin marcar · "+cantidad(filas.length-marcadas.length),L(total-sumar(marcadas,"abono"))]]:[["Quedaron al día",cantidad(filas.filter(f=>f.saldo<=0).length)]])]);
  const mixta=grupo==="todo";
  hojas.tabla(y+1.5,{columnas:[N,ID,QUIEN,{...CLAVE,ancho:19.6},{...BARRIO,ancho:23},num("Debía",22),num("Debe",20.5),num("Abonó",19,{fuerte:true}),num("%",11.5,{gris:true}),...(mixta?[num("Impr.",8.5)]:[])],
    filas:filas.map((f,i)=>[...base(f,i),monto(f.antes),monto(f.saldo),f.abono?monto(f.abono):"—",f.abono?(100*f.abono/f.antes).toFixed(1)+"%":"",...(mixta?[f.marcada?"Sí":""]:[])]),
    total:["","Total en lempiras","","","",monto(debian),monto(sumar(filas,"saldo")),monto(total),debian?(100*total/debian).toFixed(1)+"%":"",""]});
  hojas.pie();
  return sacar(pdf,"Cobranza "+titulo,modo);
}

export function cuentaIndividual(f,hasta) {
  const cap=f.capitalAntes==null||f.capital==null?null:f.capitalAntes-f.capital;
  const int=f.interesesAntes==null||f.intereses==null?null:f.interesesAntes-f.intereses;
  // Con saldo a favor o datos incompletos las partes no suman el abono: se dejan en blanco.
  const cuadra=cap!=null&&int!=null&&cap+int===f.abono;
  return {id:f.id,nombre:f.nombre,clave:f.clave,barrio:f.barrio,periodo:mayuscula(periodo(f.origen,hasta)),desde:dia(f.origen).replace(/ \d{4}$/,""),hasta:dia(hasta).replace(/ \d{4}$/,""),
    filas:[["Capital",L(f.capitalAntes),L(f.capital),cuadra?L(cap):"—"],["Intereses",L(f.interesesAntes),L(f.intereses),cuadra?L(int):"—"]],
    total:[L(f.antes),L(f.saldo),L(f.abono)],
    cierre:f.abono?"Abonó el "+(100*f.abono/f.antes).toFixed(1)+"% de lo que debía.":f.saldo>f.antes?"El saldo aumentó.":"El saldo no ha bajado."};
}

export async function informeIndividual(filas,{corte,fecha},modo) {
  const titulo="Informe de abono", hasta=fechaVigente({corte,fecha});
  const {pdf,hojas}=await abrir({titulo,fecha:hasta});
  hojas.individuales(filas.map(f=>cuentaIndividual(f,hasta)));
  return sacar(pdf,filas.length===1?"Informe de abono "+filas[0].id:"Informes de abono",modo);
}

export async function informeResumen(datos,cambios,modo) {
  const titulo="Resumen de cobranza", hasta=fechaVigente(datos);
  const filas=porCobrar(datos.filas), a=analizar(filas,null), abonos=abonosDe(cambios);
  const {pdf,logo,letra}=await documento();
  const fecha=dia(hasta,true);
  const hojas=crearHojas(pdf,{letra,logo,titulo,fecha});
  const detalle="Cuentas con agua desde L 1,000"+(abonos.desde?"  ·  Abonos "+periodo(abonos.desde,hasta):"");
  const cifras=[["Por cobrar · "+cantidad(filas.length),L(a.total)],...(a.completo?[["Capital",L(a.capital)],["Intereses",L(a.intereses)]]:[]),["Abonaron · "+cantidad(abonos.todo.length),L(sumar(abonos.todo,"abono"))]];
  const columnas=[
    [{titulo:"Quién abonó",filas:abonos.todo.slice(0,60).map(f=>[f.nombre,redondo(f.abono)]),vacio:"Nadie desde el corte anterior"}],
    [{titulo:"Quién debe más",filas:filas.slice(0,60).map(f=>[f.nombre,redondo(f.saldo)])}],
    [{titulo:"Barrios que más deben",filas:a.barrios.map(b=>[b.nombre||"Sin barrio",redondo(b.saldo)])},
      {titulo:"Cuánto deben",filas:porMonto(filas).map(t=>[t.nombre+" · "+cantidad(t.n),redondo(t.saldo)])},
      {titulo:"Pendiente",filas:[["Cuentas sin imprimir",cantidad(filas.filter(f=>!f.impreso).length)],["Impresas sin abonar",cantidad(abonos.igual.length)],["Por corregir",cantidad(datos.inconsistencias)]]}]
  ];
  dibujarResumen(pdf,{letra,logo,titulo,fecha,hojas,detalle,cifras,columnas});
  return sacar(pdf,titulo,modo);
}

export async function fichaCobranza(ficha,modo) {
  const {pdf,logo,letra}=await documento();
  dibujarFicha(pdf,{...ficha,fecha:dia(ficha.fecha,true),logo,letra});
  return sacar(pdf,ficha.titulo+" "+ficha.identificacion[0][1],modo);
}
