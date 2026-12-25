import { celda, num } from "../impresion/documento";
import { crearLienzo, GRIS } from "../impresion/lienzo";
import { crearPdf, entregarPdf, salida } from "../impresion/salida";
import { abonosDe, analizar, balance, dia, fechaCorta, fechaVigente, periodo, porCobrar, porMonto, porciento, sumar } from "./cartera";

const decimales=new Intl.NumberFormat("es-HN",{minimumFractionDigits:2,maximumFractionDigits:2});
const entero=new Intl.NumberFormat("es-HN",{maximumFractionDigits:0});
const monto=n=>n==null?"—":(n<0?"−":"")+decimales.format(Math.abs(n)/100);
const L=n=>n==null?"Sin dato":(n<0?"−":"")+"L "+decimales.format(Math.abs(n)/100);
const redondo=n=>"L "+entero.format(Math.round(n/100));
const cantidad=n=>entero.format(n);
const mayuscula=s=>s.charAt(0).toUpperCase()+s.slice(1);
const corto=barrio=>String(barrio||"—").replace(/^(BO|COL|RES)\. /,"");
const NOTA="Una baja del saldo no confirma un pago.";

const sacar=(doc,modo)=>salida({reportType:"cobranza",archivo:"Cobranza "+doc.titulo,...doc},modo);
const fuerte=titulo=>({...num(titulo),fuerte:true});
const BASE=[{titulo:"#",alinear:"suave",ancho:9},{titulo:"Abonado",alinear:"mono",fuerte:true},{titulo:"Titular"},{titulo:"Clave",alinear:"mono"},{titulo:"Barrio",alinear:"suave"}];
const base=(f,i,nota="")=>[cantidad(i+1),f.id||"—",celda(f.nombre||"Sin titular",{detalle:nota}),f.clave||"—",corto(f.barrio)];
const saldosAl=(datos)=>"Saldos al "+dia(fechaVigente(datos),true);

function tablasFinancieras(a,formato) {
  const barrios={titulo:formato==="barrios"?"":"Por barrio",columnas:[{titulo:"#",alinear:"suave",ancho:9},{titulo:"Barrio"},num("Cuentas"),num("Promedio"),fuerte("Saldo"),num("Parte")],
    filas:a.barrios.map((b,i)=>[cantidad(i+1),b.nombre||"Sin barrio",cantidad(b.n),monto(Math.round(b.saldo/b.n)),monto(b.saldo),celda(porciento(b.saldo,a.total),{barra:a.barrios[0].saldo?b.saldo/a.barrios[0].saldo:0})]),
    pie:["","Total en lempiras",cantidad(a.barrios.reduce((n,b)=>n+b.n,0)),monto(a.media),monto(a.total),""]};
  if(formato==="barrios") return [barrios];
  return [{lado:[{titulo:"Si se recupera una parte",columnas:[{titulo:"Parte"},fuerte("Lempiras")],
      filas:[10,25,50].map(t=>["El "+t+" % de lo que se debe",monto(Math.round(a.total*t/100))])},
    {titulo:"Las mismas cuentas en cada corte",columnas:[{titulo:"Corte"},num("Cuentas"),fuerte("Saldo")],
      filas:a.serie.map(p=>[fechaCorta(p.fecha),cantidad(p.cuentas),monto(p.saldo)]),vacio:"Historial no disponible."}]},barrios];
}

