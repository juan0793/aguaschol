// Hojas del Tablero: cartera en mora, mora por barrio, mora por servicio y la suma de los barrios
// elegidos. La cartera cabe en una hoja: los barrios que más deben y el resto en una línea.
import { formatCurrency } from "../../utils/currency.js";
import { celda, num, plural } from "../impresion/documento.js";
import { debtMetricLabel, sumDebtRows } from "./dashboardSelectors.js";

export const BARRIOS_EN_HOJA = 15;

const dinero = (valor) => formatCurrency(Number(valor || 0));
const entero = (valor) => Math.round(Number(valor || 0)).toLocaleString("en-US");
const parte = (valor, total) => (Number(total) ? `${((Number(valor || 0) / Number(total)) * 100).toFixed(1)} %` : "—");
const compacto = (valor) => {
  const abs = Math.abs(Number(valor || 0));
  const fijo = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (abs >= 1e6) return `L ${fijo(abs / 1e6)} M`;
  if (abs >= 1e4) return `L ${fijo(abs / 1e3)} mil`;
  return `L ${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
};

// "−L 6.2 M (−2.6 %)" con el signo de verdad, no un guion.
export const cambioTexto = (cambio, antes, { dinero: esDinero = true } = {}) => {
  const valor = Number(cambio || 0);
  if (!valor) return "sin cambio";
  const signo = valor > 0 ? "+" : "−";
  return `${signo}${esDinero ? compacto(valor) : entero(Math.abs(valor))}${Number(antes) ? ` (${signo}${Math.abs((valor / Number(antes)) * 100).toFixed(1)} %)` : ""}`;
};

// Los barrios que entran en la hoja y el resto sumado en una línea, para que el total cuadre.
export const barriosDeLaHoja = (barrios = [], limite = BARRIOS_EN_HOJA) => {
  const ordenados = barrios.filter((item) => Number(item.debt?.total || 0) > 0)
    .sort((a, b) => Number(b.debt.total) - Number(a.debt.total) || String(a.name).localeCompare(String(b.name), "es"));
  const resto = ordenados.slice(limite);
  return { visibles: ordenados.slice(0, limite), resto: resto.length ? { cantidad: resto.length, ...sumDebtRows(resto) } : null, total: sumDebtRows(ordenados), cantidad: ordenados.length };
};

const BARRIO = { titulo: "Barrio", fuerte: true }, N = { titulo: "#", alinear: "suave", ancho: 9 };
const MORA_ALTA = "Mora alta: cuentas que deben L 1,000 o más.";
const montos = (mora) => [entero(mora?.deudores), entero(mora?.criticos), dinero(mora?.capital), dinero(mora?.intereses), dinero(mora?.total)];
const COLUMNAS_MORA = [num("Con mora"), num("Mora alta"), num("Capital"), num("Intereses"), { ...num("Mora total"), fuerte: true }];

export const hojaCartera = ({ debt = {}, padron = {}, servicios = [], barrios = [], previos = null, fecha = "", lote = "" } = {}) => {
  const total = Number(debt.total || 0), capital = Number(debt.capital || 0), intereses = Number(debt.intereses || 0);
  const deudores = Number(debt.deudores || 0), criticos = Number(debt.criticos || 0), cuentas = Number(padron.records || 0), alDia = Math.max(0, cuentas - deudores);
  const { visibles, resto, total: suma, cantidad } = barriosDeLaHoja(barrios);
  const cambio = (clave) => (previos?.[clave] ? cambioTexto(previos[clave].cambio, previos[clave].antes, { dinero: clave === "total" }) : "—");
  return {
    titulo: "Cartera en mora",
    detalle: [fecha && `Saldos al ${fecha}`, lote && `lote ${lote}`].filter(Boolean).join(" · "),
    archivo: "cartera-en-mora",
    reportType: "tablero-cartera",
    cifras: [
      [dinero(total), "Mora total", previos?.total ? `${cambio("total")} desde el lote anterior` : ""],
      [dinero(capital), "Capital", parte(capital, total)], [dinero(intereses), "Intereses", parte(intereses, total)]
    ],
    secciones: [
      {
        titulo: "Cuentas",
        columnas: [{ titulo: "Cuentas", fuerte: true }, num("Cantidad"), num("Parte"), previos && num("Contra el lote anterior")].filter(Boolean),
        filas: [
          ["Registradas", entero(cuentas), "", cambio("padron")], ["Con mora", entero(deudores), parte(deudores, cuentas), cambio("mora")],
          ["Con mora alta", entero(criticos), parte(criticos, cuentas), cambio("critica")], ["Al día", entero(alDia), parte(alDia, cuentas), "—"]
        ].map((fila) => (previos ? fila : fila.slice(0, 3)))
      },
      servicios.length > 0 && {
        titulo: "Mora por servicio",
        columnas: [{ titulo: "Servicio", fuerte: true }, num("Activos"), num("Inactivos"), num("Sin dato"), num("Mora"), num("Parte")],
        filas: [...servicios].sort((a, b) => Number(b.debt || 0) - Number(a.debt || 0)).map((s) => [s.label, entero(s.active), entero(s.inactive), entero(s.unknown), dinero(s.debt), parte(s.debt, total)])
      },
      visibles.length > 0 && {
        titulo: "Barrios con más mora",
        detalle: resto ? `${visibles.length} de ${cantidad}` : plural(cantidad, "barrio", "barrios"),
        columnas: [N, BARRIO, ...COLUMNAS_MORA, num("Parte")],
        filas: [
          ...visibles.map((item, i) => [i + 1, item.name, ...montos(item.debt), parte(item.debt?.total, suma.total)]),
          ...(resto ? [["", celda(`Otros ${plural(resto.cantidad, "barrio", "barrios")}`, { cero: true }), ...montos(resto), parte(resto.total, suma.total)]] : [])
        ],
        pie: ["", "Total", ...montos(suma), "100 %"]
      }
    ],
    nota: [
      capital ? `Por cada L 1.00 de capital se deben L ${(intereses / capital).toFixed(2)} de intereses. Promedio por cuenta con mora: ${dinero(deudores ? total / deudores : 0)}.` : "",
      `${MORA_ALTA} Una cuenta puede tener varios servicios: su mora no se suma entre ellos.${previos?.lote?.codigo ? ` Lote anterior: ${previos.lote.codigo}.` : ""}`
    ].filter(Boolean)
  };
};

export const hojaRanking = ({ rows = [], metric = "total", selectedBarrios = [], fecha = "" } = {}) => {
  const total = sumDebtRows(rows);
  return {
    titulo: "Mora por barrio",
    detalle: fecha ? `Saldos al ${fecha}` : "",
    filtro: [["Orden", debtMetricLabel(metric)]],
    archivo: "mora-por-barrio",
    reportType: "tablero-mora-barrios",
    cifras: [[dinero(total.total), "Mora total"], [entero(total.deudores), "Cuentas con mora"], [entero(rows.length), rows.length === 1 ? "Barrio" : "Barrios"]],
    secciones: [{
      columnas: [N, BARRIO, num("Cuentas"), ...COLUMNAS_MORA, num("Parte")],
      filas: rows.map((item, i) => [
        i + 1, celda(item.name, { detalle: selectedBarrios.includes(item.name) ? "Elegido en la pantalla" : "" }), entero(item.records), ...montos(item.debt),
        celda(parte(item.debt?.total, total.total), { barra: total.total ? Number(item.debt?.total || 0) / Math.max(1, ...rows.map((r) => Number(r.debt?.total || 0))) : null })
      ]),
      pie: ["", "Total", entero(total.records), ...montos(total), rows.length ? "100 %" : "0 %"],
      vacio: "Ningún barrio tiene mora."
    }],
    nota: MORA_ALTA
  };
};

export const hojaSumaBarrios = ({ filas = [], suma = {}, servicios = [], fecha = "" }) => ({
  titulo: "Suma de barrios elegidos",
  detalle: [plural(filas.length, "barrio", "barrios"), fecha && `saldos al ${fecha}`].filter(Boolean).join(" · "),
  archivo: "suma-de-barrios",
  reportType: "tablero-suma-barrios",
  cifras: [[dinero(suma.total), "Mora total"], [dinero(suma.capital), "Capital"], [dinero(suma.intereses), "Intereses"], [entero(suma.records), "Abonados"]],
  secciones: [
    {
      titulo: "Por barrio",
      columnas: [BARRIO, num("Abonados"), ...COLUMNAS_MORA],
      filas: filas.map((fila) => [fila.name, entero(fila.records), ...montos(fila.debt)]),
      pie: ["Total", entero(suma.records), ...montos(suma)]
    },
    servicios.length > 0 && {
      titulo: "Servicios",
      columnas: [{ titulo: "Servicio", fuerte: true }, num("Activos"), num("Inactivos"), num("Sin dato"), num("Mora")],
      filas: servicios.map((s) => [s.label, entero(s.active), entero(s.inactive), entero(s.unknown), dinero(s.debt)])
    }
  ],
  nota: `${MORA_ALTA} Una cuenta puede tener varios servicios: su mora no se suma entre ellos.`
});

export const hojaServicio = ({ servicio, barrios = [], cuentas = [], fecha = "" }) => ({
  titulo: `Mora con ${String(servicio.label).toLowerCase()}`,
  detalle: fecha ? `Saldos al ${fecha}` : "",
  archivo: `mora-${servicio.label}`,
  reportType: "tablero-mora-servicio",
  cifras: [[dinero(servicio.debt), "Mora"], [entero(servicio.active), "Activos"], [entero(servicio.inactive), "Inactivos"], [entero(servicio.unknown), "Sin dato"]],
  secciones: [
    {
      titulo: "Por barrio",
      columnas: [BARRIO, num("Cuentas"), num("Mora alta"), num("Mora")],
      filas: barrios.map((fila) => [fila.barrio, entero(fila.cuentas), entero(fila.criticos), dinero(fila.deuda)])
    },
    cuentas.length > 0 && {
      titulo: "Cuentas con mora",
      detalle: plural(cuentas.length, "cuenta", "cuentas"),
      columnas: [{ titulo: "Nombre", fuerte: true }, { titulo: "Barrio" }, { titulo: "Clave o abonado", alinear: "mono" }, num("Mora")],
      filas: cuentas.map((cuenta) => [cuenta.nombre, cuenta.barrio_colonia, cuenta.clave_catastral || cuenta.abonado, dinero(cuenta.deuda)]),
      pie: ["Total", "", "", dinero(cuentas.reduce((total, cuenta) => total + Number(cuenta.deuda || 0), 0))]
    }
  ],
  nota: MORA_ALTA
});
