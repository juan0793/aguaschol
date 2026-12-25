// Solares baldíos: la lista de la pantalla, los elegidos, sus facturas no entregadas y la ficha de uno.
import { celda, num, plural } from "../../impresion/documento";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import { FUENTES, barrioDe, cuentaLinea, etiquetaSolar, sabemosDe, serviciosTexto } from "../utils/solares";
import { ESTADOS_DOCUMENTO, descripcionSolar, filaCiclo, motivoTexto, resumenFacturas, tomadoComoBaldio, tomadoCorto, totalesElegidos, ubicacionPartes } from "../utils/solaresFicha";

const NUMERO = { titulo: "#", alinear: "suave", ancho: 8 };
const REVISAR = "Por revisar";
const porRevisar = (solar) => (solar.certeza === "por_revisar" ? REVISAR : "");
const MONTOS = [num("Capital"), num("Mora"), { ...num("Saldo"), fuerte: true }];
const montos = (saldo, hay = true) => ["capital", "mora", "total"].map((campo) => (hay ? formatLempiras(saldo?.[campo]) : celda("—", { cero: true })));

export function hojaSolares({ filtros, totales, lista, verSaldo, orden }) {
  return {
    titulo: "Solares baldíos",
    detalle: "Predios sin construcción identificados al repartir facturas, en campo y por administración",
    filtro: [...filtros.map((filtro) => [filtro.rotulo, filtro.valor]), ["Orden", orden]],
    archivo: "solares-baldios",
    reportType: "entregas-solares",
    orientacion: "landscape",
    cifras: [
      [formatNumber(totales.total), "Solares"], [formatNumber(totales.confirmados), "Confirmados"], [formatNumber(totales.con_saldo), "Con saldo"], [formatNumber(totales.con_agua), "Con agua activa"],
      [formatNumber(totales.sin_padron), "Fuera del padrón"], ...(verSaldo ? [[formatLempiras(totales.saldo), "Saldo"]] : [])
    ],
    secciones: [
      { lado: [
        { titulo: "Por barrio", columnas: [{ titulo: "Barrio" }, num("Solares"), ...(verSaldo ? [num("Saldo")] : [])], filas: totales.por_barrio.slice(0, 10).map((fila) => [fila.barrio, formatNumber(fila.n), ...(verSaldo ? [formatLempiras(fila.saldo)] : [])]) },
        verSaldo && { titulo: "Por saldo", columnas: [{ titulo: "Rango" }, num("Solares"), num("Suma")], filas: totales.por_rango.map((rango) => [rango.etiqueta, formatNumber(rango.n), formatLempiras(rango.saldo)]) },
        { titulo: "Cómo se identificó", columnas: [{ titulo: "Origen" }, num("Solares")], filas: FUENTES.map((fuente) => [fuente.etiqueta, formatNumber(totales.por_fuente[fuente.codigo])]) }
      ] },
      {
        titulo: "Lista de solares",
        columnas: [NUMERO, { titulo: "Clave o abonado", alinear: "mono", fuerte: true }, { titulo: "Nombre" }, ...(verSaldo ? MONTOS : []), { titulo: "Servicios" }, { titulo: "Lo que sabemos", alinear: "suave" }],
        filas: lista.map((solar, i) => [
          i + 1, celda(etiquetaSolar(solar), { detalle: porRevisar(solar) }), celda(solar.nombre || (solar.cuentas.length ? "Sin nombre" : "No está en el padrón"), { detalle: cuentaLinea(solar) }),
          ...(verSaldo ? montos(solar.saldo, solar.cuentas.length) : []), serviciosTexto(solar), sabemosDe(solar).slice(0, 3).join("\n")
        ]),
        pie: ["", "Total", plural(totales.total, "solar", "solares"), ...(verSaldo ? [formatLempiras(totales.capital), formatLempiras(totales.mora), formatLempiras(totales.saldo)] : []), "", ""]
      }
    ],
    nota: "Un solar puede tener varios orígenes. «Por revisar»: solo lo dice una observación del técnico. El saldo es el del padrón vigente."
  };
}