export async function informeCobranza({filas,titulo,corte,fecha,seguimiento,inconsistencias,analisis,formato,reporte,filtros=[]},modo) {
  const doc={titulo,detalle:saldosAl({corte,fecha}),filtro:[["",mayuscula([reporte&&"reporte "+reporte,...filtros].filter(Boolean).join(" · "))]],
    nota:seguimiento?NOTA:"Documento de revisión; no autoriza suspensiones."};
  if(analisis) return sacar({...doc,cifras:[[L(analisis.total),"Por cobrar"],[cantidad(filas.length),"Cuentas"],...(analisis.completo?[[L(analisis.capital),"Capital"],[L(analisis.intereses),"Intereses"]]:[]),
    [analisis.cambio==null?"—":(analisis.cambio>0?"+":"")+L(analisis.cambio),"Desde el corte anterior"]],secciones:tablasFinancieras(analisis,formato)},modo);
  if(seguimiento) {
    const b=balance(filas);
    return sacar({...doc,cifras:[[(b.cambio>0?"+":"")+L(b.cambio),"De cambio"],[L(b.inicial),"Debían"],[L(b.actual),"Deben"],[cantidad(filas.length),"Cuentas"]],
      secciones:[{columnas:[...BASE,num("Debía"),num("Debe"),fuerte("Cambio"),{titulo:"Estado",alinear:"suave"}],
        filas:filas.map((f,i)=>[...base(f,i),monto(f.antes),monto(f.saldo),f.saldo==null?"—":monto(f.saldo-f.antes),f.saldo==null&&f.estado!=="Ausente"?"Verificar":f.estado]),
        pie:["","","Total en lempiras","","",monto(b.inicial),monto(b.actual),monto(b.cambio),""]}]},modo);
  }
  if(inconsistencias) return sacar({...doc,cifras:[[L(sumar(filas,"saldo")),"Saldo"],[cantidad(filas.length),"Cuentas"]],
    secciones:[{columnas:[...BASE,{titulo:"Qué corregir"},fuerte("Saldo")],filas:filas.map((f,i)=>[...base(f,i),f.motivo,monto(f.saldo)]),pie:["","","Total en lempiras","","","",monto(sumar(filas,"saldo"))]}]},modo);
  const suma=campo=>filas.every(f=>f[campo]!=null)?monto(sumar(filas,campo)):"—";
  const completas=filas.every(f=>f.capital!=null&&f.intereses!=null);
  return sacar({...doc,cifras:[[L(sumar(filas,"saldo")),reporte?"Por cobrar":"Saldo"],[cantidad(filas.length),"Cuentas"],...(completas?[[L(sumar(filas,"capital")),"Capital"],[L(sumar(filas,"intereses")),"Intereses"]]:[])],
    secciones:[{columnas:[...BASE,num("Capital"),num("Intereses"),fuerte("Saldo")],
      filas:filas.map((f,i)=>[...base(f,i,[f.motivo,f.nota].filter(Boolean).join(" · ")),monto(f.capital),monto(f.intereses),monto(f.saldo)]),
      pie:["","","Total en lempiras","","",suma("capital"),suma("intereses"),monto(sumar(filas,"saldo"))]}]},modo);
}

