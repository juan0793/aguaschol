import ExcelJS from "exceljs";

export async function libroCobranza(filas,corte,notas,reporte) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("Cobranza",{views:[{state:"frozen",ySplit:2}]});
  hoja.columns = [16,38,21,30,19,19,20,45].map(width=>({width}));
  hoja.mergeCells("A1:H1");
  hoja.getCell("A1").value = "Aguas de Choluteca   /   Cobranza   /   "+corte+(reporte?"   /   Seguimiento #"+Number(reporte):"");
  hoja.addRow(["Abonado","Titular","Clave","Barrio",...(reporte?["Inicial","Cambio"]:["Capital","Intereses"]),"Saldo actual",reporte?"Estado":"Observación"]);
  for (const i of [1,2]) {
    const row=hoja.getRow(i);
    row.height=i===1?30:22;
    row.eachCell(cell=>{
      cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:i===1?"FF102F4D":"FF176493"}};
      cell.font={name:"Calibri",bold:true,color:{argb:"FFFFFFFF"},size:i===1?14:11};
    });
  }
  const l = n=>n==null?null:n/100;
  for (const f of filas) {
    const partes = reporte ? [l(f.antes),f.saldo==null?null:l(f.saldo-f.antes)] : [l(f.capital),l(f.intereses)];
    hoja.addRow([f.id,f.nombre,f.clave,f.barrio,...partes,l(f.saldo),
      reporte?f.estado:[f.motivo,notas.get(f.id)?.nota].filter(Boolean).join(" · ")]);
  }
  hoja.autoFilter="A2:H"+hoja.rowCount;
  const fin=hoja.rowCount;
  hoja.addRow(["Total visible",null,null,null,...["E","F","G"].map(c=>({formula:"SUBTOTAL(109,"+c+"3:"+c+fin+")"}))]).font={bold:true};
  for (const c of [5,6,7]) hoja.getColumn(c).numFmt='"L " #,##0.00;[Red]-"L " #,##0.00';
  return libro.xlsx.writeBuffer();
}
