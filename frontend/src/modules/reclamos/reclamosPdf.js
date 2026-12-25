// Hojas de Reclamos en carta: un listado (varios por hoja) o la ficha de cada reclamo
// (dos por hoja). Texto y líneas finas; el estado va escrito, para que se entienda en
// blanco y negro. Recibe un jsPDF en milímetros y `letra(peso)`: se prueba en Node.
import { diasDe, gruposPorTecnico, nombreDe, tecnicoDe, textoDias, totalesReclamos } from "./reclamosMesa.js";
import { GRIS, LINEA, TONOS, crearLienzo } from "../impresion/lienzo.js";
import { ESTADOS, documentos, fechaConDia, fechaCorta, fechaHora, origenTexto, plural, textoLegible } from "./reclamosFormato.js";

const ROJO = TONOS.rojo, AZUL_VIVO = TONOS.azul, VERDE = TONOS.verde;
const TITULO = "Reclamos de entrega";

const colorEstado = (reclamo) => ({ RESPONDIDO: AZUL_VIVO, CERRADO: VERDE }[reclamo.estado] || ROJO);
const estadoTexto = (reclamo, ahora) => {
  if (reclamo.estado !== "SIN_RESPUESTA") return ESTADOS[reclamo.estado].label;
  const dias = diasDe(reclamo, ahora);
  return dias ? `Sin respuesta · ${textoDias(dias)}` : "Sin respuesta · de hoy";
};

export function crearReporteReclamos(pdf, { letra, logo = null, marca = null, area, lista = [], formato = "lista", porTecnico = false, filtros = "", mapas = {}, ubicaciones = {}, sobrantes = {}, impresoPor = "", ahora = new Date() }) {
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area, ahora });
  const { X, alto, util, fondo, raya, tenue, acento: AZUL } = lienzo;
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
    return lienzo.continuacion(TITULO, filtros);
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
    raya(y + h, tenue);
    return y + h;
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

    if (grupos.length > 1) {
      const xs = [X + 104, X + 130, X + 156, X + util];
      const cabezaTecnicos = (y0) => {
        texto("Por técnico", X, y0 + 5, { peso: "titulo", tam: 11.4, color: AZUL });
        ["Sin respuesta", "Respondidos", "Archivados", "Total"].forEach((rotulo, indice) => texto(rotulo, xs[indice], y0 + 5, { peso: "semi", tam: 7.6, color: AZUL, alinear: "right" }));
        raya(y0 + 6.8, AZUL, 0.35);
        return y0 + 6.8;
      };
      y = cabezaTecnicos(y + 3);
      grupos.forEach((grupo) => {
        if (y + 5.4 > fondo) y = cabezaTecnicos(continuar());
        const t = totalesReclamos(grupo.items, ahora);
        texto(grupo.nombre, X, y + 3.8);
        [t.sin_respuesta, t.respondidos, t.archivados, t.total].forEach((n, indice) => texto(n || "—", xs[indice], y + 3.8, { peso: indice === 3 || (indice === 0 && n) ? "bold" : "normal", alinear: "right" }));
        y += 5.4;
        raya(y, tenue);
      });
    }

    y += 5;
    const secciones = porTecnico ? grupos : [{ nombre: "Todos los reclamos", items: lista }];
    secciones.forEach((seccion) => {
      // El rótulo nunca queda solo al pie de la hoja.
      if (y + 34 > fondo) y = continuar();
      texto(seccion.nombre, X, y + 4.5, { peso: "titulo", tam: 11.4, color: AZUL });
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
    const registrado = `Registrado el ${fechaHora(reclamo.created_at)}${reclamo.created_by_nombre ? ` por ${reclamo.created_by_nombre}` : ""}`;
    if (dibujar) {
      lienzo.membrete(y, { titulo: `Reclamo de entrega #${reclamo.id}`, detalle: registrado, compacto: true });
      texto(estadoTexto(reclamo, ahora), X + util, y + 19, { peso: "bold", tam: 9, color: colorEstado(reclamo), alinear: "right" });
    }
    y += 14;
    const cima = y;

    partir(nombreDe(reclamo), anchoDatos, { peso: "titulo", tam: 12.5 }).forEach((linea, n) => { pinta(linea, X, y + 6.6 + n * 5, { peso: "titulo", tam: 12.5 }); if (n) y += 5; });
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
        pdf.addImage(mapa, "JPEG", x, cima + 8, 50, 34, `mapa-${reclamo.clave_catastral}`, "FAST");
        pdf.setDrawColor(...LINEA).setLineWidth(0.2).rect(x, cima + 8, 50, 34);
      }
      if (ubicacion) pinta(`${ubicacion.aproximada ? "Aproximada · " : ""}${Number(ubicacion.lat).toFixed(5)}, ${Number(ubicacion.lng).toFixed(5)}`, X + util, cima + 45.4, { tam: 6.8, color: GRIS, alinear: "right" });
      y = Math.max(y, cima + 47);
    }

    const bloque = (titulo, contenido, pie) => {
      y += 2;
      if (dibujar) raya(y, tenue);
      pinta(titulo, X, y + 4.8, { peso: "titulo", tam: 9.6, color: AZUL });
      y += 6.4;
      if (contenido) {
        partir(contenido, util, { tam: 8.8 }).forEach((linea) => { pinta(linea, X, y + 3.4, { tam: 8.8 }); y += 4.1; });
        if (pie) { pinta(pie, X, y + 3.2, { tam: 7.4, color: GRIS }); y += 4; }
      } else for (let n = 0; n < 3; n += 1) { y += 7; if (dibujar) raya(y); }
    };
    if (String(reclamo.detalle || "").trim()) bloque("Lo que dijo el abonado", textoLegible(reclamo.detalle));
    bloque("Respuesta del técnico", textoLegible(reclamo.respuesta), reclamo.respuesta ? `${reclamo.respondido_por_nombre || "El técnico"} · ${fechaHora(reclamo.respondido_en)}` : "");
    if (reclamo.estado === "CERRADO") { y += 1; pinta(`Archivado por ${reclamo.cerrado_por_nombre || "la oficina"} · ${fechaHora(reclamo.cerrado_en)}`, X, y + 3.4, { tam: 7.6, color: GRIS }); y += 4; }
    y += 2;
    return y - inicio;
  };

  const fichas = () => {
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

  if (formato === "fichas") fichas(); else listado();

  lienzo.pie(impresoPor);
  return pdf;
}
