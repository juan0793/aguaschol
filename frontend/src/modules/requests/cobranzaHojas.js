// Hojas de Cobranza en carta: texto, números y líneas finas, sin recuadros ni fondos.
// Recibe un jsPDF en milímetros y `letra(peso)`; no toca el navegador, así se prueba en Node.
const NEGRO=[18,35,47], GRIS=[75,93,108], LINEA=[222,229,235], GUIA=[158,172,184];
const X=10.6, ALTO_FILA=5.05, ENTRE=3.15;

const numero=new Intl.NumberFormat("es-HN",{minimumFractionDigits:2,maximumFractionDigits:2});
const entero=new Intl.NumberFormat("es-HN",{maximumFractionDigits:0});
export const monto=n=>n==null?"—":(n<0?"-":"")+numero.format(Math.abs(n)/100);
export const L=n=>n==null?"Sin dato":(n<0?"-":"")+"L "+numero.format(Math.abs(n)/100);
export const redondo=n=>"L "+entero.format(Math.round(n/100));
export const cantidad=n=>entero.format(n);
const NOTA="Uso interno. Una baja del saldo no confirma un pago.";

export function crearHojas(pdf,{letra,logo=null,fecha,titulo,nota=NOTA}) {
  const ancho=pdf.internal.pageSize.getWidth(), alto=pdf.internal.pageSize.getHeight();
  const util=ancho-X*2, fondo=alto-11.5;
  const limpio=s=>String(s??"").replace(/[\u00a0\u202f\u2009]/g," ");
  const fijar=(peso,tam,color=NEGRO)=>{ letra(peso); pdf.setFontSize(tam).setTextColor(...color); };
  const medir=(s,peso,tam)=>{ letra(peso); return pdf.setFontSize(tam).getTextWidth(limpio(s)); };
  function texto(s,x,y,{peso="normal",tam=7.4,color=NEGRO,alinear="left",cabe=null,recortar=false}={}) {
    let v=limpio(s), t=tam;
    if(cabe) {
      // Un monto se achica para no pisar la columna vecina; un nombre se recorta.
      if(recortar) { if(medir(v,peso,t)>cabe) { while(v.length>1 && medir(v+"…",peso,t)>cabe) v=v.slice(0,-1); v=v.trimEnd()+"…"; } }
      else while(t>5 && medir(v,peso,t)>cabe) t-=.2;
    }
    fijar(peso,t,color);
    pdf.text(v,x,y,{align:alinear});
  }
  const raya=(y,color=NEGRO,grosor=.35,x=X,largo=util)=>pdf.setDrawColor(...color).setLineWidth(grosor).line(x,y,x+largo,y);

  function encabezado(y,titular,detalle) {
    if(logo) pdf.addImage(logo,"PNG",X,y,9,9,"logo","FAST");
    const x=X+(logo?11.6:0);
    texto(titular,x,y+4.8,{peso:"bold",tam:15,cabe:util-62});
    if(detalle) texto(detalle,x,y+8.9,{tam:7.9,color:GRIS,cabe:util-52,recortar:true});
    texto("Aguas de Choluteca",X+util,y+3.6,{tam:7.2,color:GRIS,alinear:"right"});
    texto(fecha,X+util,y+7.2,{tam:7.2,color:GRIS,alinear:"right"});
    return y+9;
  }
  function cifras(y,lista) {
    if(!lista?.length) return y+3;
    y+=3.4; raya(y,NEGRO,.4);
    const valores=lista.map(([rotulo,valor])=>({rotulo,valor,w:Math.max(medir(valor,"bold",11.4),medir(rotulo,"normal",7.5))}));
    const libre=(util-valores.reduce((n,v)=>n+v.w,0))/Math.max(1,valores.length-1);
    let x=X;
    valores.forEach((v,i)=>{
      const ultimo=i===valores.length-1 && i>0, px=ultimo?X+util:x, alinear=ultimo?"right":"left";
      texto(v.rotulo,px,y+4.4,{tam:7.5,color:GRIS,alinear});
      texto(v.valor,px,y+9.3,{peso:"bold",tam:11.4,alinear});
      x+=v.w+libre;
    });
    raya(y+12,GUIA,.2);
    return y+12;
  }
  function continuar() {
    pdf.addPage();
    texto(titulo,X,12.6,{peso:"semi",tam:7.6});
    texto(fecha,X+util,12.6,{tam:7.2,color:GRIS,alinear:"right"});
    return 14.6;
  }

  // columnas: {titulo,ancho,tipo:"num"|"gris"|"id"|"clave"|"nombre",fuerte}. Una con ancho 0 toma lo que sobra.
  function tabla(y,{titulo:rotulo,columnas,filas,total,vacio}) {
    const libres=columnas.filter(c=>!c.ancho).length;
    const suelto=(util-columnas.reduce((n,c)=>n+c.ancho,0))/Math.max(1,libres);
    let x=X;
    const cols=columnas.map((c,i)=>{ const w=c.ancho||suelto; const r={...c,w,x,izq:x+(i?1.3:0),der:x+w-(i===columnas.length-1?0:1.3)}; x+=w; return r; });
    const cabeza=y0=>{
      cols.forEach(c=>{ const num=c.tipo==="num"; texto(c.titulo,num?c.der:c.izq,y0+4.4,{peso:"semi",tam:7,color:GRIS,alinear:num?"right":"left",cabe:c.der-c.izq}); });
      raya(y0+6,NEGRO,.4); return y0+6;
    };
    if(rotulo) {
      if(y+22>fondo) y=continuar();
      texto(rotulo,X,y+5.4,{peso:"bold",tam:9.4}); y+=6;
    }
    y=cabeza(y);
    if(!filas.length) { texto(vacio||"Sin cuentas.",X,y+5,{color:GRIS}); return y+8; }
    filas.forEach((fila,i)=>{
      const celdas=fila.celdas||fila;
      const partes=cols.map((c,j)=>{
        if(c.tipo!=="nombre") return null;
        fijar("normal",7.35); const t=pdf.splitTextToSize(limpio(celdas[j]),c.der-c.izq).slice(0,3);
        fijar("normal",6.6); const n=fila.nota?pdf.splitTextToSize(limpio(fila.nota),c.der-c.izq).slice(0,3):[];
        return {t,n};
      });
      const lineas=Math.max(1,...partes.map(p=>p?p.t.length+p.n.length:1));
      const h=ALTO_FILA+(lineas-1)*ENTRE;
      if(y+h>fondo) y=cabeza(continuar());
      const base=y+3.45;
      cols.forEach((c,j)=>{
        const p=partes[j];
        if(p) { p.t.forEach((s,k)=>texto(s,c.izq,base+k*ENTRE,{tam:7.35})); p.n.forEach((s,k)=>texto(s,c.izq,base+(p.t.length+k)*ENTRE,{tam:6.6,color:GRIS})); return; }
        const num=c.tipo==="num";
        texto(celdas[j],num?c.der:c.izq,base,{tam:7.35,peso:c.fuerte?"bold":"normal",color:c.tipo==="gris"||c.gris||c.tipo==="clave"?GRIS:NEGRO,alinear:num?"right":"left",cabe:c.der-c.izq,recortar:!num&&c.tipo!=="id"&&c.tipo!=="clave"});
      });
      y+=h;
      // Cada cinco filas, una línea más marcada para no perder el renglón.
      raya(y,(i+1)%5?LINEA:GUIA,(i+1)%5?.15:.22);
    });
    if(total) {
      if(y+8>fondo) y=cabeza(continuar());
      raya(y,NEGRO,.4);
      cols.forEach((c,j)=>{ if(total[j]) texto(total[j],c.tipo==="num"?c.der:c.izq,y+5,{peso:"bold",tam:7.6,alinear:c.tipo==="num"?"right":"left",cabe:c.tipo==="num"?c.w-.8:null}); });
      y+=8;
    }
    return y+2;
  }

  // Tres columnas de "nombre … monto"; la tercera junta varios grupos. Todo en una hoja.
  function columnas(y,grupos,{margen=X,fondoLista=fondo}={}) {
    const hueco=6, w=(ancho-2*margen-hueco*(grupos.length-1))/grupos.length, h=6.05;
    grupos.forEach((secciones,g)=>{
      const x=margen+g*(w+hueco);
      let py=y;
      const fijas=secciones.slice(1).reduce((n,s)=>n+s.filas.length*h+13,0);
      secciones.forEach((s,k)=>{
        if(k) py+=6;
        const caben=Math.max(1,Math.floor((fondoLista-(k?0:fijas)-py-7)/h));
        const tono=[[8,104,86],[20,91,178],[16,55,84]][g] || NEGRO;
        texto(s.titulo,x,py+4.2,{peso:"bold",tam:10.5,color:tono}); raya(py+6,tono,.55,x,w); py+=6;
        (k?s.filas:s.filas.slice(0,caben)).forEach(([nombre,valor],i)=>{
          const m=medir(valor,"bold",7.5);
          texto(nombre,x,py+4,{tam:7.5,cabe:w-m-2.5,recortar:true});
          texto(valor,x+w,py+4,{peso:"bold",tam:7.5,alinear:"right"});
          py+=h; raya(py,(i+1)%5?LINEA:GUIA,(i+1)%5?.15:.22,x,w);
        });
        if(!s.filas.length) { texto(s.vacio||"Sin cuentas",x,py+4,{color:GRIS}); py+=h; }
      });
    });
  }

  // Un informe de cuenta ocupa un tercio de la hoja; entre dos hay una línea para cortar.
  function individuales(filas) {
    const tercio=(alto-9)/3;
    filas.forEach((f,i)=>{
      const lugar=i%3;
      if(i && !lugar) pdf.addPage();
      if(lugar) { pdf.setLineDashPattern([1.2,1],0); raya(4.5+lugar*tercio,GUIA,.25); pdf.setLineDashPattern([],0); }
      let y=encabezado(4.5+lugar*tercio+5.5,titulo,f.periodo);
      texto(f.nombre,X,y+8.2,{peso:"bold",tam:12.6,cabe:util});
      texto(["Abonado "+f.id,f.clave&&"Clave "+f.clave,f.barrio].filter(Boolean).join(" · "),X,y+12.8,{tam:8.8,color:GRIS,cabe:util,recortar:true});
      y+=16.5;
      const der=[X+util*.53,X+util*.765,X+util];
      ["Debía, "+f.desde,"Debe, "+f.hasta,"Abonó"].forEach((s,j)=>texto(s,der[j],y+3.6,{peso:"semi",tam:8.4,color:GRIS,alinear:"right"}));
      raya(y+5.4,NEGRO,.4); y+=5.4;
      f.filas.forEach(([nombre,...v])=>{ texto(nombre,X,y+5.1,{tam:9.4}); v.forEach((s,j)=>texto(s,der[j],y+5.1,{tam:9.4,alinear:"right"})); y+=7.5; raya(y,LINEA,.15); });
      raya(y,NEGRO,.4);
      texto("Total",X,y+6.4,{peso:"bold",tam:11}); f.total.forEach((s,j)=>texto(s,der[j],y+6.4,{peso:"bold",tam:11,alinear:"right"}));
      texto(f.cierre+" "+nota,X,y+13.2,{tam:7.3,color:GRIS,cabe:util});
    });
  }

  function pie() {
    const total=pdf.getNumberOfPages();
    for(let i=1;i<=total;i++) {
      pdf.setPage(i);
      texto(nota,X,alto-5.6,{tam:6.8,color:GRIS});
      texto(i+" de "+total,X+util,alto-5.6,{tam:6.8,color:GRIS,alinear:"right"});
    }
  }
  return { encabezado,cifras,tabla,columnas,individuales,pie,inicio:9 };
}
