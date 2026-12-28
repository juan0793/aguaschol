// Hojas de Reclamos en carta: un listado (varios por hoja), la ficha de cada reclamo (dos por
// hoja; una sola va en grande) o el informe de unas fechas. Texto y líneas finas; el estado va escrito, para que se entienda en
// blanco y negro. Recibe un jsPDF en milímetros y `letra(peso)`: se prueba en Node.
import { diasDe, diasEnResolver, gruposPorTecnico, nombreDe, tecnicoDe, textoDias, totalesReclamos, unDecimal } from "./reclamosMesa.js";
import { GRIS, TONOS, crearLienzo } from "../impresion/lienzo.js";
import { ESTADOS, documentos, fechaConDia, fechaCorta, fechaHora, origenTexto, plural, textoLegible } from "./reclamosFormato.js";

const ROJO = TONOS.rojo, AZUL_VIVO = TONOS.azul, VERDE = TONOS.verde;
const TITULO = "Reclamos de entrega";

const colorEstado = (reclamo) => ({ RESPONDIDO: AZUL_VIVO, CERRADO: VERDE }[reclamo.estado] || ROJO);
const estadoTexto = (reclamo, ahora) => {
  if (reclamo.estado !== "SIN_RESPUESTA") return ESTADOS[reclamo.estado].label;
  const dias = diasDe(reclamo, ahora);
  return dias ? `Sin respuesta · ${textoDias(dias)}` : "Sin respuesta · de hoy";
};

// En la columna de espera de un archivado va lo que tardó.
const tardo = (reclamo) => { const dias = diasEnResolver(reclamo); return dias ? textoDias(dias) : "El mismo día"; };
const solucionTexto = (reclamo) => (reclamo.estado === "CERRADO" && reclamo.solucion ? [reclamo.solucion.etiqueta, textoLegible(reclamo.nota_cierre)].filter(Boolean).join(". ") : "");

