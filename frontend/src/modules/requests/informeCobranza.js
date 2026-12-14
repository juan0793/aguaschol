import { docMoney, docCount, salidaPadron, descargarPdfPadron } from "./padronDocumento";

export const montoCobro = n => n == null ? "Sin dato" : docMoney(n / 100);

export function informeCobranza({ filas, titulo, corte, fecha, seguimiento }, modo) {
  const total = filas.reduce((s, f) => s + (f.saldo || 0), 0);
  const doc = {
    titulo, tipo: "Cobranza", orientacion: "landscape", padronActualizado: fecha,
    subtitulo: "Documento interno de revisión. No autoriza suspensiones.",
    filtro: [["Corte", corte]], cifras: [[docCount(filas.length), "registros"], [montoCobro(total), "saldo conocido"]],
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
  return modo === "whatsapp" ? descargarPdfPadron(doc, true) : salidaPadron(doc, modo);
}
