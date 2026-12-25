// Hojas de Clandestinos descritas para modules/impresion. Puro: createFichaPrinting.js pone los
// datos de Alcaldía y la foto. El aviso y la ficha son las únicas hojas de la app con firma
// (además de las constancias).
import { celda, fechaDia, plural } from "../../impresion/documento.js";
import { describeAvisoPlazo } from "../avisoPlazo.js";
import { ETAPA_NOMBRES } from "../etapas.js";

const PENDIENTE = "__________";
const primero = (...valores) => valores.map((valor) => String(valor ?? "").trim()).find((valor) => valor && valor !== "--") || "";
const nombreDe = (ficha) => primero(ficha.abonado, ficha.inquilino, ficha.nombre_catastral);
const servicios = (ficha) => ({ titulo: "Servicios", datos: [["Agua potable", primero(ficha.conexion_agua) || "Por verificar"], ["Alcantarillado", primero(ficha.conexion_alcantarillado) || "Por verificar"], ["Recolección de desechos", primero(ficha.recoleccion_desechos) || "Por verificar"]] });
const etapaDe = (ficha) => ETAPA_NOMBRES[ficha.estado_operativo || "pending"] || "Por visitar";

// La coincidencia de Alcaldía manda sobre lo guardado en la ficha, salvo lo que se anotó aparte.
const padrones = (ficha, alcaldia, barrio) => {
  const enAguas = Boolean(alcaldia?.exists_in_aguas || ficha.estado_padron === "varios_padrones");
  const clave = primero(ficha.clave_catastral);
  return {
    enAguas,
    claveAguas: enAguas ? primero(alcaldia?.aguas_matches?.[0]?.clave_catastral, clave, alcaldia?.clave_aguas_formato) : "No está registrada",
    claveAlcaldia: primero(ficha.clave_alcaldia, alcaldia?.clave_catastral, enAguas ? "" : clave),
    nombre: primero(ficha.nombre_alcaldia, alcaldia?.nombre, ficha.nombre_catastral, ficha.inquilino),
    barrio: primero(barrio, ficha.barrio_alcaldia, alcaldia?.caserio, alcaldia?.direccion),
    direccion: primero(alcaldia?.direccion, ficha.barrio_alcaldia, barrio),
    estado: ficha.estado_padron === "reportada" ? "Reportada" : enAguas ? "En varios padrones" : "Clandestina",
    explicacion: alcaldia
      ? `Aparece en Alcaldía ${alcaldia.exists_in_aguas ? "y en Aguas" : "y no en Aguas"}${alcaldia.por_nombre ? " (encontrada por el nombre)" : ""}`
      : ficha.estado_padron === "varios_padrones" ? "Aparece en varios padrones" : "Sin coincidencia en Alcaldía"
  };
};

// alcaldia: la coincidencia del padrón, o null. foto: { src, ancho, alto } o null.
export const hojaFicha = (ficha = {}, { alcaldia = null, barrio = ficha.barrio_colonia, foto = null } = {}) => {
  const p = padrones(ficha, alcaldia, barrio);
  // Con mucho texto la foto cede lugar, para que la ficha siga en una hoja.
  const escrito = [ficha.accion_inspeccion, ficha.comentarios, ficha.actividad].join("").length;
  return {
    titulo: "Ficha técnica catastral",
    detalle: [p.claveAlcaldia || ficha.clave_catastral, p.barrio].filter(Boolean).join(" · "),
    archivo: `ficha-${p.claveAlcaldia || ficha.clave_catastral || ficha.id || "inmueble"}`,
    reportType: "ficha-clandestino",
    secciones: [
      { titulo: p.estado, detalle: p.explicacion, columnas: 2, datos: [["Clave de Aguas", p.claveAguas], ["Clave de Alcaldía", p.claveAlcaldia], ["Nombre en Alcaldía", p.nombre], ["Dirección", p.direccion]] },
      { lado: [
        { ancho: foto ? 1.15 : 1, titulo: "Persona", columnas: 2, datos: [
          ["Abonado", ficha.abonado], ["Nombre catastral", primero(ficha.nombre_catastral, p.nombre)], ["Inquilino", ficha.inquilino],
          ["Identidad", primero(ficha.identidad, alcaldia?.identificador)], ["Teléfono", ficha.telefono], ["Sector", primero(ficha.codigo_sector, alcaldia?.codigo_caserio)]
        ] },
        foto && { titulo: "Fotografía", imagen: { ...foto, maximo: escrito > 700 ? 42 : 62 } }
      ] },
      { titulo: "Inmueble", columnas: 4, datos: [
        ["Situación", ficha.situacion_inmueble], ["Tendencia", ficha.tendencia_inmueble], ["Uso del suelo", primero(ficha.uso_suelo, alcaldia?.naturaleza)], ["Actividad", ficha.actividad]
      ] },
      servicios(ficha),
      primero(ficha.accion_inspeccion) && { titulo: "Hallazgo e inspección", texto: String(ficha.accion_inspeccion).trim().split(/\n+/) },
      primero(ficha.comentarios) && { titulo: "Comentarios", texto: String(ficha.comentarios).trim().split(/\n+/) },
      { firmas: [{ nombre: primero(ficha.levantamiento_datos), cargo: "Levantamiento de datos" }, { nombre: primero(ficha.analista_datos), cargo: "Analista de datos" }] }
    ]
  };
};

