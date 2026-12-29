const normalizar = valor => String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function opcionesBusqueda({ texto, modulos, recientes, datos, historial }) {
  const q = normalizar(texto);
  const opciones = [];
  const agregar = (grupo, titulo, info, accion, valor, icono = "search") =>
    opciones.push({ grupo, titulo, info, accion, valor, icono });
  const modulo = (m, grupo) => agregar(grupo, m.label, "", "modulo", m.key, m.icon);
  if (!q) {
    for (const key of recientes) {
      const m = modulos.find(m => m.key === key);
      if (m) modulo(m, "Recientes");
    }
    for (const m of modulos.filter(m => !recientes.includes(m.key)).slice(0, 5)) modulo(m, "Módulos");
    return opciones;
  }
  const cuentas = datos.padron?.cuentas || [];
  for (const c of cuentas) {
    const ficha = historial && c.abonado;
    agregar("Abonados", [c.abonado, c.nombre].filter(Boolean).join(" · ") || c.clave,
      [c.clave, c.barrio, ficha && "Ficha e historial"].filter(Boolean).join(" · "),
      ficha ? "ficha" : "buscar", ficha ? c.abonado : c.clave || `abonado ${c.abonado}`, "users");
    if (cuentas.length === 1 || c.abonado === q || c.clave === q) {
      if (c.clave && modulos.some(m => m.key === "sigTerritorial")) {
        agregar("Acciones", "Localizar en el mapa", c.clave, "mapa", c.clave, "map");
      }
      if (ficha) agregar("Acciones", "Generar documento", "PDF · Imprimir · WhatsApp", "documento", c.abonado, "download");
    }
  }
  for (const b of datos.padron?.barrios || []) agregar("Barrios", b, "Ver abonados", "barrio", b, "map");
  for (const m of modulos.filter(m => normalizar(m.label).includes(q)).slice(0, 6)) modulo(m, "Módulos");
  for (const f of datos.fichas?.items || []) agregar("Fichas", "Ficha #" + f.id,
    [f.clave_catastral, f.barrio_colonia].filter(Boolean).join(" · "), "registro", f, "records");
  for (const i of datos.inspecciones?.items || []) agregar("Inspecciones", "Inspección " + (i.numero_inspeccion || i.id),
    [i.clave_catastral, i.estado].filter(Boolean).join(" · "), "inspeccion", i.id, "activity");
  // Sin historial, la cuenta exacta ya abre la búsqueda: no se repite el renglón.
  const exacta = opciones.some(o => o.accion === "buscar") && cuentas.some(c => [c.abonado, c.clave].includes(texto.trim()));
  if (!exacta) {
    agregar("Padrón", "Buscar «" + texto.trim() + "»", "Abrir búsqueda completa", "buscar", texto.trim());
  }
  return opciones;
}
