// Informes de la red de pozos, descritos para la impresión común. Puro: informesPozos.js le pasa
// los mapas ya dibujados. Todos parten de la lista filtrada en pantalla.
import { casilla, celda, num, plural } from "../impresion/documento.js";
import { CALIDADES, DATOS, RANGOS, calidadDe, faltantesDe, formatoNumero, fueraDeRango, histograma, pozosPorColonia } from "./pozosFiltros.js";
import { conductividadDe } from "./pozosQuimica.js";

export const ELABORADO_POR = "Ing. Juan Ordoñez Bonilla, Catastro";
export const TIPOS_INFORME = {
  inventario: { titulo: "Inventario de pozos", archivo: "inventario-pozos", orientacion: "landscape" },
  fichas: { titulo: "Fichas técnicas de pozos", archivo: "fichas-pozos" },
  calidad: { titulo: "Calidad del agua en pozos", archivo: "calidad-agua-pozos" },
  levantamiento: { titulo: "Plan de levantamiento de pozos", archivo: "levantamiento-pozos" },
  legal: { titulo: "Situación legal de pozos", archivo: "situacion-legal-pozos", orientacion: "landscape" }
};
export const colorCalidadHex = { dentro: "#18a689", fuera: "#c92a3a", sin: "#a3b1c0" };

const NORMA = "Valores guía: pH de 6.5 a 8.5 y sólidos totales disueltos (TDS) hasta 1 g/L (1000 mg/L), Norma Técnica Nacional para la Calidad del Agua Potable de Honduras.";
const REGLAMENTO = "Ayuda de gestión según el Reglamento de la Ley General de Aguas (arts. 57, 135, 136, 140, 155, 157, 220 y 222 b). No es un dictamen legal: verificar con el área legal.";
const LECTURA = { dentro: ["Dentro del valor guía", "verde"], fuera: ["Fuera del valor guía", "rojo"], sin: ["Sin medición", ""] };
const ESTADO_LEGAL = {
  sin_permiso: ["Sin permiso", "rojo"], vencido: ["Vencido", "rojo"], por_vencer: ["Por vencer", "ocre"], en_tramite: ["En trámite", "ocre"],
  por_definir: ["Por definir", ""], al_dia: ["Al día", "verde"], no_requiere: ["No requiere", "verde"]
};
const USO_LEGAL = { domiciliario: "Domiciliario", comunitario: "Comunitario", industrial_comercial: "Industrial o comercial", purificadora: "Purificadora", agroforestal: "Agroforestal", sanitario: "Sanitario", turistico: "Turístico", otro: "Otro" };
const PERMISO_LEGAL = { ninguno: "Ninguno", permiso_municipal: "Permiso municipal", licencia_municipal: "Licencia municipal", concesion: "Concesión", en_tramite: "En trámite" };
const CORTOS = { profundidad_m: "Prof.", nivel_freatico_m: "Nivel", diametro_pulg: "Diám.", ph: "pH", tds_g_l: "TDS", temperatura_c: "Temp.", en_uso: "Uso", coordenada: "Coord." };

const vacio = (valor) => valor === null || valor === undefined || valor === "";
const numero = (valor, decimales) => (vacio(valor) ? "—" : formatoNumero(valor, decimales, true));
const conUnidad = (valor, unidad, decimales) => (vacio(valor) ? "—" : `${formatoNumero(valor, decimales)} ${unidad}`);
const medida = (pozo, campo, decimales) => celda(numero(pozo[campo], decimales), fueraDeRango(campo, pozo[campo]) ? { tono: "rojo", negrita: true } : {});
const usoTexto = (pozo) => (pozo.en_uso === true ? "En uso" : pozo.en_uso === false ? "Fuera de uso" : "Sin dato");
const numeroCodigo = (pozo) => String(pozo.codigo || "").replace(/^\D+/, "") || String(pozo.id);
const porCodigo = (a, b) => Number(numeroCodigo(a)) - Number(numeroCodigo(b)) || (a.id ?? 0) - (b.id ?? 0);
const calidadCelda = (pozo) => celda(LECTURA[calidadDe(pozo)][0], { tono: LECTURA[calidadDe(pozo)][1] });
const legalDe = (pozo) => pozo.legal || {};
const fechaLegal = (valor) => (valor ? new Date(`${String(valor).slice(0, 10)}T12:00:00`).toLocaleDateString("es-HN") : "—");
const contar = (lista, prueba) => lista.filter(prueba).length;
const codigo = { titulo: "Código", alinear: "mono", fuerte: true };
const mapaDe = (src, ancho, alto, maximo, leyenda = "") => src && { src, ancho, alto, maximo, leyenda };

