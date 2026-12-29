// Dibuja en PDF un documento descrito con las piezas de documento.js. Puro: recibe el jsPDF.
import { comoCelda, esGrupo, limpio, pieDe, textoFiltro } from "./documento.js";
import { CERO, GRIS, TINTA, TONOS, crearLienzo } from "./lienzo.js";
import { rgb } from "./areas.js";

const PAD = 1.3;
const MM = 0.3528;
const FIJAS = new Set(["num", "mono", "centro"]);

// De una columna larga basta medir los textos más largos: el ancho sale igual y no se miden miles.
const masLargos = (lista, n = 6) => (lista.length <= n ? lista : [...new Set(lista)].sort((a, b) => b.length - a.length).slice(0, n));

const contarFilas = (secciones = []) => secciones.filter(Boolean).reduce((n, s) => n + (s.filas?.length || 0) + contarFilas(s.lado), 0);

// Varios documentos seguidos: cada uno empieza en su hoja y lleva su propia numeración.
export function dibujarDocumento(pdf, doc, opciones) {
  [].concat(doc).forEach((uno, i) => {
    if (i) nuevaHoja(pdf);
    // En un lote cada hoja puede ser de otro departamento: trae su propio `estilo`.
    ajustado(pdf, uno, { ...opciones, ...uno.estilo });
  });
  return pdf;
}
const nuevaHoja = (pdf) => {
  const { pageSize } = pdf.internal, w = pageSize.getWidth(), h = pageSize.getHeight();
  pdf.addPage([w, h], w > h ? "landscape" : "portrait");
};

// Si sobran unas líneas en otra hoja, la letra y los espacios bajan un poco hasta que quepan
// (nunca menos del 80 %). Si ni así se ahorra una hoja, sale en su tamaño normal.
function ajustado(pdf, doc, opciones) {
  const desde = pdf.getNumberOfPages();
  const limpiar = () => {
    for (let i = pdf.getNumberOfPages(); i > desde; i -= 1) pdf.deletePage(i);
    nuevaHoja(pdf);
    pdf.deletePage(desde);
    pdf.setPage(desde);
  };
  const hojas = () => pdf.getNumberOfPages() - desde + 1;
  const normal = contarFilas(doc.secciones) > 70 ? 0.9 : 1;
  const lleno = dibujarUno(pdf, doc, { ...opciones, k: normal });
  const n = hojas();
  if (opciones.ajustar === false || n === 1 || n > 8 || (n > 2 && lleno > 0.45)) return;
  for (const k of [0.93, 0.86, 0.8].filter((v) => v < normal)) {
    limpiar();
    dibujarUno(pdf, doc, { ...opciones, k });
    if (hojas() < n) return;
  }
  limpiar();
  dibujarUno(pdf, doc, { ...opciones, k: normal });
}

