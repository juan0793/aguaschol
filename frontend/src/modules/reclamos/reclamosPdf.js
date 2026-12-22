// Hojas de Reclamos en carta: un listado (varios por hoja) o la ficha de cada reclamo
// (dos por hoja). Texto y líneas finas; el estado va escrito, para que se entienda en
// blanco y negro. Recibe un jsPDF en milímetros y `letra(peso)`: se prueba en Node.
import { diasDe, gruposPorTecnico, nombreDe, tecnicoDe, textoDias, totalesReclamos } from "./reclamosMesa.js";
import { ESTADOS, documentos, fechaConDia, fechaCorta, fechaHora, origenTexto, plural, textoLegible } from "./reclamosFormato.js";

const TINTA = [18, 35, 47], GRIS = [75, 93, 108], LINEA = [214, 223, 231], AZUL = [11, 63, 115], ROJO = [163, 42, 29], AZUL_VIVO = [20, 91, 178], VERDE = [17, 115, 95];
const X = 12;
const TITULO = "Reclamos de entrega";

const limpio = (texto) => String(texto ?? "").replace(/[\u00a0\u202f\u2009]/g, " ");
const colorEstado = (reclamo) => ({ RESPONDIDO: AZUL_VIVO, CERRADO: VERDE }[reclamo.estado] || ROJO);
const estadoTexto = (reclamo, ahora) => {
  if (reclamo.estado !== "SIN_RESPUESTA") return ESTADOS[reclamo.estado].label;
  const dias = diasDe(reclamo, ahora);
  return dias ? `Sin respuesta · ${textoDias(dias)}` : "Sin respuesta · de hoy";
};

