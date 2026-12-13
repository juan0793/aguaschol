export const servicios = {
  agua: "Agua potable", alcantarillado: "Alcantarillado", barrido: "Barrido",
  recoleccion: "Recolección", desechos_peligrosos: "Desechos peligrosos"
};
export const cero = { cuentas: 0, mora: 0, alta: 0, total: 0, capital: 0, intereses: 0 };

export function grupo(corte, barrio, servicio) {
  if (!corte) return null;
  if (!servicio && !barrio) return corte.global;
  const barrios = barrio ? corte.barrios.filter(b => b.nombre === barrio) : corte.barrios;
  if (!servicio) return barrios[0] || cero;
  const suma = { ...cero };
  for (const b of barrios) {
    const s = b.servicios[servicio];
    if (s) for (const campo of Object.keys(suma)) suma[campo] += s[campo];
  }
  return suma;
}

export function compararGrupos(actual, anterior, barrio, porServicio) {
  const nombres = porServicio ? Object.keys(servicios) : barrio ? [barrio] :
    [...new Set([...actual.barrios, ...(anterior?.barrios || [])].map(b => b.nombre))];
  return nombres.map(id => {
    const leer = corte => porServicio ? grupo(corte, barrio, id) : grupo(corte, id);
    const hoy = leer(actual);
    const antes = leer(anterior)?.total ?? null;
    return { id, nombre: porServicio ? servicios[id] : id, ...hoy, antes,
      cambio: antes == null ? null : hoy.total - antes };
  }).sort((a,b) => (b.cambio - a.cambio) || b.total - a.total);
}

// Límite superior de Tukey, calculado sobre variaciones comparables en lempiras.
export function limiteAtipico(filas) {
  const valores = filas.map(f => f.cambio).filter(Number.isFinite).sort((a,b) => a-b);
  if (valores.length < 8) return Infinity;
  const q1 = valores[Math.floor(valores.length / 4)];
  const q3 = valores[Math.floor(3 * valores.length / 4)];
  return Math.max(0, q3 + 1.5 * (q3 - q1));
}

export function corteInicial(model) {
  const resumen = (d, cuentas) => ({
    cuentas: Number(cuentas || 0), mora: Number(d?.deudores || 0), alta: Number(d?.criticos || 0),
    ...Object.fromEntries(["total","capital","intereses"].map(k => [k,Math.round((d?.[k] || 0)*100)]))
  });
  return {
    global: resumen(model.debtSummary, model.padronTotals.records),
    barrios: (model.debtBarrios || []).map(b => ({
      nombre: b.barrio_colonia || b.barrio || "Sin barrio", ...resumen(b.deuda,b.total_registros),
      servicios: Object.fromEntries((b.servicios || []).map(s => [s.field,resumen(s.deuda,s.active)]))
    }))
  };
}
