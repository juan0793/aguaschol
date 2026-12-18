// Textos y cifras de "Buscar clave" (sin React, con pruebas).

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const partesFecha = (iso) => {
  const [anio, mes, dia] = String(iso || "").slice(0, 10).split("-").map(Number);
  return anio && mes && dia ? { anio, mes, dia } : null;
};
export const diaCorto = (iso) => { const f = partesFecha(iso); return f ? `${f.dia} ${MESES_CORTOS[f.mes - 1]}` : ""; };
export const diaLargo = (iso) => { const f = partesFecha(iso); return f ? `${f.dia} de ${MESES[f.mes - 1]}` : ""; };

// "L 1,353.00" en partes, para dibujar la moneda y los centavos más chicos que el entero.
const numero = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const partesMonto = (valor) => {
  if (valor == null || !Number.isFinite(Number(valor))) return null;
  const [entero, centavos] = numero.format(Math.abs(Number(valor))).split(".");
  return { negativo: Number(valor) < 0, entero, centavos };
};
export const montoTexto = (valor) => {
  const partes = partesMonto(valor);
  return partes ? `${partes.negativo ? "− " : ""}L ${partes.entero}.${partes.centavos}` : "Sin dato";
};

// Estado del saldo de Aguas: deuda, al día o a favor.
export const estadoSaldo = (total) => {
  const valor = Number(total);
  if (total == null || !Number.isFinite(valor)) return "sin-dato";
  if (valor < 0) return "a-favor";
  return valor === 0 ? "al-dia" : "deuda";
};

// Qué parte del saldo es capital y qué parte intereses (para la barra). Solo con deuda
// y montos positivos; si no, no hay barra.
export const reparto = ({ monto, intereses, total }) => {
  const capital = Number(monto), mora = Number(intereses);
  if (estadoSaldo(total) !== "deuda" || !(capital >= 0) || !(mora >= 0) || capital + mora <= 0) return null;
  const parteCapital = Math.round((capital / (capital + mora)) * 1000) / 10;
  return { capital: parteCapital, intereses: Math.round((100 - parteCapital) * 10) / 10 };
};

// La factura del ciclo, en palabras. `factura` viene del servidor (ver facturaDelCicloRules).
export const textoFactura = (factura) => {
  if (!factura) return null;
  const quien = factura.tecnico ? ` · ${factura.tecnico}` : "";
  const ciclo = factura.desde ? `Ciclo desde el ${diaLargo(factura.desde)}` : "";
  switch (factura.estado) {
    case "ENTREGADA":
      return { tono: "verde", titulo: "Factura entregada", detalle: `El lote de su barrio se cerró el ${diaLargo(factura.fecha)}${quien} y esta cuenta no quedó sin entregar.`, ciclo };
    case "REENTREGADA":
      return { tono: "verde", titulo: "Factura entregada en segundo intento", detalle: `Quedó sin entregar el ${diaLargo(factura.fecha)} y se entregó el ${diaLargo(factura.fecha_entrega_final)}${quien}.`, ciclo };
    case "SOBRANTE":
      return { tono: "rojo", titulo: "Factura no entregada", detalle: [`Quedó sin entregar el ${diaLargo(factura.fecha)}`, factura.motivo, factura.tecnico].filter(Boolean).join(" · ") + ".", ciclo };
    case "LOTE_ABIERTO":
      return { tono: "azul", titulo: "Factura en reparto", detalle: `${factura.tecnico || "Un técnico"} tiene abierto el lote de su barrio desde el ${diaLargo(factura.fecha)}. Se sabrá al cerrarlo.`, ciclo };
    case "SIN_LOTE":
      return { tono: "gris", titulo: "Factura sin repartir todavía", detalle: "Su barrio no ha tenido lote de facturas en este ciclo.", ciclo };
    case "OTRO_DEPARTAMENTO":
      return { tono: "gris", titulo: "Factura a cargo de otro departamento", detalle: factura.nota ? `Está en Exclusiones: ${factura.nota}.` : "Está en la lista de Exclusiones de Control de entregas.", ciclo };
    default:
      return { tono: "gris", titulo: "No se sabe si se entregó", detalle: "La clave no tiene un barrio válido para el reparto.", ciclo };
  }
};

// Llave de la caché de búsquedas: mismo texto, misma respuesta.
export const llaveBusqueda = (texto) => String(texto ?? "").trim().replace(/\s+/g, " ").toUpperCase();

// Solo se busca mientras se escribe si ya parece una clave, un abonado o un nombre.
export const sePuedeBuscar = (texto) => {
  const q = String(texto ?? "").trim();
  return /^\d+$/.test(q) || /^\d{1,3}[-. ]\d{1,3}[-. ]\d{1,3}([-. ]\d{1,3})?$/.test(q) || (q.match(/\p{L}/gu) || []).length >= 3;
};
