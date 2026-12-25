// Informe de reclamos de servicio en carta: cifras, tabla barrio × problema, cuánto tardan y,
// si se pide, la lista de abonados. Recibe un jsPDF en milímetros: se prueba en Node.
import { GRIS, TINTA, TONOS, crearLienzo } from "../impresion/lienzo.js";
import { fechaBreve, nombrePropio, plural, textoLegible } from "../reclamos/reclamosFormato.js";
import { DIAS_LARGO, armarTabla, diasEntre, personaDe, promedio, tardo, textoDias } from "./serviciosDatos.js";

const ROJO = TONOS.rojo;
const TITULO = "Reclamos de servicio";

export function crearInformeServicios(pdf, { letra, logo = null, marca = null, area, data, tipo = "", items = null, filtros = "", impresoPor = "", ahora = new Date() }) {
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area, ahora });
  const { X, util, fondo, tenue, acento: AZUL } = lienzo;
  const raya = (y, color = tenue, grosor) => lienzo.raya(y, color, grosor);
  const hoy = ahora.toISOString();
  const tipos = tipo ? data.tipos.filter((item) => item.codigo === tipo) : data.tipos;
  const tabla = armarTabla(tipo ? data.por_barrio.filter((celda) => celda.tipo === tipo) : data.por_barrio);
  const texto = (contenido, x, y, estilo) => lienzo.texto(contenido, x, y, { tam: 9.2, ...estilo });
  const partir = (contenido, w, { peso = "normal", tam = 9.2 } = {}) => lienzo.partir(contenido, w, peso, tam);
  const hojaNueva = () => { pdf.addPage(); lienzo.marca(); return lienzo.continuacion(TITULO, filtros) + 2; };
  const pieDeHojas = () => lienzo.pie(impresoPor);

  lienzo.marca();
  const cima = lienzo.membrete(11.2, { titulo: TITULO, detalle: filtros });

  // Lo que dice el informe, en dos frases.
  const primero = tabla.filas[0];
  const fuerte = [...tipos].sort((a, b) => (tabla.totales[b.codigo] || 0) - (tabla.totales[a.codigo] || 0))[0];
  const frases = primero ? [
    `${plural(tabla.total, "reclamo", "reclamos")} en ${plural(tabla.filas.length, "barrio", "barrios")}. Donde más reclaman: ${primero.nombre} (${primero.total}).${tipo ? "" : ` Por lo que más reclaman: ${fuerte.etiqueta.toLowerCase()} (${tabla.totales[fuerte.codigo]}).`}`,
    tabla.mas_antiguo ? `El más antiguo sin resolver lleva ${textoDias(diasEntre(tabla.mas_antiguo, hoy)).replace(/^hoy$/, "menos de un día")}.` : data.estado === "TODOS" ? "No queda ninguno sin resolver." : ""
  ].filter(Boolean) : ["No hay reclamos con estos filtros."];
  let y = cima + 6;
  frases.flatMap((frase) => partir(frase, util, { tam: 9.6 })).forEach((linea) => { texto(linea, X, y, { tam: 9.6 }); y += 4.8; });
  if (!primero) { pieDeHojas(); return pdf; }

  /* ---------- Barrio × problema ---------- */
  const wTotal = 14, wEspera = 21, wTipo = tipos.length === 1 ? 40 : 18;
  const wBarrio = util - wTotal - wEspera - wTipo * tipos.length;
  const centro = (indice) => X + wBarrio + wTipo * indice + wTipo / 2;
  const xTotal = X + util - wEspera - 2;
  const cabeza = () => {
    texto("Barrio", X, y + 7, { peso: "semi", tam: 8.4, color: AZUL });
    tipos.forEach((item, indice) => {
      const lineas = partir(tipos.length === 1 ? item.etiqueta : item.corto, wTipo, { peso: "semi", tam: 7.4 });
      lineas.forEach((linea, n) => texto(linea, centro(indice), y + 7 - (lineas.length - 1 - n) * 2.9, { peso: "semi", tam: 7.4, color: AZUL, alinear: "center" }));
    });
    texto("Total", xTotal, y + 7, { peso: "semi", tam: 8.4, color: AZUL, alinear: "right" });
    texto("Espera", X + util, y + 7, { peso: "semi", tam: 8.4, color: AZUL, alinear: "right" });
    y += 9; raya(y, AZUL, 0.35);
  };
  y += 1; cabeza();
  for (const fila of tabla.filas) {
    const nombre = partir(fila.nombre, wBarrio - 3, { peso: "semi" });
    const h = Math.max(7, nombre.length * 3.7 + 3.2);
    if (y + h > fondo) { y = hojaNueva(); cabeza(); }
    nombre.forEach((linea, n) => texto(linea, X, y + 4.7 + n * 3.7, { peso: "semi" }));
    tipos.forEach((item, indice) => {
      const celda = fila.celdas[item.codigo];
      if (!celda) return;
      const nivel = 0.08 + 0.37 * (celda.total / tabla.maximo);
      pdf.setFillColor(...AZUL.map((canal) => Math.round(255 - (255 - canal) * nivel)));
      pdf.rect(centro(indice) - wTipo / 2 + 0.7, y + 0.7, wTipo - 1.4, h - 1.4, "F");
      texto(celda.total, centro(indice), y + 4.7, { peso: "semi", tam: 9, alinear: "center" });
    });
    texto(fila.total, xTotal, y + 4.7, { peso: "bold", tam: 9.2, alinear: "right" });
    const espera = diasEntre(fila.mas_antiguo, hoy);
    if (fila.mas_antiguo) texto(textoDias(espera), X + util, y + 4.7, { peso: espera > DIAS_LARGO ? "semi" : "normal", color: espera > DIAS_LARGO ? ROJO : GRIS, alinear: "right" });
    y += h; raya(y);
  }
  if (y + 8 > fondo) y = hojaNueva();
  raya(y, AZUL, 0.35);
  texto("Total", X, y + 5, { peso: "bold", tam: 9.2 });
  tipos.forEach((item, indice) => texto(tabla.totales[item.codigo] || "—", centro(indice), y + 5, { peso: "bold", tam: 9.2, alinear: "center" }));
  texto(tabla.total, xTotal, y + 5, { peso: "bold", tam: 9.2, alinear: "right" });
  y += 11;

  /* ---------- Cuánto tardan ---------- */
  const tiempos = data.tiempos.filter((fila) => !tipo || fila.tipo === tipo);
  if (tiempos.length) {
    if (y + 12 + tiempos.length * 5 > fondo) y = hojaNueva();
    texto("Cuánto tardan en resolverse", X, y + 4, { peso: "titulo", tam: 12.4, color: AZUL });
    y += 7;
    data.tipos.forEach((item) => {
      const fila = tiempos.find((otra) => otra.tipo === item.codigo);
      if (!fila) return;
      texto(item.etiqueta, X, y + 3.6); texto(promedio(fila.dias), X + 72, y + 3.6, { peso: "semi" });
      texto(`promedio de ${plural(fila.resueltos, "resuelto", "resueltos")}`, X + 102, y + 3.6, { color: GRIS });
      y += 5;
    });
    y += 4;
  }

  /* ---------- Abonados ---------- */
  if (items?.length) {
    if (y + 30 > fondo) y = hojaNueva();
    texto("Lista de abonados", X, y + 4, { peso: "titulo", tam: 12.4, color: AZUL });
    y += 7;
    const etiqueta = (item) => (item.estado === "RESUELTO" ? tardo(item) : `${textoDias(diasEntre(item.created_at, hoy)).replace(/^hoy$/, "De hoy")}${item.estado === "EN_ATENCION" ? ", en atención" : ""}`);
    for (const fila of tabla.filas) {
      const suyos = items.filter((item) => item.barrio_codigo === fila.codigo);
      if (!suyos.length) continue;
      let rotulo = false;
      suyos.forEach((item) => {
        const quien = [[nombrePropio(personaDe(item)), "semi", 8.4], [[item.numero_abonado && `Ab. ${item.numero_abonado}`, item.clave_catastral, item.telefono && `Tel. ${item.telefono}`].filter(Boolean).join(" · "), "normal", 7.6]].filter(([contenido]) => contenido).flatMap(([contenido, peso, tam]) => partir(contenido, 66, { peso, tam }).map((linea) => [linea, peso, tam]));
        const que = [[item.tipo_etiqueta, "semi", 8.4], [textoLegible(item.detalle), "normal", 7.8], [item.nota && `Se hizo: ${item.nota}`, "normal", 7.8]].filter(([contenido]) => contenido).flatMap(([contenido, peso, tam]) => partir(contenido, util - 108, { peso, tam }).map((linea) => [linea, peso, tam]));
        const h = Math.max(quien.length, que.length, 2) * 3.7 + 2.8;
        if (y + h + (rotulo ? 0 : 8) > fondo) { y = hojaNueva(); rotulo = false; }
        if (!rotulo) { texto(`${fila.nombre} · ${suyos.length}`, X, y + 5.2, { peso: "bold", tam: 9.2 }); y += 7; raya(y, AZUL, 0.3); rotulo = true; }
        quien.forEach(([linea, peso, tam], n) => texto(linea, X, y + 4.2 + n * 3.7, { peso, tam, color: n ? GRIS : TINTA }));
        que.forEach(([linea, peso, tam], n) => texto(linea, X + 70, y + 4.2 + n * 3.7, { peso, tam }));
        texto(etiqueta(item), X + util, y + 4.2, { tam: 8, alinear: "right" });
        texto(`${fechaBreve(item.created_at)}${item.llamadas > 1 ? ` · ${item.llamadas} llamadas` : ""}`, X + util, y + 7.9, { tam: 7.4, color: GRIS, alinear: "right" });
        y += h; raya(y);
      });
      y += 3;
    }
  }
  pieDeHojas();
  return pdf;
}