// Barras de una tabla: el largo sale del mayor y el porcentaje, del total.
const reparto = (titulo, partes) => {
  const filas = partes.filter((parte) => parte.n > 0), mayor = Math.max(1, ...filas.map((f) => f.n)), total = filas.reduce((n, f) => n + f.n, 0) || 1;
  return { titulo, columnas: [{ titulo: "" }, num("Pozos")], filas: filas.map((f) => [celda(f.label, { punto: f.color || "" }), celda(f.n, { nota: `${Math.round((f.n / total) * 100)} %`, barra: f.n / mayor })]) };
};
const porCalidad = (pozos) => CALIDADES.map(({ clave, label }) => ({ label, n: contar(pozos, (p) => calidadDe(p) === clave), color: colorCalidadHex[clave] }));

// Pozos con algo por levantar, por colonia (la de más pendientes primero) y por código.
export const planPorColonia = (pozos = []) => {
  const grupos = new Map();
  pozos.forEach((pozo) => {
    const faltan = faltantesDe(pozo);
    if (!faltan.length) return;
    const colonia = pozo.colonia || "Sin colonia";
    if (!grupos.has(colonia)) grupos.set(colonia, []);
    grupos.get(colonia).push({ pozo, faltan });
  });
  return [...grupos.entries()]
    .map(([colonia, items]) => ({ colonia, items: items.sort((a, b) => porCodigo(a.pozo, b.pozo)), datos: items.reduce((suma, item) => suma + item.faltan.length, 0) }))
    .sort((a, b) => b.items.length - a.items.length || a.colonia.localeCompare(b.colonia, "es"));
};

const inventario = (pozos, { mapaGeneral }) => {
  const enMapa = contar(pozos, (p) => p.coordenada_valida), fuera = pozos.length - enMapa;
  return {
    cifras: [
      [pozos.length, pozos.length === 1 ? "Pozo" : "Pozos"], [contar(pozos, (p) => p.en_uso === true), "En uso"], [contar(pozos, (p) => calidadDe(p) !== "sin"), "Con calidad medida"],
      [contar(pozos, (p) => calidadDe(p) === "fuera"), "Fuera del valor guía"], [new Set(pozos.map((p) => p.colonia || "Sin colonia")).size, "Colonias"]
    ],
    secciones: [
      { lado: [
        { ancho: 1.1, ...reparto("Por colonia", pozosPorColonia(pozos, 7).map((f) => ({ label: f.colonia, n: f.total }))) },
        { ...reparto("Uso y calidad", [
          { label: "En uso", n: contar(pozos, (p) => p.en_uso === true) }, { label: "Fuera de uso", n: contar(pozos, (p) => p.en_uso === false) }, { label: "Uso sin dato", n: contar(pozos, (p) => p.en_uso == null) }
        ]) },
        { ...reparto("Calidad del agua", porCalidad(pozos)) }
      ] },
      mapaGeneral && { titulo: "Ubicación", detalle: fuera ? `${fuera} sin coordenada válida no aparecen` : "", imagen: mapaDe(mapaGeneral, 1500, 1240, 88) },
      {
        titulo: "Todos los pozos", salto: Boolean(mapaGeneral),
        columnas: [{ titulo: "#", alinear: "suave", ancho: 8 }, codigo, { titulo: "Nombre" }, { titulo: "Colonia" }, { titulo: "Uso" }, { titulo: "Calidad" }, num("Prof. m"), num("Nivel m"), num("Diám."), num("pH"), num("TDS g/L"), num("Salin."), num("°C"), num("O.D. %"), num("Cloro")],
        filas: pozos.map((p, i) => [
          i + 1, p.codigo, p.nombre || "—", p.colonia || "—", usoTexto(p), calidadCelda(p), numero(p.profundidad_m, 2), numero(p.nivel_freatico_m, 2), numero(p.diametro_pulg, 0),
          medida(p, "ph", 2), medida(p, "tds_g_l", 3), numero(p.salinidad, 2), numero(p.temperatura_c, 1), numero(p.oxigeno_disuelto, 1), numero(p.cloro_residual, 2)
        ])
      }
    ],
    nota: NORMA
  };
};

