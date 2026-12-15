import { celda, docMoney, docCount, salidaPadron, descargarPdfPadron } from "./padronDocumento";
import { balance, fechaCorta } from "./cartera";

export const montoCobro = n => n == null ? "Sin dato" : docMoney(n / 100);

const num=titulo=>({titulo,alinear:"num"});
function seccionesFinancieras(a,formato,tasa) {
  const territorios={
    titulo:"Distribución por barrio", columnas:[{titulo:"Barrio"},num("Abonados"),num("Saldo promedio"),num("Saldo"),num("Participación")],
    filas:a.barrios.map((b,i)=>[(i+1)+".  "+b.nombre,docCount(b.n),montoCobro(Math.round(b.saldo/b.n)),celda(montoCobro(b.saldo),{negrita:true}),
      (100*b.saldo/a.total).toFixed(2)+" %"]),
    pie:["Total",docCount(a.barrios.reduce((s,b)=>s+b.n,0)),montoCobro(a.media),montoCobro(a.total),"100 %"]
  };
  if(formato==="barrios") return [territorios];
  return [{
    titulo:"Composición y escenarios de recuperación",detalle:docCount(a.mitad)+" cuentas concentran al menos el 50 % del saldo",
    columnas:[{titulo:"Concepto"},num("Monto"),num("Proporción")],
    filas:[
      ...(a.completo?[["Capital",montoCobro(a.capital),(100*a.capital/a.total).toFixed(2)+" %"],
        ["Intereses",montoCobro(a.intereses),(100*a.intereses/a.total).toFixed(2)+" %"]]:[["Desglose incompleto","—","—"]]),
      ...[10,25,50].map(t=>[t===tasa?"Estimación seleccionada":"Estimación",montoCobro(Math.round(a.total*t/100)),t+" %"])
    ]
  },{
    titulo:"Evolución de saldos",detalle:"Solo se suman cortes completos para las mismas cuentas",
    columnas:[{titulo:"Corte"},num("Cuentas comparables"),num("Saldo")],
    filas:a.serie.map(p=>[fechaCorta(p.fecha),docCount(p.cuentas),montoCobro(p.saldo)]),
    vacio:"Historial no disponible."
  },territorios];
}

export function informeCobranza({ filas, titulo, corte, fecha, seguimiento, analisis, formato, tasa, filtros=[] }, modo) {
  const total = filas.reduce((s, f) => s + (f.saldo || 0), 0);
  const doc = {
    titulo, tipo: "Cobranza", orientacion: "landscape", padronActualizado: fecha,
    subtitulo: "Documento interno de revisión. No autoriza suspensiones.",
    filtro: [["Corte", corte],...filtros], cifras: [[docCount(filas.length), "registros"], [montoCobro(total), "saldo conocido"]],
    secciones: [],
    nota: seguimiento ? "Una reducción del saldo no acredita un pago. Verificá los movimientos de facturación." :
      "Verificá los datos y las gestiones previas antes de tomar decisiones."
  };
  if(analisis) {
    doc.cifras.push([montoCobro(analisis.media),"saldo promedio"],[montoCobro(analisis.cambio),"cambio vs. anterior · "+docCount(analisis.comparables)+" cuentas"]);
    doc.secciones=seccionesFinancieras(analisis,formato,tasa);
    doc.nota="Las estimaciones son escenarios sobre el saldo seleccionado. Una disminución no acredita un pago.";
  } else {
    const suma=campo=>filas.every(f=>f[campo]!=null)?montoCobro(filas.reduce((n,f)=>n+f[campo],0)):"—";
    const b=seguimiento?balance(filas):null;
    const totales=seguimiento?[b.n?montoCobro(b.inicial):"—",b.n?montoCobro(b.cambio):"—"]:[suma("capital"),suma("intereses")];
    doc.cifras.push([totales[0],seguimiento?"inicial comparable":"capital"],[totales[1],seguimiento?"variación neta":"intereses"]);
    doc.secciones=[{
      titulo:"Detalle por abonado",detalle:seguimiento?docCount(b.n)+" cuentas comparables":"Importes en lempiras",
      columnas:[{titulo:"N.º",alinear:"suave"},{titulo:"Abonado"},{titulo:"Clave",alinear:"mono"},{titulo:"Titular"},{titulo:"Barrio"},
        ...[...(seguimiento?["Inicial","Cambio"]:["Capital","Intereses"]),"Saldo"].map(num),{titulo:seguimiento?"Estado":"Observación"}],
      filas:filas.map((f,i)=>[String(i+1),celda(f.id || "—",{negrita:true}),f.clave || "—",f.nombre || "—",f.barrio || "—",
        ...(seguimiento?[montoCobro(f.antes),f.saldo==null?"—":montoCobro(f.saldo-f.antes)]:[montoCobro(f.capital),montoCobro(f.intereses)]),
        celda(montoCobro(f.saldo),{negrita:true}),seguimiento?f.estado:[f.motivo,f.nota].filter(Boolean).join(" · ") || "—"]),
      pie:["","Total","","","",...totales,montoCobro(total),""]
    }];
  }
  return modo === "whatsapp" ? descargarPdfPadron(doc, true) : salidaPadron(doc, modo);
}
