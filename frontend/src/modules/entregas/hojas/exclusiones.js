// Exclusiones de entrega con lo que se ve en pantalla.
import { celda, num, plural } from "../../impresion/documento";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import { cuentaTexto, entregaTexto } from "../utils/exclusiones";

export function hojaExclusiones({ ciclo, filtros, totales, lista, verSaldo }) {
  const estado = totales.por_estado;
  const monto = (saldo, campo) => (saldo ? formatLempiras(saldo[campo]) : celda("—", { cero: true }));
  return {
    titulo: "Exclusiones de entrega",
    detalle: `Cuentas que entrega otro departamento · ciclo del ${formatDate(ciclo.desde)} al ${formatDate(ciclo.hasta)}`,
    filtro: filtros.map((filtro) => [filtro.rotulo, filtro.valor]),
    archivo: `exclusiones-ciclo-${ciclo.desde || "inicio"}`,
    reportType: "entregas-exclusiones",
    orientacion: verSaldo ? "landscape" : "portrait",
    cifras: [
      [formatNumber(totales.total), "Excluidas"], [formatNumber(estado.ENTREGADA + estado.REENTREGADA), "Entregadas por técnico"], [formatNumber(estado.SOBRANTE), "Sin entregar"],
      [formatNumber(estado.SIN_LOTE + estado.LOTE_ABIERTO + estado.SIN_BARRIO), "Sin lote"], ...(verSaldo ? [[formatLempiras(totales.saldo), "Saldo"]] : [])
    ],
    secciones: [{
      columnas: [
        { titulo: "#", alinear: "suave", ancho: 7 }, { titulo: "Abonado o clave", alinear: "mono", fuerte: true }, { titulo: "Nombre" },
        ...(verSaldo ? [num("Capital"), num("Mora"), { ...num("Saldo"), fuerte: true }] : []), { titulo: "Este ciclo" }, { titulo: "Motivo" }
      ],
      filas: lista.map((item, i) => {
        const cuenta = cuentaTexto(item), entrega = entregaTexto(item);
        return [
          i + 1, celda(item.valor, { detalle: item.tipo === "CLAVE" ? "Clave" : "Abonado" }), celda(cuenta.nombre, { detalle: cuenta.linea || "" }),
          ...(verSaldo ? ["capital", "mora", "total"].map((campo) => monto(item.saldo, campo)) : []),
          celda(entrega.etiqueta, { detalle: [entrega.detalle, entrega.antes].filter(Boolean).join(" · "), tono: ["ENTREGADA", "REENTREGADA"].includes(entrega.codigo) ? "ocre" : "" }),
          item.nota || "Otro departamento"
        ];
      }),
      pie: ["", "Total", plural(totales.total, "cuenta", "cuentas"), ...(verSaldo ? [formatLempiras(totales.capital), formatLempiras(totales.mora), formatLempiras(totales.saldo)] : []), "", ""]
    }],
    nota: "Una factura entregada no deja registro propio: si el barrio tuvo un lote cerrado y la cuenta no quedó de sobrante, el técnico la contó como entregada."
  };
}