function dibujarUno(pdf, doc, { letra, logo = null, marca = null, area, ahora = new Date(), k = 1 } = {}) {
  const desde = pdf.getNumberOfPages();
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area, ahora, k });
  const { X, util, fondo, texto, medir, partir, acento, tenue } = lienzo;
  const base = lienzo.area.texto * k;
  const aire = lienzo.area.aire * k ** 1.6;
  const raya = (y, color, grosor, x, w) => {
    if (lienzo.area.punteada && color === tenue) pdf.setLineDashPattern([0.9, 0.8], 0);
    lienzo.raya(y, color, grosor, x, w);
    if (lienzo.area.punteada) pdf.setLineDashPattern([], 0);
  };

  // En una sección con tablas lado a lado la segunda vuelve atrás: si la hoja ya existe, no se crea otra.
  const siguiente = () => {
    const hoja = pdf.getCurrentPageInfo().pageNumber;
    if (hoja < pdf.getNumberOfPages()) pdf.setPage(hoja + 1);
    else { nuevaHoja(pdf); lienzo.marca(); lienzo.continuacion(doc.titulo, doc.detalleCorto || ""); }
    return 14.6;
  };

  const anchos = (seccion, w) => {
    const { columnas, filas = [], pie } = seccion;
    const normales = filas.filter((fila) => !esGrupo(fila));
    const todas = pie ? [...normales, pie] : normales;
    for (let tam = base; ; tam -= 0.3) {
      const medidas = columnas.map((columna, i) => {
        const celdas = todas.map((fila) => comoCelda(fila[i]));
        const fija = FIJAS.has(columna.alinear) || celdas.some((c) => c.casilla);
        const mayor = (campo, t, peso = "normal") => Math.max(0, ...masLargos(celdas.flatMap((c) => String(c[campo] || "").split("\n"))).map((s) => medir(s, peso, t)));
        const nota = columna.alinear === "num" ? mayor("nota", tam * 0.86) : 0;
        const palabra = (s) => Math.max(0, ...String(s).split(/\s+/).map((p) => medir(p, "semi", tam * 0.93)));
        const cabeza = palabra(columna.titulo);
        const natural = Math.max(mayor("texto", tam, "semi") + (nota ? nota + 1 : 0), mayor("detalle", tam * 0.88), columna.alinear === "num" ? 0 : mayor("nota", tam * 0.88), celdas.some((c) => c.punto) ? 0 : 0);
        const extra = (celdas.some((c) => c.punto) ? 3 : 0) + PAD * 2;
        if (columna.ancho) return { min: columna.ancho, nat: columna.ancho, fija: true, nota };
        if (fija) return { min: Math.max(natural, cabeza, 5) + extra, nat: Math.max(natural, cabeza, 5) + extra, fija: true, nota };
        const larga = Math.max(0, ...masLargos(celdas.flatMap((c) => `${c.texto} ${c.detalle || ""}`.split(/\s+/)), 4).map((s) => medir(s, "semi", tam)));
        const nat = Math.max(natural, medir(columna.titulo, "semi", tam * 0.93)) + extra;
        return { min: Math.min(nat, Math.max(Math.min(larga, 30), cabeza, 12) + extra), nat, fija: false, nota };
      });
      const total = (campo, solo = () => true) => medidas.filter(solo).reduce((n, m) => n + m[campo], 0);
      const libres = medidas.filter((m) => !m.fija);
      const sobra = w - total("nat");
      if (sobra >= 0) {
        // Lo que sobra va a las columnas de texto (o, si no hay, entre todas).
        const reparto = libres.length ? libres : medidas;
        const peso = reparto.reduce((n, m) => n + m.nat, 0);
        return { tam, medidas: medidas.map((m) => ({ ...m, w: m.nat + (reparto.includes(m) ? (sobra * m.nat) / peso : 0) })) };
      }
      const cabe = w - total("min");
      if (cabe >= 0 || tam <= 5.8) {
        const flexible = libres.reduce((n, m) => n + (m.nat - m.min), 0) || 1;
        const escala = cabe < 0 ? w / total("min") : 1;
        return { tam, medidas: medidas.map((m) => ({ ...m, w: cabe < 0 ? m.min * escala : m.min + (m.fija ? 0 : (cabe * (m.nat - m.min)) / flexible) })) };
      }
    }
  };

  function tabla(y, seccion, { x = X, w = util } = {}) {
    const { columnas, filas = [], pie, vacio = "Sin datos para mostrar." } = seccion;
    const { tam, medidas } = anchos(seccion, w);
    const chico = tam * 0.88, entre = tam * MM * 1.24, entreChico = chico * MM * 1.24;
    let cursor = x;
    const cols = columnas.map((columna, i) => {
      const inicio = cursor; cursor += medidas[i].w;
      const izq = inicio + (i ? PAD : 0), der = inicio + medidas[i].w - (i === columnas.length - 1 ? 0 : PAD);
      return { ...columna, izq, der, w: der - izq, nota: medidas[i].nota, num: columna.alinear === "num", centro: columna.alinear === "centro" };
    });
    const lugar = (c) => (c.num ? [c.der, "right"] : c.centro ? [(c.izq + c.der) / 2, "center"] : [c.izq, "left"]);
    const cabeza = (y0) => {
      const t = tam * 0.93, alto = t * MM * 1.15;
      const titulos = cols.map((c) => partir(c.titulo, c.w + 0.3, "semi", t).slice(0, 3));
      const lineas = Math.max(1, ...titulos.map((l) => l.length));
      titulos.forEach((l, i) => { const [px, alinear] = lugar(cols[i]); l.forEach((s, k) => texto(s, px, y0 + 4.2 + (lineas - l.length + k) * alto, { peso: "semi", tam: t, color: acento, alinear, cabe: cols[i].w + 0.3 })); });
      const fin = y0 + 5.8 + (lineas - 1) * alto;
      raya(fin, acento, 0.35, x, w);
      return fin;
    };
    const cortar = () => cabeza(siguiente());

    y = cabeza(y);
    if (!filas.length) { texto(vacio, x, y + 5, { tam, color: GRIS }); raya(y + 8, tenue, 0.2, x, w); return y + 9; }

    const renglones = (celdas, peso) => cols.map((c, i) => {
      const dato = comoCelda(celdas[i]);
      const p = dato.negrita || peso === "bold" ? "bold" : c.fuerte ? "semi" : "normal";
      const sangria = dato.punto ? 3 : 0;
      // Una clave o un número de cuenta nunca se parte: si no cabe, se achica.
      const principal = c.num ? [limpio(dato.texto)] : c.alinear === "mono" ? limpio(dato.texto).split("\n") : String(dato.texto).split("\n").flatMap((s) => partir(s, c.w - sangria, p, tam));
      const abajo = [c.num ? "" : dato.nota, dato.detalle].filter(Boolean).flatMap((s) => String(s).split("\n")).flatMap((s) => partir(s, c.w - sangria, "normal", chico));
      return { dato, p, sangria, principal, abajo };
    });
    const altoDe = (partes) => Math.max(...partes.map((r) => r.principal.length * entre + r.abajo.length * entreChico + (r.dato.barra != null ? 1 : 0) + (r.dato.casilla ? 0.6 : 0))) + aire * 2 - 0.6;
    const pintar = (y0, partes, h, tinta = TINTA) => partes.forEach((r, i) => {
      const c = cols[i];
      const [px, alinear] = lugar(c);
      const linea = y0 + aire + tam * MM * 0.78;
      if (r.dato.casilla) {
        const lado = Math.min(4, h - 1.4);
        pdf.setDrawColor(...GRIS).setLineWidth(0.25).rect(c.centro ? px - lado / 2 : c.izq, y0 + (h - lado) / 2, lado, lado, "S");
        return;
      }
      const color = TONOS[r.dato.tono] || (r.dato.cero ? CERO : c.alinear === "suave" ? GRIS : tinta);
      if (r.dato.punto) pdf.setFillColor(...rgb(r.dato.punto)).circle(c.izq + 1, linea - tam * MM * 0.33, 0.95, "F");
      const hueco = c.num && c.nota ? c.nota + 1 : 0;
      r.principal.forEach((s, k) => texto(s, px - hueco + r.sangria, linea + k * entre, { peso: r.p, tam, color, alinear, cabe: c.num || c.alinear === "mono" ? c.w - hueco + 0.4 : null }));
      if (hueco && r.dato.nota) texto(r.dato.nota, c.der, linea, { tam: tam * 0.86, color: GRIS, alinear: "right" });
      r.abajo.forEach((s, k) => texto(s, px + r.sangria, linea + (r.principal.length - 1) * entre + (k + 1) * entreChico + 0.15, { tam: chico, color: GRIS, alinear }));
      if (r.dato.barra != null) {
        const largo = Math.min(c.w, 22) * Math.min(1, Math.max(0, r.dato.barra));
        if (largo > 0) pdf.setFillColor(...acento).rect(c.der - largo, y0 + h - 1.5, largo, 0.9, "F");
      }
    });

    filas.forEach((fila, indice) => {
      if (esGrupo(fila)) {
        // El subtítulo nunca queda solo al final de la hoja.
        if (y + 15 > fondo) y = cortar();
        const alto = tam * MM * 1.3 + aire + 2.2;
        texto(fila.grupo, x, y + alto - 1.5, { peso: "titulo", tam: tam + 1.4, color: acento });
        if (fila.detalle) texto(fila.detalle, x + w, y + alto - 1.5, { tam: chico, color: GRIS, alinear: "right" });
        y += alto; raya(y, tenue, 0.3, x, w);
        return;
      }
      const partes = renglones(fila);
      const h = altoDe(partes);
      // La última fila va con su total: el total no se queda solo en otra hoja.
      const conPie = pie && indice === filas.length - 1 ? tam * MM + aire * 2 + 2 : 0;
      if (y + h + conPie > fondo && y > 30) y = cortar();
      pintar(y, partes, h);
      y += h;
      raya(y, tenue, 0.2, x, w);
    });
    if (pie) {
      const partes = renglones(pie, "bold");
      const h = altoDe(partes);
      if (y + h > fondo) y = cortar();
      raya(y, acento, 0.35, x, w);
      pintar(y + 0.3, partes, h, acento);
      y += h;
    }
    return y;
  }

  const rotulo = (y, seccion, { x = X, w = util, alto = 24 } = {}) => {
    if (!seccion.titulo) return y;
    if (y + alto > fondo) y = siguiente();
    const detalle = seccion.detalle || "";
    texto(seccion.titulo, x, y + 5.6, { peso: "titulo", tam: base + 3.4, color: acento, cabe: w - (detalle ? medir(detalle, "normal", base) + 4 : 0), minimo: 7 });
    if (detalle) texto(detalle, x + w, y + 5.6, { tam: base, color: GRIS, alinear: "right" });
    y += 6.6;
    if (seccion.descripcion) partir(seccion.descripcion, w, "normal", base).forEach((linea) => { texto(linea, x, y + 2.6, { tam: base, color: GRIS }); y += base * MM * 1.3; });
    return y;
  };

  const parrafos = (y, lista, { x = X, w = util, tam = base + 0.6, vineta = false, color = TINTA, entre = 0.9 } = {}) => {
    const paso = tam * MM * 1.42;
    lista.filter(Boolean).forEach((contenido) => {
      partir(contenido, w - (vineta ? 3.4 : 0), "normal", tam).forEach((linea, i) => {
        if (y + paso > fondo) y = siguiente();
        if (vineta && !i) pdf.setFillColor(...acento).circle(x + 0.9, y + paso - tam * MM * 0.36, 0.55, "F");
        texto(linea, x + (vineta ? 3.4 : 0), y + paso, { tam, color });
        y += paso;
      });
      y += vineta ? 0.9 : entre;
    });
    return y;
  };

  // Etiqueta gris y valor debajo, en columnas, sin recuadros.
  const datos = (y, seccion, { x = X, w = util } = {}) => {
    const n = seccion.columnas || 3, hueco = 5, cw = (w - hueco * (n - 1)) / n, t = base + 1;
    for (let i = 0; i < seccion.datos.length; i += n) {
      const grupo = seccion.datos.slice(i, i + n).map(([etiqueta, valor]) => [etiqueta, partir(valor || "—", cw, "semi", t)]);
      const h = 4.6 + Math.max(...grupo.map(([, l]) => l.length)) * t * MM * 1.25 + 1.4;
      if (y + h > fondo) y = siguiente();
      grupo.forEach(([etiqueta, lineas], k) => {
        const px = x + k * (cw + hueco);
        texto(etiqueta, px, y + 3.6, { tam: base - 0.3, color: GRIS });
        lineas.forEach((linea, j) => texto(linea, px, y + 7.6 + j * t * MM * 1.25, { peso: "semi", tam: t }));
      });
      y += h; raya(y, tenue, 0.2, x, w);
    }
    return y;
  };

  const imagen = (y, { src, ancho: aw, alto: ah, maximo = 95, leyenda = "" }, { x = X, w = util } = {}) => {
    const h = Math.min(maximo, (w * ah) / aw), iw = (h * aw) / ah;
    if (y + h + 6 > fondo) y = siguiente();
    if (src) pdf.addImage(src, /^data:image.jpe?g/.test(src) ? "JPEG" : "PNG", x + (w - iw) / 2, y + 2, iw, h, undefined, "FAST");
    y += h + 3;
    if (leyenda) { texto(leyenda, x, y + 2.4, { tam: base - 0.4, color: GRIS, cabe: w }); y += 4; }
    return y;
  };

  // Líneas para escribir a mano, siempre a 8.5 mm aunque la letra se achique.
  const renglones = (y, cuantos, { x = X, w = util } = {}) => {
    for (let i = 0; i < cuantos; i += 1) {
      if (y + 8.5 > fondo) y = siguiente();
      y += 8.5; raya(y, tenue, 0.2, x, w);
    }
    return y;
  };

  // Una línea para firmar por persona, con su nombre y su cargo. No se separan entre hojas.
  const firmas = (y, seccion, { x = X, w = util } = {}) => {
    const lista = seccion.firmas, alto = (seccion.alto || 20) * k, cw = Math.min(78, w / lista.length - 8);
    if (y + alto + 10 > fondo) y = siguiente();
    y += alto;
    lista.forEach(({ nombre, cargo }, i) => {
      const centro = x + (w * (i + 0.5)) / lista.length;
      raya(y, GRIS, 0.25, centro - cw / 2, cw);
      if (nombre) texto(nombre, centro, y + 4.6, { peso: "semi", tam: base + 1, alinear: "center", cabe: cw });
      texto(cargo, centro, y + (nombre ? 8.6 : 4.6), { tam: base, color: GRIS, alinear: "center", cabe: cw });
    });
    return y + 10;
  };

  const cuerpo = (y, seccion, caja) => {
    if (seccion.firmas) return firmas(y, seccion, caja);
    const tamano = seccion.tam ? { tam: seccion.tam * k, entre: 2.6 * k } : {};
    if (seccion.dibujo) return seccion.dibujo({ ...lienzo, siguiente }, y, caja || { x: X, w: util });
    if (seccion.imagen) return imagen(y, seccion.imagen, caja);
    if (seccion.renglones) return renglones(y, seccion.renglones, caja);
    if (seccion.datos) return datos(y, seccion, caja);
    if (seccion.columnas) return tabla(y, seccion, caja);
    if (seccion.lista) return parrafos(y, seccion.lista, { ...caja, ...tamano, vineta: true });
    return parrafos(y, [].concat(seccion.texto || ""), { ...caja, ...tamano });
  };

  lienzo.marca();
  let y = lienzo.membrete(11.2, { titulo: doc.titulo, detalle: doc.detalle, derecha: [textoFiltro(doc.filtro), ...(doc.derecha || [])] });
  y = lienzo.cifras(y, doc.cifras);

  (doc.secciones || []).filter(Boolean).forEach((seccion, indice) => {
    if (seccion.salto && indice) y = siguiente();
    else y += (seccion.pegado ? 0.6 : indice || doc.cifras?.length ? 3.4 : 1.5) * k;
    if (seccion.lado) {
      const lista = seccion.lado.filter(Boolean);
      if (!lista.length) return;
      if (y + 30 > fondo) y = siguiente();
      const hoja = pdf.getCurrentPageInfo().pageNumber, inicio = y;
      const pesos = lista.map((s) => s.ancho || 1), suma = pesos.reduce((a, b) => a + b, 0), hueco = 7, libre = util - hueco * (lista.length - 1);
      let x = X, fin = { hoja, y };
      lista.forEach((s, i) => {
        const caja = { x, w: (libre * pesos[i]) / suma };
        pdf.setPage(hoja);
        const alFinal = cuerpo(rotulo(inicio, s, caja), s, caja);
        const actual = pdf.getCurrentPageInfo().pageNumber;
        if (actual > fin.hoja || (actual === fin.hoja && alFinal > fin.y)) fin = { hoja: actual, y: alFinal };
        x += caja.w + hueco;
      });
      pdf.setPage(fin.hoja); y = fin.y;
      return;
    }
    // `junto`: milímetros que deben caber debajo del título; si no caben, la sección pasa a la otra hoja.
    y = cuerpo(rotulo(y, seccion, seccion.junto ? { alto: seccion.junto * k } : {}), seccion);
  });

  if (doc.nota) {
    const notas = [].concat(doc.nota);
    const alto = notas.reduce((n, s) => n + partir(s, util, "normal", base - 0.4).length, 0) * (base - 0.4) * MM * 1.42;
    if (y + 3 + alto > lienzo.alto - 8) y = siguiente();
    parrafos(y + 2, notas, { tam: base - 0.4, color: GRIS });
  }
  lienzo.pie(pieDe(doc), desde);
  return y / lienzo.alto;
}
