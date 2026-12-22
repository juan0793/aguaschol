// La instancia pertenece a la sesión de App. Cambiar de pantalla solo retira
// al observador: una descarga ya iniciada puede terminar y reutilizarse.
export function cargarCortes(cache, fecha, pedir, notificar, forzar = false) {
  cache.observador = notificar;
  const version = fecha || cache.fecha || "";
  // La primera consulta sale antes de saber la fecha del padrón; al llegar, se le pone a lo
  // ya pedido en vez de cancelarlo y repetirlo.
  if (cache.fecha === "" && version) cache.fecha = version;
  const misma = cache.fecha === version;
  const vigente = misma && Date.now() < cache.vence;
  if (misma && cache.control && !cache.control.signal.aborted) {
    notificar(cache.estado);
    return cache.pendiente;
  }
  if (!forzar && vigente) {
    notificar(cache.estado);
    return Promise.resolve();
  }
  cache.control?.abort();
  const control = new AbortController();
  cache.control = control;
  cache.fecha = version;
  const { signal } = control;
  const previa = cache.estado?.lista;
  function publicar(estado) {
    if (signal.aborted) return;
    cache.estado = estado;
    cache.observador?.(estado);
  }
  publicar({ lista:previa, cargando:!previa, actualizando:Boolean(previa) });
  async function cargar() {
    const { lotes, resumen, incompleto, resumenes:listos = {} } = await pedir(previa ? {} : {resumenes:"1"},signal);
    if (!lotes?.length || !resumen) throw new Error("Corte no disponible");
    const fechas = new Intl.DateTimeFormat("es-HN",{timeZone:"America/Tegucigalpa",day:"numeric",month:"short",year:"numeric"});
    const dias = lotes.map(l=>l.fecha ? fechas.format(new Date(l.fecha)) : l.codigo);
    const guardados = new Map(previa?.slice(1).map(l=>[l.codigo,l.datos]));
    const lista = lotes.map((l,i)=>{
      const repetido = dias.indexOf(dias[i]) !== dias.lastIndexOf(dias[i]);
      const etiqueta = repetido && l.fecha ? dias[i]+" · "+new Date(l.fecha).toLocaleTimeString("es-HN",{
        hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false, timeZone:"America/Tegucigalpa"
      }) : undefined;
      return {...l, etiqueta, datos:i ? guardados.get(l.codigo) || listos[l.codigo] || null : resumen};
    });
    const faltan = lista.filter(l=>!l.datos);
    for (let i=0; i<faltan.length && !signal.aborted; i+=5) {
      const grupo = faltan.slice(i,i+5);
      if (!previa) publicar({ lista:[lista[0]], cargando:true, progreso:lista.length-faltan.length+i, total:lista.length });
      try {
        const { resumenes } = await pedir({grupo:grupo.map(l=>l.codigo).join(",")},signal);
        for (const lote of grupo) lote.datos = resumenes[lote.codigo] ?? null;
      } catch { /* Se conservan huecos y se ofrece reintentar. */ }
    }
    if (signal.aborted) return;
    const error = Boolean(incompleto || lista.some(l=>!l.datos));
    cache.vence = Date.now() + (error ? 15000 : 300000);
    publicar({ lista, error });
  }
  cache.pendiente = cargar().catch(()=>{
    if (signal.aborted) return;
    cache.vence = 0;
    publicar({lista:previa,error:true});
  }).finally(()=>{ if (cache.control === control) cache.control = null; });
  return cache.pendiente;
}
