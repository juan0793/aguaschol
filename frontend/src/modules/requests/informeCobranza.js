import { celda, docMoney, docCount, salidaPadron, descargarPdfPadron } from "./padronDocumento";
import { balance, fechaCorta } from "./cartera";

export const montoCobro = n => n == null ? "Sin dato" : docMoney(n / 100);

const num=titulo=>({titulo,alinear:"num"});
function seccionesFinancieras(a,formato,tasa) {
  const territorios={
    titulo:"Distribución por barrio", columnas:[{titulo:"Barrio"},num("Abonados"),num("Saldo promedio"),num("Saldo"),num("Participación")],
    filas:a.barrios.map(b=>[b.nombre,docCount(b.n),montoCobro(Math.round(b.saldo/b.n)),montoCobro(b.saldo),
      celda((100*b.saldo/a.total).toFixed(2)+" %",{barra:b.saldo/a.total})]),
    pie:["Total",docCount(a.barrios.reduce((s,b)=>s+b.n,0)),montoCobro(a.media),montoCobro(a.total),"100 %"]
  };
  if(formato==="barrios") return [territorios];
  const max=Math.max(1,...a.serie.map(p=>p.saldo || 0));
  return [{
    titulo:"Composición y escenarios de recuperación",detalle:docCount(a.mitad)+" cuentas concentran al menos el 50 % del saldo",
    columnas:[{titulo:"Concepto"},num("Monto"),num("Proporción")],
    filas:[
      ...(a.completo?[["Capital",montoCobro(a.capital),(100*a.capital/a.total).toFixed(2)+" %"],
        ["Intereses",montoCobro(a.intereses),(100*a.intereses/a.total).toFixed(2)+" %"]]:[["Desglose incompleto","—","—"]]),
      ...[10,25,50].map(t=>[t===tasa?"Estimación seleccionada":"Estimación",montoCobro(Math.round(a.total*t/100)),celda(t+" %",{barra:t/100})])
    ]
  },{
    titulo:"Evolución de saldos",detalle:"Solo se suman cortes completos para las mismas cuentas",
    columnas:[{titulo:"Corte"},num("Cuentas comparables"),num("Saldo")],
    filas:a.serie.map(p=>[fechaCorta(p.fecha),docCount(p.cuentas),celda(montoCobro(p.saldo),{barra:p.saldo==null?null:p.saldo/max})]),
    vacio:"Historial no disponible."
  },territorios];
}

export function informeCobranza({ filas, titulo, corte, fecha, seguimiento, analisis, formato, tasa, filtros=[] }, modo) {
  const total = filas.reduce((s, f) => s + (f.saldo || 0), 0);
  const doc = {
    titulo, tipo: "Cobranza", orientacion: "landscape", padronActualizado: fecha,
    subtitulo: "Documento interno de revisión. No autoriza suspensiones.",
    filtro: [["Corte", corte],...filtros], cifras: [[docCount(filas.length), "registros"], [montoCobro(total), "saldo conocido"]],
    secciones: [{
      titulo: "Detalle por abonado",
      columnas: [{ titulo: "Abonado" }, { titulo: "Clave" }, { titulo: "Titular" }, { titulo: "Barrio" },
        ...(seguimiento ? [{titulo:"Inicial", alinear:"num"}] : []),
        { titulo: "Saldo", alinear: "num" }, { titulo: seguimiento ? "Variación" : "Observación" }],
      filas: filas.map(f => [f.id || "—", f.clave || "—", f.nombre || "—", f.barrio || "—",
        ...(seguimiento ? [montoCobro(f.antes)] : []), montoCobro(f.saldo),
        seguimiento ? f.estado : [f.motivo, f.nota].filter(Boolean).join(" · ") || "—"])
    }],
    nota: seguimiento ? "Una reducción del saldo no acredita un pago. Verificá los movimientos de facturación." :
      "Verificá los datos y las gestiones previas antes de tomar decisiones."
  };
  if(analisis) {
    doc.cifras.push([montoCobro(analisis.media),"saldo promedio"],[montoCobro(analisis.cambio),"cambio vs. anterior · "+docCount(analisis.comparables)+" cuentas"]);
    doc.secciones=seccionesFinancieras(analisis,formato,tasa);
    doc.nota="Las estimaciones son escenarios sobre el saldo seleccionado. Una disminución no acredita un pago.";
  } else if(seguimiento) {
    const b=balance(filas);
    doc.cifras.push([docCount(b.n),"comparables"],[b.n?montoCobro(b.cambio):"—","variación neta"]);
    doc.secciones[0].columnas.push(num("Cambio"));
    doc.secciones[0].filas.forEach((r,i)=>r.push(filas[i].saldo==null?"—":montoCobro(filas[i].saldo-filas[i].antes)));
  } else if(filas.some(f=>f.capital!=null)) {
    doc.secciones[0].columnas.splice(4,0,num("Capital"),num("Intereses"));
    doc.secciones[0].filas.forEach((r,i)=>r.splice(4,0,montoCobro(filas[i].capital),montoCobro(filas[i].intereses)));
  }
  return modo === "whatsapp" ? descargarPdfPadron(doc, true) : salidaPadron(doc, modo);
}