const ficha = (pozo, mapa) => {
  const faltan = faltantesDe(pozo), conductividad = conductividadDe(pozo);
  const guia = (campo, valor) => (vacio(valor) ? "" : celda(fueraDeRango(campo, valor) ? "Fuera del valor guía" : "Dentro del valor guía", { tono: fueraDeRango(campo, valor) ? "rojo" : "verde" }));
  const mediciones = [
    ["pH", numero(pozo.ph, 2), RANGOS.ph.texto, guia("ph", pozo.ph)],
    ["Sólidos disueltos (TDS)", conUnidad(pozo.tds_g_l, "g/L", 3), RANGOS.tds_g_l.texto, guia("tds_g_l", pozo.tds_g_l)],
    ["Conductividad a 25 °C", conductividad ? `${formatoNumero(conductividad.spc, 0)} µS/cm` : "—", "", ""],
    ["Salinidad", numero(pozo.salinidad, 2), "", ""], ["Temperatura", conUnidad(pozo.temperatura_c, "°C", 1), "", ""],
    ["Oxígeno disuelto", conUnidad(pozo.oxigeno_disuelto, "%", 1), "", ""], ["Cloro residual", numero(pozo.cloro_residual, 2), "", ""]
  ];
  return {
    titulo: `Pozo ${pozo.codigo}`,
    detalle: [pozo.nombre || "Sin nombre", pozo.colonia, pozo.municipio].filter(Boolean).join(" · "),
    secciones: [
      { titulo: "Pozo y bomba", columnas: 3, datos: [
        ["Uso", usoTexto(pozo)], ["Calidad del agua", LECTURA[calidadDe(pozo)][0]], ["Bomba", pozo.tipo_bomba],
        ["Profundidad", conUnidad(pozo.profundidad_m, "m", 2)], ["Nivel freático", conUnidad(pozo.nivel_freatico_m, "m", 2)], ["Diámetro", conUnidad(pozo.diametro_pulg, "pulg", 0)]
      ] },
      { titulo: "Ubicación", columnas: 3, datos: [
        ["Latitud, longitud", pozo.coordenada_valida ? `${Number(pozo.latitud).toFixed(6)}, ${Number(pozo.longitud).toFixed(6)}` : "Coordenada fuera de Choluteca"],
        ["UTM 16N", `${formatoNumero(pozo.utm_x, 0)} E · ${formatoNumero(pozo.utm_y, 0)} N`], ["Elevación", conUnidad(pozo.elevacion_m, "m", 0)]
      ] },
      mapa && { imagen: mapaDe(mapa, 1000, 820, 72) },
      mediciones.every(([, valor]) => valor === "—")
        ? { titulo: "Calidad del agua", texto: "No hay mediciones de calidad para este pozo." }
        : { titulo: "Calidad del agua", columnas: [{ titulo: "Medición", fuerte: true }, num("Valor"), { titulo: "Valor guía", alinear: "suave" }, { titulo: "Lectura" }], filas: mediciones },
      faltan.length > 0 && { titulo: "Falta levantar", texto: `${faltan.join(", ")}.` },
      pozo.observaciones && { titulo: "Observaciones", texto: pozo.observaciones }
    ],
    nota: [NORMA, pozo.codigo_repetido ? "Este código se repite en otro pozo." : ""].filter(Boolean)
  };
};