export function crearReporteReclamos(pdf, { letra, logo = null, marca = null, area, lista = [], formato = "lista", porTecnico = false, filtros = "", sobrantes = {}, resumen = null, partes = {}, periodo = "", impresoPor = "", ahora = new Date() }) {
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area, ahora });
  const { X, alto, util, fondo, raya, tenue, acento: AZUL } = lienzo;
  const detalle = formato === "informe" ? periodo : filtros;
  const LETRA = 1.09; // los tamaños de abajo, llevados a la letra vigente
  const texto = (contenido, x, y, estilo = {}) => lienzo.texto(contenido, x, y, { ...estilo, tam: (estilo.tam || 8) * LETRA });
  const partir = (contenido, w, { peso = "normal", tam = 8 } = {}) => lienzo.partir(contenido, w, peso, tam * LETRA);

  /* ---------- Listado ---------- */
  const columnas = [["Espera", 17], ["Abonado", 47], ["Reclamo", 52], ["Respuesta", util - 116]].reduce((lista_, [titulo, w]) => {
    const anterior = lista_.at(-1);
    return [...lista_, { titulo, w, x: anterior ? anterior.x + anterior.w : X }];
  }, []);
  const cabeza = (y) => {
    columnas.forEach((columna) => texto(columna.titulo, columna.x, y + 4, { peso: "semi", tam: 7.6, color: AZUL }));
    raya(y + 5.8, AZUL, 0.35);
    return y + 5.8;
  };
  const continuar = () => {
    pdf.addPage();
    lienzo.marca();
    return lienzo.continuacion(TITULO, detalle);
  };
  // Cada celda es una lista de renglones con su propio peso; la fila mide lo que su celda más alta.
  const celdasDe = (reclamo) => {
    const dias = diasDe(reclamo, ahora);
    const abierto = reclamo.estado === "SIN_RESPUESTA";
    return [
      [[reclamo.estado === "CERRADO" ? tardo(reclamo) : textoDias(dias), { peso: "bold", tam: 9.2, color: abierto ? ROJO : GRIS }], [`#${reclamo.id}`, { tam: 7, color: GRIS }]],
      [[nombreDe(reclamo), { peso: "semi" }], [[reclamo.clave_catastral, reclamo.numero_abonado && `ab. ${reclamo.numero_abonado}`].filter(Boolean).join(" · "), { tam: 7.4 }], [reclamo.barrio_nombre, { tam: 7.4, color: GRIS }]],
      [[`${reclamo.motivo_etiqueta} · ${documentos(reclamo.cantidad, reclamo.tipo_documento)}`, { peso: "semi" }], [textoLegible(reclamo.detalle), { tam: 7.6 }], [`Registrado el ${fechaCorta(reclamo.created_at)}${reclamo.created_by_nombre ? ` por ${reclamo.created_by_nombre}` : ""}`, { tam: 7, color: GRIS }]],
      [[tecnicoDe(reclamo), { peso: "semi" }], [estadoTexto(reclamo, ahora), { tam: 7.4, color: colorEstado(reclamo) }], [textoLegible(reclamo.respuesta), { tam: 7.6 }], [solucionTexto(reclamo), { tam: 7.6, color: VERDE }]]
    ];
  };
  const fila = (y, reclamo) => {
    const celdas = celdasDe(reclamo).map((renglones, indice) => renglones
      .filter(([contenido]) => String(contenido ?? "").trim())
      .flatMap(([contenido, estilo]) => partir(contenido, columnas[indice].w - 3, estilo).map((linea) => [linea, estilo])));
    const h = Math.max(...celdas.map((renglones) => renglones.length)) * 3.55 + 4;
    if (y + h > fondo) y = cabeza(continuar());
    celdas.forEach((renglones, indice) => renglones.forEach(([linea, estilo], n) => texto(linea, columnas[indice].x, y + 4.6 + n * 3.55, estilo)));
    raya(y + h, tenue);
    return y + h;
  };

  const tablaTecnicos = (y, filas) => {
    const xs = [X + 104, X + 130, X + 156, X + util];
    const cabezaTecnicos = (y0) => {
      texto("Por técnico", X, y0 + 5, { peso: "titulo", tam: 11.4, color: AZUL });
      ["Sin respuesta", "Respondidos", "Archivados", "Total"].forEach((rotulo, indice) => texto(rotulo, xs[indice], y0 + 5, { peso: "semi", tam: 7.6, color: AZUL, alinear: "right" }));
      raya(y0 + 6.8, AZUL, 0.35);
      return y0 + 6.8;
    };
    if (y + 20 > fondo) y = continuar();
    y = cabezaTecnicos(y + 3);
    filas.forEach((t) => {
      if (y + 5.4 > fondo) y = cabezaTecnicos(continuar());
      texto(t.nombre, X, y + 3.8);
      [t.sin_respuesta, t.respondidos, t.archivados, t.total].forEach((n, indice) => texto(n || "—", xs[indice], y + 3.8, { peso: indice === 3 || (indice === 0 && n) ? "bold" : "normal", alinear: "right" }));
      y += 5.4;
      raya(y, tenue);
    });
    return y;
  };
  const listaCompleta = (y, secciones) => {
    secciones.forEach((seccion) => {
      // El rótulo nunca queda solo al pie de la hoja.
      if (y + 34 > fondo) y = continuar();
      texto(seccion.nombre, X, y + 4.5, { peso: "titulo", tam: 11.4, color: AZUL });
      texto(plural(seccion.items.length, "reclamo", "reclamos"), X + util, y + 4.5, { tam: 7.6, color: GRIS, alinear: "right" });
      y = cabeza(y + 5.5);
      seccion.items.forEach((reclamo) => { y = fila(y, reclamo); });
      y += 6;
    });
    return y;
  };

  /* ---------- Informe de unas fechas ---------- */
  const titular = (y, titulo) => { texto(titulo, X, y + 5, { peso: "titulo", tam: 11.4, color: AZUL }); return y + 7.5; };
  const barras = (y, titulo, filas) => {
    if (y + 22 > fondo) y = continuar();
    y = titular(y + 4, titulo);
    const mayor = Math.max(1, ...filas.map((item) => item.total)), base = X + 66, largo = util - 66 - 12;
    filas.forEach((item, n) => {
      if (y + 5.6 > fondo) y = titular(continuar() + 1, `${titulo}, continúa`);
      texto(item.nombre, X, y + 3.7, { cabe: 63 });
      pdf.setFillColor(...(n ? tenue : AZUL)).rect(base, y + 0.8, Math.max(0.8, (largo * item.total) / mayor), 3.6, "F");
      texto(item.total, X + util, y + 3.7, { peso: "bold", alinear: "right" });
      y += 5.6;
    });
    return y;
  };
  const tablaPersonas = (y) => {
    const titulo = "Personas que más reclaman";
    if (y + 22 > fondo) y = continuar();
    y = titular(y + 4, titulo);
    if (!resumen.personas.length) { texto("Nadie reclamó más de una vez en estas fechas.", X, y + 3, { color: GRIS }); return y + 5; }
    const xs = [X, X + 84, X + 116];
    const rotulos = (y0) => {
      ["Abonado", "Clave", "Barrio"].forEach((rotulo, n) => texto(rotulo, xs[n], y0 + 2, { peso: "semi", tam: 7.6, color: AZUL }));
      texto("Reclamos", X + util, y0 + 2, { peso: "semi", tam: 7.6, color: AZUL, alinear: "right" });
      raya(y0 + 3.6, AZUL, 0.35);
      return y0 + 3.6;
    };
    y = rotulos(y);
    resumen.personas.forEach((persona) => {
      if (y + 5.4 > fondo) y = rotulos(titular(continuar() + 1, `${titulo}, continúa`));
      texto(persona.abonado ? `${persona.nombre}, ab. ${persona.abonado}` : persona.nombre, xs[0], y + 3.8, { cabe: 81 });
      texto(persona.clave || "—", xs[1], y + 3.8, { cabe: 30 });
      texto(persona.barrio || "—", xs[2], y + 3.8, { cabe: 52 });
      texto(persona.total, X + util, y + 3.8, { peso: "bold", alinear: "right" });
      y += 5.4;
      raya(y, tenue);
    });
    return y;
  };
  const informe = () => {
    lienzo.marca();
    let y = lienzo.membrete(11.2, { titulo: TITULO, detalle });
    partir(resumen.frase, util, { tam: 10 }).forEach((linea) => { texto(linea, X, y + 5, { tam: 10 }); y += 4.8; });
    y = lienzo.cifras(y + 2, [[resumen.total, "Entraron"], [resumen.archivados, "Archivados"], [resumen.abiertos, "Siguen abiertos"], ...(resumen.dias_promedio == null ? [] : [[unDecimal(resumen.dias_promedio), "Días en promedio para resolver"]])]);
    if (partes.barrios) y = barras(y, "Barrios con más reclamos", resumen.barrios);
    if (partes.personas) y = tablaPersonas(y);
    if (partes.motivos) y = barras(y, "Por qué reclaman", resumen.motivos);
    if (partes.tecnicos) y = tablaTecnicos(y, resumen.tecnicos);
    if (partes.lista) listaCompleta(y + 5, [{ nombre: "Todos los reclamos", items: lista }]);
  };

  const listado = () => {
    const totales = totalesReclamos(lista, ahora);
    const grupos = gruposPorTecnico(lista);
    lienzo.marca();
    let y = lienzo.membrete(11.2, { titulo: TITULO, detalle: filtros });
    y = lienzo.cifras(y, [
      [totales.sin_respuesta, "Sin respuesta"], [totales.respondidos, "Respondidos"], [totales.archivados, "Archivados"],
      [totales.mas_antiguo == null ? "—" : textoDias(totales.mas_antiguo), "El que más espera"], [lista.length, "En esta lista"]
    ]);

    if (grupos.length > 1) y = tablaTecnicos(y, grupos.map((grupo) => ({ nombre: grupo.nombre, ...totalesReclamos(grupo.items, ahora) })));
    listaCompleta(y + 5, porTecnico ? grupos : [{ nombre: "Todos los reclamos", items: lista }]);
  };

  /* ---------- Fichas ---------- */
  // Sin mapa y sin firmas: los datos, lo que dijo, lo que respondió el técnico y cómo terminó.
  const ficha = (y, reclamo, dibujar, e = 1) => {
    const sobrante = sobrantes[reclamo.id];
    const cerrado = reclamo.estado === "CERRADO";
    const pinta = (contenido, x, y0, { tam = 8, ...estilo } = {}) => { if (dibujar) texto(contenido, x, y0, { ...estilo, tam: tam * e }); };
    const partirE = (contenido, w, { tam = 8, ...estilo } = {}) => partir(contenido, w, { ...estilo, tam: tam * e });
    const inicio = y;
    const registrado = `Registrado el ${fechaHora(reclamo.created_at)}${reclamo.created_by_nombre ? ` por ${reclamo.created_by_nombre}` : ""}`;
    if (e > 1) y = dibujar ? lienzo.membrete(y, { titulo: `Reclamo de entrega #${reclamo.id}`, detalle: registrado }) + 4 : y + 40;
    else { if (dibujar) lienzo.membrete(y, { titulo: `Reclamo de entrega #${reclamo.id}`, detalle: registrado, compacto: true }); y += 14; }

    const estado = estadoTexto(reclamo, ahora);
    const anchoEstado = lienzo.medir(estado, "bold", 9 * e * LETRA) + 6;
    pinta(estado, X + util, y + 6.4 * e, { peso: "bold", tam: 9, color: colorEstado(reclamo), alinear: "right" });
    partirE(nombreDe(reclamo), util - anchoEstado, { peso: "titulo", tam: 12.5 }).forEach((linea, n) => { if (n) y += 5 * e; pinta(linea, X, y + 6.6 * e, { peso: "titulo", tam: 12.5 }); });
    y += 10 * e;
    const datos = [
      ["Clave catastral", reclamo.clave_catastral || "—"],
      ["Abonado", reclamo.numero_abonado || "—"],
      ["Barrio", reclamo.barrio_nombre || "—"],
      ["Reclama", `${reclamo.motivo_etiqueta} · ${documentos(reclamo.cantidad, reclamo.tipo_documento)}`],
      ["Técnico", `${tecnicoDe(reclamo)} · ${origenTexto({ origen: reclamo.responsable_origen, lote: reclamo.lote })}`],
      ...(sobrante ? [[reclamo.tipo_documento === "NOTA_COBRO" ? "Nota sobrante" : "Factura sobrante", `Lote #${sobrante.lote_id}, ${fechaConDia(sobrante.fecha)}${sobrante.motivo ? ` (${String(sobrante.motivo).toLowerCase()})` : ""}`]] : [])
    ];
    datos.forEach(([rotulo, valor]) => {
      const lineas = partirE(valor, util - 32 * e, { peso: "semi", tam: 8.6 });
      pinta(rotulo, X, y + 3.6 * e, { tam: 8, color: GRIS });
      lineas.forEach((linea, n) => pinta(linea, X + 30 * e, y + (3.6 + n * 3.9) * e, { peso: "semi", tam: 8.6 }));
      y += (lineas.length * 3.9 + 1.5) * e;
    });

    const bloque = (titulo, contenido, { pie = "", renglones = 0, color, peso } = {}) => {
      y += 2 * e;
      if (dibujar) raya(y, tenue);
      pinta(titulo, X, y + 4.8 * e, { peso: "titulo", tam: 9.6, color: AZUL });
      y += 6.4 * e;
      if (contenido) partirE(contenido, util, { tam: 8.8, peso }).forEach((linea) => { pinta(linea, X, y + 3.4 * e, { tam: 8.8, color, peso }); y += 4.1 * e; });
      if (pie) partirE(pie, util, { tam: 7.6 }).forEach((linea) => { pinta(linea, X, y + 3.2 * e, { tam: 7.6, color: GRIS }); y += 3.7 * e; });
      for (let n = 0; n < renglones; n += 1) { y += 7 * e; if (dibujar) raya(y); }
    };
    if (String(reclamo.detalle || "").trim()) bloque("Lo que dijo el abonado", textoLegible(reclamo.detalle));
    if (reclamo.respuesta) bloque("Respuesta del técnico", textoLegible(reclamo.respuesta), { pie: `${reclamo.respondido_por_nombre || "El técnico"} · ${fechaHora(reclamo.respondido_en)}` });
    else if (cerrado) bloque("Respuesta del técnico", "El reclamo se cerró sin su respuesta.", { color: GRIS });
    else bloque("Respuesta del técnico", reclamo.devuelto?.nota ? `Falta: ${textoLegible(reclamo.devuelto.nota)}` : "", { renglones: 3 });
    if (cerrado) bloque("Solución", reclamo.solucion?.etiqueta || "Archivado", { peso: "semi", pie: [textoLegible(reclamo.nota_cierre), `Cerrado por ${reclamo.cerrado_por_nombre || "la oficina"} el ${fechaHora(reclamo.cerrado_en)}`, reclamo.avisado ? "Ya se le avisó al abonado." : ""].filter(Boolean).join("\n") });
    else bloque("Solución", "Pendiente, todavía no se ha cerrado.", { color: GRIS });
    y += 2;
    return y - inicio;
  };

  const fichas = () => {
    if (lista.length === 1) {
      // Una sola va en grande; si el texto es muy largo, se achica para no pasar de hoja.
      const e = [1.3, 1.15, 1.02].find((tamano) => ficha(11.2, lista[0], false, tamano) + 11.2 <= fondo) || 1;
      lienzo.marca();
      ficha(e > 1 ? 11.2 : 9, lista[0], true, e);
      return;
    }
    const mitad = alto / 2;
    let y = 9;
    let abajo = false;
    (porTecnico ? gruposPorTecnico(lista).flatMap((grupo) => grupo.items) : lista).forEach((reclamo, indice) => {
      const h = ficha(0, reclamo, false);
      if (indice) {
        // Dos por hoja, cada una en su mitad, para cortar por la línea. Una larga va sola.
        const cabe = !abajo && y <= mitad - 2 && mitad + 5 + h <= fondo;
        if (cabe) {
          pdf.setLineDashPattern([1.2, 1], 0); raya(mitad, GRIS, 0.2); pdf.setLineDashPattern([], 0);
          y = mitad + 5; abajo = true;
        } else { pdf.addPage(); y = 9; abajo = false; }
      }
      ficha(y, reclamo, true);
      y += h;
    });
  };

  if (formato === "fichas") fichas(); else if (formato === "informe") informe(); else listado();

  lienzo.pie(impresoPor);
  return pdf;
}