export async function informeAbonos(filas,{corte,fecha,titulo,grupo,filtros=[]},modo) {
  const origenes=new Set(filas.map(f=>dia(f.origen)));
  const cuando=origenes.size===1?periodo(filas[0].origen,fechaVigente({corte,fecha})):"cada impresa, desde el día en que se imprimió";
  const total=sumar(filas,"abono"), debian=sumar(filas,"antes"), marcadas=filas.filter(f=>f.marcada), mixta=grupo==="todo";
  return sacar({titulo,detalle:mayuscula(cuando),filtro:[["",mayuscula(filtros.join(" · "))]],nota:NOTA,
    cifras:grupo==="igual"?[[L(sumar(filas,"saldo")),"Deben"],[cantidad(filas.length),"Cuentas"]]:
      [[L(total),"Abonaron"],[cantidad(filas.length),"Cuentas"],...(mixta?[[L(sumar(marcadas,"abono")),"De "+cantidad(marcadas.length)+" impresas"],
        [L(total-sumar(marcadas,"abono")),"De "+cantidad(filas.length-marcadas.length)+" sin marcar"]]:[[cantidad(filas.filter(f=>f.saldo<=0).length),"Quedaron al día"]])],
    secciones:[{columnas:[...BASE,num("Debía"),num("Debe"),fuerte("Abonó"),num("%"),...(mixta?[num("Impr.")]:[])],
      filas:filas.map((f,i)=>[...base(f,i),monto(f.antes),monto(f.saldo),f.abono?monto(f.abono):"—",f.abono?(100*f.abono/f.antes).toFixed(1):"",...(mixta?[f.marcada?"Sí":""]:[])]),
      pie:["","","Total en lempiras","","",monto(debian),monto(sumar(filas,"saldo")),monto(total),debian?(100*total/debian).toFixed(1):"",""]}]},modo);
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

// Un informe de cuenta ocupa un tercio de la hoja; entre dos hay una línea para cortar.
export function dibujarIndividuales(pdf,{filas,...piezas}) {
  const lienzo=crearLienzo(pdf,piezas), {X,util,alto,texto,raya,acento,tenue}=lienzo, tercio=(alto-12)/3;
  const der=[X+util*.53,X+util*.765,X+util];
  filas.forEach((f,i)=>{
    const lugar=i%3;
    if(i && !lugar) pdf.addPage();
    if(lugar) { pdf.setLineDashPattern([1.2,1],0); raya(4+lugar*tercio,GRIS,.2); pdf.setLineDashPattern([],0); }
    let y=lienzo.membrete(4+lugar*tercio+5,{titulo:"Informe de abono",detalle:f.periodo,compacto:true});
    texto(f.nombre,X,y+8,{peso:"titulo",tam:14,cabe:util});
    texto(["Abonado "+f.id,f.clave&&"Clave "+f.clave,f.barrio].filter(Boolean).join(" · "),X,y+12.8,{tam:9.6,color:GRIS,cabe:util});
    y+=16.5;
    ["Debía, "+f.desde,"Debe, "+f.hasta,"Abonó"].forEach((s,j)=>texto(s,der[j],y+3.6,{peso:"semi",tam:9.2,color:acento,alinear:"right"}));
    y+=5.4; raya(y,acento,.35);
    f.filas.forEach(([nombre,...v])=>{ texto(nombre,X,y+5.1,{tam:10.4}); v.forEach((s,j)=>texto(s,der[j],y+5.1,{tam:10.4,alinear:"right"})); y+=7.4; raya(y,tenue,.2); });
    texto("Total",X,y+6.4,{peso:"bold",tam:12,color:acento}); f.total.forEach((s,j)=>texto(s,der[j],y+6.4,{peso:"bold",tam:12,color:acento,alinear:"right"}));
    texto(f.cierre+" "+NOTA,X,y+13.2,{tam:8.6,color:GRIS,cabe:util});
  });
  lienzo.pie();
  return pdf;
}

export async function informeIndividual(filas,{corte,fecha},modo) {
  const cuentas=filas.map(f=>cuentaIndividual(f,fechaVigente({corte,fecha})));
  const hacer=async({papel,orientacion})=>{ const {pdf,...piezas}=await crearPdf({reportType:"cobranza",papel,orientacion}); return dibujarIndividuales(pdf,{...piezas,filas:cuentas}); };
  return entregarPdf(hacer,{titulo:filas.length===1?"Informe de abono "+filas[0].id:"Informes de abono",archivo:"Cobranza informe de abono "+(filas.length===1?filas[0].id:""),reportType:"cobranza"},modo);
}

export async function informeResumen(datos,cambios,modo) {
  const hasta=fechaVigente(datos), filas=porCobrar(datos.filas), a=analizar(filas,null), abonos=abonosDe(cambios);
  const lista=(titulo,nombre,items,vacio)=>({titulo,vacio,columnas:[{titulo:nombre},fuerte("Monto")],filas:items});
  return sacar({titulo:"Resumen de cobranza",detalle:saldosAl(datos),filtro:[["","Cuentas con agua desde L 1,000"+(abonos.desde?"  ·  Abonos "+periodo(abonos.desde,hasta):"")]],
    cifras:[[L(a.total),"Por cobrar"],[cantidad(filas.length),"Cuentas"],...(a.completo?[[L(a.capital),"Capital"],[L(a.intereses),"Intereses"]]:[]),[L(sumar(abonos.todo,"abono")),"Abonaron "+cantidad(abonos.todo.length)]],
    secciones:[
      {lado:[lista("Quién debe más","Titular",filas.slice(0,20).map(f=>[f.nombre,redondo(f.saldo)])),lista("Quién abonó","Titular",abonos.todo.slice(0,20).map(f=>[f.nombre,redondo(f.abono)]),"Nadie desde el corte anterior.")]},
      {lado:[lista("Barrios que más deben","Barrio",a.barrios.slice(0,10).map(b=>[b.nombre||"Sin barrio",redondo(b.saldo)])),lista("Cuánto deben","Rango",porMonto(filas).map(t=>[celda(t.nombre,{nota:cantidad(t.n)+" cuentas"}),redondo(t.saldo)])),
        {titulo:"Pendiente",columnas:[{titulo:"Qué falta"},fuerte("Cuentas")],filas:[["Sin imprimir",cantidad(filas.filter(f=>!f.impreso).length)],["Impresas sin abonar",cantidad(abonos.igual.length)],["Por corregir",cantidad(datos.inconsistencias)]]}]}
    ],nota:"Los montos de las listas están redondeados. Una baja del saldo también puede ser un ajuste."},modo);
}

// La ficha de una cuenta o de un barrio: cuánto debe, de qué se compone y cómo cambió.
export async function fichaCobranza(ficha,modo) {
  const [capital,intereses,saldo]=ficha.saldos, barrio=ficha.identificacion.length===1;
  return sacar({titulo:ficha.nombre,archivo:ficha.titulo+" "+ficha.identificacion[0][1],detalle:ficha.titulo+" · saldos al "+dia(ficha.fecha,true),
    filtro:[["",[ficha.impresion,ficha.reporte&&"Reporte #"+ficha.reporte].filter(Boolean).join(" · ")]],
    cifras:[[saldo[1],saldo[0]],[capital[1],capital[0]],[intereses[1],intereses[0]]],
    secciones:[{columnas:barrio?1:3,datos:barrio?[["Cuentas desde L 1,000",ficha.identificacion[0][1]]]:ficha.identificacion},
      ficha.cambios.length>0&&{titulo:"Movimiento entre cortes",columnas:2,datos:ficha.cambios},
      ficha.nota&&{titulo:"Nota de cobranza",texto:ficha.nota}],
    nota:[ficha.cambios.length>0&&"Una reducción del saldo puede deberse a un pago o a un ajuste.",ficha.reporte?"Documento de revisión. No autoriza suspensiones.":"No es un comprobante de pago."].filter(Boolean)},modo);
}