const calidad = (pozos, { mapaGeneral }) => {
  const medidos = pozos.filter((p) => calidadDe(p) !== "sin"), fuera = contar(medidos, (p) => calidadDe(p) === "fuera"), sin = pozos.filter((p) => calidadDe(p) === "sin");
  const distribucion = (campo, titulo, decimales) => {
    const barras = histograma(medidos, campo), mayor = Math.max(1, ...barras.map((b) => b.n));
    const n = (valor) => formatoNumero(valor, decimales);
    return { titulo, detalle: `Guía: ${RANGOS[campo].texto}`, columnas: [{ titulo: "Rango" }, num("Pozos")], filas: barras.map((b) => [
      celda(b.abiertaAbajo ? `Menos de ${n(b.hasta)}` : b.abiertaArriba ? `${n(b.desde)} o más` : `${n(b.desde)} a ${n(b.hasta)}`, { tono: b.fuera ? "rojo" : "" }),
      celda(b.n, { barra: b.n / mayor, cero: !b.n })
    ]) };
  };
  return {
    cifras: [
      [`${medidos.length} de ${pozos.length}`, "Pozos medidos"], [medidos.length - fuera, "Dentro del valor guía"], [fuera, "Fuera del valor guía"],
      [contar(medidos, (p) => fueraDeRango("ph", p.ph)), "pH fuera"], [contar(medidos, (p) => fueraDeRango("tds_g_l", p.tds_g_l)), "TDS fuera"]
    ],
    secciones: [
      { lado: [distribucion("ph", "pH", 1), distribucion("tds_g_l", "TDS (g/L)", 2)] },
      mapaGeneral && { titulo: "Pozos medidos", imagen: mapaDe(mapaGeneral, 1800, 900, 85) },
      {
        titulo: "Mediciones por pozo", detalle: "Primero los que están fuera del valor guía",
        columnas: [codigo, { titulo: "Nombre" }, { titulo: "Colonia" }, num("pH"), num("TDS g/L"), num("Salin."), num("°C"), num("O.D. %"), num("Cloro"), { titulo: "Lectura" }],
        filas: [...medidos].sort((a, b) => (calidadDe(b) === "fuera") - (calidadDe(a) === "fuera") || porCodigo(a, b)).map((p) => [
          p.codigo, p.nombre || "—", p.colonia || "—", medida(p, "ph", 2), medida(p, "tds_g_l", 3), numero(p.salinidad, 2), numero(p.temperatura_c, 1), numero(p.oxigeno_disuelto, 1), numero(p.cloro_residual, 2),
          celda(calidadDe(p) === "fuera" ? "Fuera" : "Dentro", { tono: LECTURA[calidadDe(p)][1] })
        ])
      },
      sin.length > 0 && { titulo: "Sin medición", detalle: plural(sin.length, "pozo", "pozos"), texto: `${sin.map((p) => p.codigo).join(", ")}.` }
    ],
    nota: NORMA
  };
};

const levantamiento = (pozos, { mapas }) => {
  const grupos = planPorColonia(pozos), items = grupos.flatMap((g) => g.items);
  return {
    cifras: [
      [items.length, "Pozos por visitar"], [grupos.length, "Colonias"], [grupos.reduce((n, g) => n + g.datos, 0), "Datos por levantar"], [contar(items, (i) => !i.pozo.coordenada_valida), "Sin coordenada válida"]
    ],
    secciones: [
      { texto: "Una hoja por colonia, para repartirlas entre los técnicos. Cada casilla es un dato que falta: márcala al levantarlo y anota el valor al lado. «Sí» quiere decir que ya está registrado." },
      ...grupos.flatMap((grupo, i) => {
        const mapa = mapas.get(grupo.colonia), titulo = { titulo: grupo.colonia, detalle: `${plural(grupo.items.length, "pozo", "pozos")} · ${plural(grupo.datos, "dato", "datos")} por levantar`, salto: i > 0 };
        const tabla = {
          columnas: [codigo, { titulo: "Nombre o referencia" }, ...DATOS.map((d) => ({ titulo: CORTOS[d.clave], alinear: "centro", ancho: 12.5 })), { titulo: "Notas de campo", ancho: 42 }],
          filas: grupo.items.map(({ pozo }) => [pozo.codigo, celda(pozo.nombre || "—", { detalle: " " }), ...DATOS.map((d) => (d.tiene(pozo) ? "Sí" : casilla())), ""])
        };
        return mapa ? [{ ...titulo, imagen: mapaDe(mapa, 1800, 640, 58) }, tabla] : [{ ...titulo, ...tabla }];
      })
    ]
  };
};

