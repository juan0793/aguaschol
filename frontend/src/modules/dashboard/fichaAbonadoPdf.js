import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { saveReportPdf } from "../../utils/printDocument.js";
import { servicios } from "./cortes.js";

const formato = new Intl.NumberFormat("en-US", { minimumFractionDigits:2, maximumFractionDigits:2 });
const dinero = n => n == null ? "Sin dato" : "L " + formato.format(n / 100);
const fecha = c => c.etiqueta || (c.fecha ? new Date(c.fecha).toLocaleDateString("es-HN", {
  day:"numeric", month:"short", year:"numeric", timeZone:"America/Tegucigalpa"
}) : c.codigo);
const azul = [13,51,83];
const gris = [75,99,118];

function dibujarFicha(doc,{ fila, cortes, actual, anterior, incompleto }) {
  const titulo = "Ficha de abonado " + fila.nombre;
  const texto = (s,x,y,size=10,bold=false,color=azul,align="left") => {
    doc.setFont("helvetica",bold ? "bold" : "normal").setFontSize(size).setTextColor(...color);
    doc.text(String(s),x,y,{align});
  };
  const encabezado = () => {
    texto("Aguas de Choluteca",36,36,13,true);
    texto(titulo,576,36,11,true,azul,"right");
    doc.setDrawColor(25,104,158).setLineWidth(1.5).line(36,47,576,47);
  };
  encabezado();
  const titular = fila.titular === null ? "Varios nombres registrados" : fila.titular || "Nombre sin registrar";
  const lineas = doc.setFont("helvetica","bold").setFontSize(16).splitTextToSize(titular,535);
  let y = 71;
  for (const linea of lineas) { texto(linea,36,y,16,true); y += 18; }
  for (const [campo,valor] of [
    ["Clave catastral",fila.clave === null ? "Varias claves" : fila.clave || "Sin registrar"],
    ["Barrio o colonia",fila.barrio || "Varios barrios"],
    ["Servicios activos",fila.servicios?.map(id=>servicios[id]).filter(Boolean).join(" · ") || "Sin servicios activos registrados"]
  ]) {
    texto(campo,36,y,10,false,gris);
    for (const linea of doc.setFontSize(10).splitTextToSize(valor,425)) {
      texto(linea,144,y); y += 14;
    }
  }
  y += 6;
  doc.setFillColor(238,245,250).rect(36,y,540,73,"F");
  texto("Saldo al "+fecha(actual),48,y+16);
  texto(dinero(fila.total),48,y+39,17,true);
  texto(fila.reincidente ? "Reincidente" : fila.total>0 ? "En mora" : "Al día",564,y+16,10,true,azul,"right");
  texto("Capital   "+dinero(fila.capital),564,y+34,10,false,azul,"right");
  texto("Intereses   "+dinero(fila.intereses),564,y+50,10,false,azul,"right");
  const delta = fila.antes == null ? null : fila.total-fila.antes;
  texto(anterior && delta != null ? "Cambio desde el "+fecha(anterior)+"    "+(delta>0?"+":"")+dinero(delta) : "Sin saldo comparable",48,y+60,9,false,gris);
  y += 96;
  texto("Historial de saldos",36,y,12,true);
  texto(cortes.length+" cortes"+(incompleto ? " · Historial incompleto" : ""),576,y,10,false,gris,"right");
  autoTable(doc,{
    startY:y+9, margin:{left:36,right:36,top:60,bottom:45},
    head:[["Corte","Lote","Saldo"]],
    body:cortes.map((c,i)=>[fecha(c),c.codigo,c.datos === null ? "No disponible" : dinero(fila.serie[i])]),
    theme:"plain", styles:{fontSize:9,cellPadding:5,textColor:azul},
    headStyles:{fillColor:azul,textColor:255},
    alternateRowStyles:{fillColor:[246,249,251]},
    columnStyles:{0:{cellWidth:145},2:{cellWidth:120,halign:"right"}},
    didParseCell:({section,row,column,cell})=>{
      if (column.index===2) cell.styles.halign="right";
      if (section==="body" && cortes[row.index].codigo===actual.codigo) {
        cell.styles.fillColor=[218,235,249];
        cell.styles.fontStyle="bold";
      }
    },
    willDrawPage:({pageNumber})=>{ if(pageNumber>1) encabezado(); }
  });
}

export function crearFichaPdf(datos) {
  const fichas = Array.isArray(datos) ? datos : [datos];
  if (!fichas.length) throw new Error("Seleccioná al menos un abonado.");
  const doc = new jsPDF({ unit:"pt", format:"letter", compress:true });
  doc.setProperties({title:fichas.length===1 ? "Ficha de abonado "+fichas[0].fila.nombre : "Fichas de abonados"});
  fichas.forEach((ficha, i)=>{
    if (i) doc.addPage();
    dibujarFicha(doc,ficha);
  });
  const paginas = doc.getNumberOfPages();
  doc.setFont("helvetica","normal").setFontSize(8).setTextColor(...gris);
  for (let i=1;i<=paginas;i++) {
    doc.setPage(i);
    doc.text("Sin dato indica ausencia del abonado en ese corte. El fondo azul identifica el corte elegido.",36,766);
    doc.text(i+" / "+paginas,576,766,{align:"right"});
  }
  return doc;
}

export async function exportarFicha(datos, accion) {
  const doc = crearFichaPdf(datos);
  const varias = Array.isArray(datos);
  const nombre = varias ? "Fichas-abonados-"+datos.length : "Ficha-abonado-"+datos.fila.nombre.replace(/[^\w-]/g,"-");
  if (accion === "whatsapp") {
    const archivo = new File([doc.output("blob")],nombre+".pdf",{type:"application/pdf"});
    if (navigator.share && navigator.canShare?.({ files:[archivo] })) {
      try {
        await navigator.share({files:[archivo]});
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    return "adjuntar";
  }
  if (accion !== "imprimir") {
    saveReportPdf(doc,nombre,{title:varias ? "Fichas de abonados" : "Ficha de abonado "+datos.fila.nombre,reportType:"ficha-abonado"});
    return;
  }
  const url = URL.createObjectURL(doc.output("blob"));
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden","true");
  marco.style.cssText="position:fixed;width:1px;height:1px;bottom:0;opacity:0;pointer-events:none;border:0";
  const limpiar = () => { marco.remove(); URL.revokeObjectURL(url); };
  await new Promise((resolve,reject)=>{
    const espera = setTimeout(()=>{ limpiar(); reject(new Error("Impresión no disponible")); },15000);
    marco.onload = ()=>{
      clearTimeout(espera);
      try {
        marco.contentWindow.print();
        setTimeout(limpiar,120000);
        resolve();
      } catch(error) { limpiar(); reject(error); }
    };
    marco.onerror = ()=>{ clearTimeout(espera); limpiar(); reject(new Error("Impresión no disponible")); };
    marco.src=url;
    document.body.append(marco);
  });
}