export const hojaAviso = (ficha = {}, { barrio = ficha.barrio_colonia, formatoFecha = fechaDia } = {}) => {
  const instrucciones = String(ficha.aviso_instrucciones || "").trim(), tam = 11.2;
  return {
    titulo: "Aviso importante al abonado",
    detalle: `Choluteca, ${ficha.fecha_aviso ? formatoFecha(ficha.fecha_aviso) : PENDIENTE}`,
    archivo: `aviso-${ficha.clave_catastral || ficha.id || "inmueble"}`,
    reportType: "aviso-clandestino",
    secciones: [
      { tam, texto: [
        `Estimado(a) ${primero(ficha.aviso_destinatario, nombreDe(ficha)) || "señor(a)"}:`,
        `Por medio de la presente, se le informa que, como resultado del reciente levantamiento de información realizado por la Unidad Técnica de Catastro, se ha identificado que el inmueble ubicado en ${barrio || PENDIENTE}, con clave catastral ${ficha.clave_catastral || PENDIENTE}, no se encuentra registrado en la base de datos de la empresa, pese a contar con servicios activos.`,
        `Con el propósito de regularizar su situación, evitar circunstancias legales y establecer un acuerdo acorde al caso, se le solicita presentarse al Departamento de Comercialización de Aguas de Choluteca ${describeAvisoPlazo(ficha, formatoFecha)}, debiendo presentar la siguiente documentación:`
      ] },
      { tam, lista: ["Copia de escritura pública del inmueble.", "Copia de constancia catastral vigente.", "Copia de Documento Nacional de Identificación (DNI).", "Constancia de solvencia municipal."] },
      instrucciones && { tam, titulo: "Indicación adicional", texto: instrucciones.split(/\n+/) },
      { tam, texto: [
        "En caso de no presentarse dentro del plazo indicado, la empresa procederá conforme a los lineamientos administrativos establecidos por la ley, que implican recargos y multas.",
        "Sin otro particular, agradecemos su pronta colaboración.", "Atentamente,"
      ] },
      { firmas: [{ nombre: ficha.firmante_aviso || "Jefatura de Comercialización", cargo: ficha.cargo_firmante || "Aguas de Choluteca" }], alto: 26 }
    ],
    nota: "C.c. Archivo"
  };
};

const cabezaDe = (ficha, barrio) => ({ columnas: 3, datos: [
  ["Clave catastral", ficha.clave_catastral], ["Nombre", nombreDe(ficha)], ["Barrio o colonia", barrio],
  ["Teléfono", ficha.telefono], ["Etapa", etapaDe(ficha)], ["Técnico", ficha.levantamiento_datos]
] });

export const hojaOrdenVisita = (ficha = {}, { barrio = ficha.barrio_colonia } = {}) => ({
  titulo: "Orden de inspección",
  detalle: [ficha.clave_catastral, barrio].filter(Boolean).join(" · "),
  archivo: `orden-${ficha.clave_catastral || ficha.id || "inmueble"}`,
  reportType: "inspecciones-clandestino",
  secciones: [cabezaDe(ficha, barrio), servicios(ficha),
    { titulo: "Lo que hay que revisar", texto: String(primero(ficha.accion_inspeccion, ficha.comentarios) || "Confirmar si el inmueble usa los servicios y quién lo habita.").split(/\n+/) },
    { titulo: "Lo que se encontró", renglones: 9 }]
});

export const hojaEvidencias = (ficha = {}, { barrio = ficha.barrio_colonia, foto = null } = {}) => ({
  titulo: "Evidencias del inmueble",
  detalle: [ficha.clave_catastral, barrio].filter(Boolean).join(" · "),
  archivo: `evidencias-${ficha.clave_catastral || ficha.id || "inmueble"}`,
  reportType: "ficha-clandestino",
  secciones: [cabezaDe(ficha, barrio),
    foto ? { titulo: "Fotografía", imagen: { ...foto, maximo: 118 } } : { titulo: "Fotografía", texto: "Esta ficha no tiene fotografía." },
    { titulo: "Referencia", texto: String(primero(ficha.accion_inspeccion, ficha.comentarios) || "Sin observaciones.").split(/\n+/) }]
});

export const hojaListado = (fichas = [], { titulo = "Listado de fichas", plazo = "" } = {}) => ({
  titulo,
  reportType: "listado-clandestinos",
  filtro: [["Plazo del aviso", plazo]],
  cifras: [[fichas.length, "fichas"], [fichas.filter((ficha) => ficha.printed_at).length, "ya impresas"]],
  secciones: [{
    columnas: [{ titulo: "#", alinear: "suave" }, { titulo: "Clave", alinear: "mono", fuerte: true }, "Nombre", "Barrio o colonia", "Etapa", "Ficha impresa"].map((c) => (typeof c === "string" ? { titulo: c } : c)),
    filas: fichas.map((ficha, i) => [i + 1, ficha.clave_catastral || "—", nombreDe(ficha) || celda("Sin nombre", { cero: true }), ficha.barrio_colonia || "—", etapaDe(ficha), ficha.printed_at ? fechaDia(ficha.printed_at) : celda("No", { cero: true })]),
    pie: ["", "Total", plural(fichas.length, "ficha", "fichas"), "", "", ""]
  }]
});

// Los cinco formatos del Centro de impresión.
export const hojaDeFormato = { technical_sheet: hojaFicha, notice: hojaAviso, inspection_order: hojaOrdenVisita, evidences: hojaEvidencias };