const legal = (pozos) => {
  const cuenta = (estado) => contar(pozos, (p) => legalDe(p).estado === estado), orden = Object.keys(ESTADO_LEGAL);
  const puesto = (p) => { const i = orden.indexOf(legalDe(p).estado); return i < 0 ? 9 : i; };
  const canon = (p) => legalDe(p).canon_estimado_l ?? legalDe(p).canon_anual_estimado_l, lempiras = (valor) => (vacio(valor) ? "—" : `L ${formatoNumero(valor, 2)}`);
  return {
    cifras: [
      [pozos.length, pozos.length === 1 ? "Pozo" : "Pozos"], [cuenta("sin_permiso"), "Sin permiso"], [cuenta("vencido"), "Vencidos"], [cuenta("por_vencer"), "Por vencer"],
      [contar(pozos, (p) => legalDe(p).falta_declaracion), "Sin declaración"], [lempiras(pozos.reduce((n, p) => n + (Number(canon(p)) || 0), 0)), "Canon anual estimado"]
    ],
    secciones: [{
      columnas: [codigo, { titulo: "Nombre" }, { titulo: "Colonia" }, { titulo: "Uso" }, { titulo: "Permiso" }, { titulo: "Vence" }, { titulo: "Estado" }, num("Volumen m³/año"), num("Canon al año")],
      filas: [...pozos].sort((a, b) => puesto(a) - puesto(b) || porCodigo(a, b)).map((p) => {
        const dato = legalDe(p), [estado, tono] = ESTADO_LEGAL[dato.estado] || ESTADO_LEGAL.por_definir, volumen = dato.volumen_anual_estimado_m3 ?? dato.volumen_estimado_m3;
        return [
          p.codigo, p.nombre || "—", p.colonia || "—", USO_LEGAL[dato.uso] || "Sin dato", PERMISO_LEGAL[dato.permiso_tipo] || "Sin dato", fechaLegal(dato.permiso_vence),
          celda(estado, { tono, detalle: dato.falta_declaracion ? "Falta declaración" : "" }), vacio(volumen) ? "—" : formatoNumero(volumen, 0), lempiras(canon(p))
        ];
      })
    }],
    nota: REGLAMENTO
  };
};

const ARMAR = { inventario, calidad, levantamiento, legal };

// Devuelve un documento; las fichas, uno por pozo.
export function hojasPozos({ tipo, pozos = [], alcance = "", fuente = "", mapaGeneral = "", mapas = new Map() }) {
  const info = TIPOS_INFORME[tipo];
  if (!info) throw new Error("Tipo de informe no reconocido.");
  const comun = { ...info, detalle: alcance, reportType: `pozos-${tipo}`, pie: `Elaborado por ${ELABORADO_POR}. Fuente: ${fuente || "encuesta de pozos de Choluteca"}` };
  const vacia = (tipo === "calidad" && pozos.every((p) => calidadDe(p) === "sin")) || (tipo === "levantamiento" && !planPorColonia(pozos).length);
  if (!pozos.length || vacia) return { ...comun, secciones: [{ texto: tipo === "levantamiento" && pozos.length ? "Ningún pozo filtrado tiene datos por levantar." : "No hay pozos para este informe con los filtros elegidos." }] };
  if (tipo === "fichas") return pozos.map((pozo) => ({ ...comun, ...ficha(pozo, mapas.get(pozo.id) || "") }));
  return { ...comun, ...ARMAR[tipo](pozos, { mapaGeneral, mapas }) };
}