export function hojaSolaresElegidos({ lista, verSaldo }) {
  const totales = totalesElegidos(lista), revisar = totales.n - totales.confirmados;
  return {
    titulo: "Solares baldíos elegidos",
    detalle: "Predios tomados como solar baldío (sin construcción) en Control de entregas",
    archivo: "solares-baldios-elegidos",
    reportType: "entregas-solares-elegidos",
    cifras: [[formatNumber(totales.n), "Solares"], [formatNumber(totales.confirmados), "Confirmados"], ...(verSaldo ? [[formatLempiras(totales.mora), "Mora"], [formatLempiras(totales.total), "Deuda total"]] : [])],
    secciones: [{
      columnas: [NUMERO, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Descripción" }, { titulo: "Barrio" }, { titulo: "Tomado como baldío" }, ...(verSaldo ? [num("Mora"), { ...num("Deuda"), fuerte: true }] : [])],
      filas: lista.map((solar, i) => {
        const { nombre, cuenta, observacion } = descripcionSolar(solar);
        const [, mora, total] = montos(solar.saldo, solar.cuentas.length);
        return [
          i + 1, etiquetaSolar(solar), celda(nombre, { detalle: [cuenta, solar.cuentas.length && `Servicios: ${serviciosTexto(solar)}`, observacion].filter(Boolean).join("\n") }),
          barrioDe(solar), celda(tomadoCorto(solar) || "—", { detalle: porRevisar(solar) }), ...(verSaldo ? [mora, total] : [])
        ];
      }),
      pie: ["", "Total", plural(totales.n, "solar", "solares"), "", "", ...(verSaldo ? [formatLempiras(totales.mora), formatLempiras(totales.total)] : [])]
    }],
    nota: revisar ? `${plural(revisar, "está", "están")} por revisar: solo lo dice una observación del técnico.` : ""
  };
}

export function hojaSolaresFacturas({ filas, barrio, motivos = [] }) {
  const resumen = resumenFacturas(filas);
  return {
    titulo: "Facturas no entregadas de solares",
    detalle: `${barrio || "Todos los barrios"}${resumen.desde ? ` · ${formatDate(resumen.desde)} al ${formatDate(resumen.hasta)}` : ""}`,
    archivo: `solares-facturas-no-entregadas-${barrio || "todos"}`,
    reportType: "entregas-solares-facturas",
    cifras: [[formatNumber(resumen.n), "Facturas"], [formatNumber(resumen.como_solar), "Como solar"], [formatNumber(resumen.solares), "Solares"]],
    secciones: [
      { titulo: "Por técnico", texto: resumen.por_tecnico.map((fila) => `${fila.tecnico} ${formatNumber(fila.n)}`).join("  ·  ") },
      {
        titulo: "Facturas",
        columnas: [NUMERO, { titulo: "Fecha", alinear: "mono" }, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Nombre" }, !barrio && { titulo: "Barrio" }, { titulo: "Técnico" }, { titulo: "Motivo" }, { titulo: "Estado", alinear: "suave" }].filter(Boolean),
        filas: filas.map((fila, i) => [
          i + 1, formatDate(fila.fecha), etiquetaSolar(fila.solar), celda(fila.solar.nombre || "—", { detalle: fila.solar.abonado ? `Abonado ${fila.solar.abonado}` : "" }), !barrio && barrioDe(fila.solar), fila.tecnico || "—",
          celda(motivoTexto(fila.motivo, motivos), { detalle: fila.observacion ? `«${fila.observacion}»` : "" }), ESTADOS_DOCUMENTO[fila.estado] || fila.estado || "—"
        ].filter((valor) => valor !== false))
      }
    ]
  };
}

const cambio = (valor) => (valor == null ? "—" : `${valor > 0 ? "+" : valor < 0 ? "−" : ""}${formatLempiras(Math.abs(valor))}`);

export function hojaSolarFicha({ ficha, motivos = [], verSaldo }) {
  const { solar, ciclos, resumen, ubicacion } = ficha;
  const lugar = ubicacionPartes(ubicacion);
  const mayor = Math.max(1, ...ciclos.map((ciclo) => Number(ciclo.deuda?.total || 0)));
  const conSaldo = verSaldo && solar.cuentas.length > 0;
  return {
    titulo: "Ficha de solar baldío",
    detalle: `${etiquetaSolar(solar)} · ${barrioDe(solar)} · ${porRevisar(solar) || "Confirmado"}`,
    archivo: `solar-baldio-${etiquetaSolar(solar)}`,
    reportType: "entregas-solar-ficha",
    cifras: [
      ...(conSaldo ? [[formatLempiras(solar.saldo?.total), "Deuda hoy", `capital ${formatLempiras(solar.saldo?.capital)} + mora ${formatLempiras(solar.saldo?.mora)}`]] : []),
      ...(verSaldo && resumen.crecimiento != null ? [[cambio(resumen.crecimiento), "Cambio de la deuda"]] : []),
      [`${formatNumber(resumen.sin_entregar)} de ${formatNumber(resumen.ciclos)}`, "Ciclos sin entregar"], [formatNumber(resumen.como_solar), "Ciclos como solar"]
    ],
    secciones: [
      { columnas: 3, datos: [
        ["Nombre", solar.nombre || (solar.cuentas.length ? "Sin nombre en el padrón" : "No está en el padrón")], ["Clave", solar.clave], ["Abonado", solar.cuentas.map((cuenta) => cuenta.abonado).filter(Boolean).join(", ") || solar.abonado],
        ["Servicios activos", serviciosTexto(solar)], ["Coordenadas", lugar.coordenadas], ["Origen de la ubicación", lugar.fuente], ["Responsables", resumen.tecnicos.join(", ")]
      ] },
      { titulo: "Por qué se tomó como solar baldío", lista: [...tomadoComoBaldio(solar), solar.certeza === "por_revisar" ? "Por revisar: solo lo dice una observación del técnico; nadie eligió el motivo «Solar baldío»." : ""].filter(Boolean) },
      {
        titulo: "Ciclo por ciclo",
        columnas: [{ titulo: "Ciclo", fuerte: true }, { titulo: "Factura" }, { titulo: "Responsable" }, { titulo: "Motivo", alinear: "suave" }, ...(verSaldo ? [num("Capital"), num("Mora"), num("Deuda"), num("Cambio")] : [])],
        filas: ciclos.map((ciclo) => {
          const fila = filaCiclo(ciclo, motivos);
          return [
            celda(ciclo.etiqueta, { detalle: ciclo.en_curso ? "padrón vigente" : ciclo.padron ? `padrón del ${formatDate(ciclo.padron)}` : "" }),
            celda(fila.factura, { detalle: fila.fecha ? `${fila.fecha}${ciclo.lote_id ? ` · lote #${ciclo.lote_id}` : ""}` : "" }), fila.tecnico || "—", fila.detalle || "—",
            ...(verSaldo ? [...montos(ciclo.deuda, ciclo.deuda).slice(0, 2), ciclo.deuda ? celda(formatLempiras(ciclo.deuda.total), { negrita: true, barra: Number(ciclo.deuda.total) / mayor }) : celda("—", { cero: true }), cambio(ciclo.aumento)] : [])
          ];
        })
      }
    ],
    nota: `«Entregada» se deduce: el barrio tuvo un lote cerrado y la cuenta no quedó de sobrante.${verSaldo ? " La deuda de cada ciclo es la del padrón importado hasta su cierre; «—» quiere decir que no hay copia de ese ciclo." : ""}`
  };
}