export function crearReporteReclamos(pdf, { letra, logo = null, lista = [], formato = "lista", porTecnico = false, filtros = "", mapas = {}, ubicaciones = {}, sobrantes = {}, impresoPor = "", ahora = new Date() }) {
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const util = ancho - X * 2;
  const fondo = alto - 14;
  const fijar = (peso, tam, color = TINTA) => { letra(peso); pdf.setFontSize(tam).setTextColor(...color); };
  const texto = (contenido, x, y, { peso = "normal", tam = 8, color = TINTA, alinear = "left" } = {}) => {
    fijar(peso, tam, color);
    pdf.text(limpio(contenido), x, y, { align: alinear });
  };
  const partir = (contenido, ancho_, { peso = "normal", tam = 8 } = {}) => { fijar(peso, tam); return pdf.splitTextToSize(limpio(contenido), ancho_); };
  const raya = (y, color = LINEA, grosor = 0.2, x = X, largo = util) => pdf.setDrawColor(...color).setLineWidth(grosor).line(x, y, x + largo, y);
  const generado = fechaHora(ahora.toISOString());

  const encabezado = (y, titular, detalle, derecha = []) => {
    if (logo) pdf.addImage(logo, "PNG", X, y, 11, 11, "logo", "FAST");
    const x = X + (logo ? 14 : 0);
    texto("Aguas de Choluteca · Control de entregas", x, y + 2.8, { tam: 7.2, color: GRIS });
    texto(titular, x, y + 8.4, { peso: "bold", tam: 14, color: AZUL });
    if (detalle) texto(partir(detalle, util - (logo ? 14 : 0), { tam: 7.8 })[0], x, y + 12.4, { tam: 7.8, color: GRIS });
    derecha.forEach(([linea, opciones], indice) => texto(linea, X + util, y + 3.4 + indice * 4.4, { tam: 7.8, color: GRIS, alinear: "right", ...opciones }));
    raya(y + 15, AZUL, 0.5);
    return y + 15;
  };

  /* ---------- Listado ---------- */
  const columnas = [["Espera", 17], ["Abonado", 47], ["Reclamo", 52], ["Respuesta", util - 116]].reduce((lista_, [titulo, w]) => {
    const anterior = lista_.at(-1);
    return [...lista_, { titulo, w, x: anterior ? anterior.x + anterior.w : X }];
  }, []);
  const cabeza = (y) => {
    columnas.forEach((columna) => texto(columna.titulo, columna.x, y + 4, { peso: "semi", tam: 7.2, color: GRIS }));
    raya(y + 5.8, TINTA, 0.35);
    return y + 5.8;
  };
  const continuar = () => {
    pdf.addPage();
    texto(TITULO, X, 12, { peso: "semi", tam: 8 });
    texto(filtros, X + util, 12, { tam: 7.4, color: GRIS, alinear: "right" });
    return 14.5;
  };
  // Cada celda es una lista de renglones con su propio peso; la fila mide lo que su celda más alta.
  const celdasDe = (reclamo) => {
    const dias = diasDe(reclamo, ahora);
    const abierto = reclamo.estado === "SIN_RESPUESTA";
    return [
      [[reclamo.estado === "CERRADO" ? "—" : textoDias(dias), { peso: "bold", tam: 9.2, color: abierto ? ROJO : GRIS }], [`#${reclamo.id}`, { tam: 7, color: GRIS }]],
      [[nombreDe(reclamo), { peso: "semi" }], [[reclamo.clave_catastral, reclamo.numero_abonado && `ab. ${reclamo.numero_abonado}`].filter(Boolean).join(" · "), { tam: 7.4 }], [reclamo.barrio_nombre, { tam: 7.4, color: GRIS }]],
      [[`${reclamo.motivo_etiqueta} · ${documentos(reclamo.cantidad, reclamo.tipo_documento)}`, { peso: "semi" }], [textoLegible(reclamo.detalle), { tam: 7.6 }], [`Registrado el ${fechaCorta(reclamo.created_at)}${reclamo.created_by_nombre ? ` por ${reclamo.created_by_nombre}` : ""}`, { tam: 7, color: GRIS }]],
      [[tecnicoDe(reclamo), { peso: "semi" }], [estadoTexto(reclamo, ahora), { tam: 7.4, color: colorEstado(reclamo) }], [textoLegible(reclamo.respuesta), { tam: 7.6 }]]
    ];
  };
  const fila = (y, reclamo) => {
    const celdas = celdasDe(reclamo).map((renglones, indice) => renglones
      .filter(([contenido]) => String(contenido ?? "").trim())
      .flatMap(([contenido, estilo]) => partir(contenido, columnas[indice].w - 3, estilo).map((linea) => [linea, estilo])));
    const h = Math.max(...celdas.map((renglones) => renglones.length)) * 3.55 + 4;
    if (y + h > fondo) y = cabeza(continuar());
    celdas.forEach((renglones, indice) => renglones.forEach(([linea, estilo], n) => texto(linea, columnas[indice].x, y + 4.6 + n * 3.55, estilo)));
    raya(y + h);
    return y + h;
  };

  const listado = () => {
    const totales = totalesReclamos(lista, ahora);
    const grupos = gruposPorTecnico(lista);
    let y = encabezado(10, TITULO, filtros, [[generado], [plural(lista.length, "reclamo", "reclamos"), { peso: "semi", color: TINTA }]]);
    const cifras = [
      ["Sin respuesta", totales.sin_respuesta], ["Respondidos", totales.respondidos], ["Archivados", totales.archivados],
      ["El que más espera", totales.mas_antiguo == null ? "—" : textoDias(totales.mas_antiguo)]
    ];
    cifras.forEach(([rotulo, valor], indice) => {
      texto(rotulo, X + (util / 4) * indice, y + 5.4, { tam: 7.6, color: GRIS });
      texto(valor, X + (util / 4) * indice, y + 11.4, { peso: "bold", tam: 14 });
    });
    y += 15;
    raya(y);

    if (grupos.length > 1) {
      const xs = [X + 104, X + 130, X + 156, X + util];
      const cabezaTecnicos = (y0) => {
        texto("Por técnico", X, y0 + 5, { peso: "bold", tam: 9.4 });
        ["Sin respuesta", "Respondidos", "Archivados", "Total"].forEach((rotulo, indice) => texto(rotulo, xs[indice], y0 + 5, { peso: "semi", tam: 7.2, color: GRIS, alinear: "right" }));
        raya(y0 + 6.8, TINTA, 0.35);
        return y0 + 6.8;
      };
      y = cabezaTecnicos(y + 3);
      grupos.forEach((grupo) => {
        if (y + 5.4 > fondo) y = cabezaTecnicos(continuar());
        const t = totalesReclamos(grupo.items, ahora);
        texto(grupo.nombre, X, y + 3.8);
        [t.sin_respuesta, t.respondidos, t.archivados, t.total].forEach((n, indice) => texto(n || "—", xs[indice], y + 3.8, { peso: indice === 3 || (indice === 0 && n) ? "bold" : "normal", alinear: "right" }));
        y += 5.4;
        raya(y);
      });
    }

    y += 5;
    const secciones = porTecnico ? grupos : [{ nombre: "Todos los reclamos", items: lista }];
    secciones.forEach((seccion) => {
      // El rótulo nunca queda solo al pie de la hoja.
      if (y + 34 > fondo) y = continuar();
      texto(seccion.nombre, X, y + 4.5, { peso: "bold", tam: 10, color: AZUL });
      texto(plural(seccion.items.length, "reclamo", "reclamos"), X + util, y + 4.5, { tam: 7.6, color: GRIS, alinear: "right" });
      y = cabeza(y + 5.5);
      seccion.items.forEach((reclamo) => { y = fila(y, reclamo); });
      y += 6;
    });
  };

  /* ---------- Fichas ---------- */
  const ficha = (y, reclamo, dibujar) => {
    const mapa = mapas[reclamo.clave_catastral];
    const ubicacion = ubicaciones[reclamo.clave_catastral];
    const sobrante = sobrantes[reclamo.id];
    const anchoDatos = util - (mapa ? 54 : 0);
    const pinta = (...argumentos) => { if (dibujar) texto(...argumentos); };
    const inicio = y;
    if (dibujar) encabezado(y, `Reclamo de entrega #${reclamo.id}`, `Registrado el ${fechaHora(reclamo.created_at)}${reclamo.created_by_nombre ? ` por ${reclamo.created_by_nombre}` : ""}`,
      [[estadoTexto(reclamo, ahora), { peso: "bold", tam: 9, color: colorEstado(reclamo) }]]);
    y += 15;
    const cima = y;

    partir(nombreDe(reclamo), anchoDatos, { peso: "bold", tam: 12.5 }).forEach((linea, n) => { pinta(linea, X, y + 6.6 + n * 5, { peso: "bold", tam: 12.5 }); if (n) y += 5; });
    y += 10;
    const datos = [
      ["Clave catastral", reclamo.clave_catastral || "—"],
      ["Abonado", reclamo.numero_abonado || "—"],
      ["Barrio", reclamo.barrio_nombre || "—"],
      ["Reclama", `${reclamo.motivo_etiqueta} · ${documentos(reclamo.cantidad, reclamo.tipo_documento)}`],
      ["Técnico", `${tecnicoDe(reclamo)} · ${origenTexto({ origen: reclamo.responsable_origen, lote: reclamo.lote })}`],
      ...(sobrante ? [[reclamo.tipo_documento === "NOTA_COBRO" ? "Nota sobrante" : "Factura sobrante", `Lote #${sobrante.lote_id}, ${fechaConDia(sobrante.fecha)}${sobrante.motivo ? ` (${String(sobrante.motivo).toLowerCase()})` : ""}`]] : [])
    ];
    datos.forEach(([rotulo, valor]) => {
      const lineas = partir(valor, anchoDatos - 32, { peso: "semi", tam: 8.6 });
      pinta(rotulo, X, y + 3.6, { tam: 8, color: GRIS });
      lineas.forEach((linea, n) => pinta(linea, X + 30, y + 3.6 + n * 3.9, { peso: "semi", tam: 8.6 }));
      y += lineas.length * 3.9 + 1.5;
    });
    if (mapa) {
      const x = X + util - 50;
      if (dibujar) {
        pdf.addImage(mapa, "JPEG", x, cima + 3, 50, 34, `mapa-${reclamo.clave_catastral}`, "FAST");
        pdf.setDrawColor(...LINEA).setLineWidth(0.2).rect(x, cima + 3, 50, 34);
      }
      if (ubicacion) pinta(`${ubicacion.aproximada ? "Aproximada · " : ""}${Number(ubicacion.lat).toFixed(5)}, ${Number(ubicacion.lng).toFixed(5)}`, X + util, cima + 40.4, { tam: 6.8, color: GRIS, alinear: "right" });
      y = Math.max(y, cima + 42);
    }

    const bloque = (titulo, contenido, pie) => {
      y += 2;
      if (dibujar) raya(y);
      pinta(titulo, X, y + 4.8, { peso: "bold", tam: 8.4, color: AZUL });
      y += 6.4;
      if (contenido) {
        partir(contenido, util, { tam: 8.8 }).forEach((linea) => { pinta(linea, X, y + 3.4, { tam: 8.8 }); y += 4.1; });
        if (pie) { pinta(pie, X, y + 3.2, { tam: 7.4, color: GRIS }); y += 4; }
      } else for (let n = 0; n < 3; n += 1) { y += 7; if (dibujar) raya(y); }
    };
    if (String(reclamo.detalle || "").trim()) bloque("Lo que dijo el abonado", textoLegible(reclamo.detalle));
    bloque("Respuesta del técnico", textoLegible(reclamo.respuesta), reclamo.respuesta ? `${reclamo.respondido_por_nombre || "El técnico"} · ${fechaHora(reclamo.respondido_en)}` : "");
    if (reclamo.estado === "CERRADO") { y += 1; pinta(`Archivado por ${reclamo.cerrado_por_nombre || "la oficina"} · ${fechaHora(reclamo.cerrado_en)}`, X, y + 3.4, { tam: 7.6, color: GRIS }); y += 4; }
    y += 13;
    ["Firma del técnico", "Firma de la oficina"].forEach((rotulo, indice) => {
      const x = X + indice * (util / 2 + 5);
      if (dibujar) raya(y, GRIS, 0.2, x, util / 2 - 5);
      pinta(rotulo, x, y + 3.6, { tam: 7.2, color: GRIS });
    });
    y += 4;
    return y - inicio;
  };

  const fichas = () => {
    const mitad = alto / 2;
    let y = 10;
    let abajo = false;
    (porTecnico ? gruposPorTecnico(lista).flatMap((grupo) => grupo.items) : lista).forEach((reclamo, indice) => {
      const h = ficha(0, reclamo, false);
      if (indice) {
        // Dos por hoja, cada una en su mitad, para cortar por la línea. Una larga va sola.
        const cabe = !abajo && y <= mitad - 2 && mitad + 6 + h <= fondo;
        if (cabe) {
          pdf.setLineDashPattern([1.2, 1], 0); raya(mitad, GRIS, 0.2); pdf.setLineDashPattern([], 0);
          y = mitad + 6; abajo = true;
        } else { pdf.addPage(); y = 10; abajo = false; }
      }
      ficha(y, reclamo, true);
      y += h;
    });
  };

  if (formato === "fichas") fichas(); else listado();

  const paginas = pdf.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    pdf.setPage(pagina);
    texto(`Generado el ${generado}${impresoPor ? ` por ${impresoPor}` : ""} · Uso interno`, X, alto - 7, { tam: 6.8, color: GRIS });
    texto(`${pagina} de ${paginas}`, X + util, alto - 7, { tam: 6.8, color: GRIS, alinear: "right" });
  }
  return pdf;
}
