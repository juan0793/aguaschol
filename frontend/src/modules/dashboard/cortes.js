export const servicios = {
  agua: "Agua potable", alcantarillado: "Alcantarillado", barrido: "Barrido",
  recoleccion: "Recolección", desechos_peligrosos: "Desechos peligrosos"
};
export const cero = { cuentas: 0, mora: 0, alta: 0, total: 0, capital: 0, intereses: 0 };

export function grupo(corte, barrio, servicio) {
  if (!corte) return null;
  if (!servicio && !barrio) return corte.global;
  const barrios = barrio ? corte.barrios.filter(b => b.nombre === barrio) : corte.barrios;
  if (barrio && !barrios.length) return null;
  if (!servicio) return barrios[0];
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
      cambio: antes == null || !hoy ? null : hoy.total - antes };
  }).sort((a,b) => (a.cambio == null) - (b.cambio == null) || b.cambio - a.cambio || b.total - a.total);
}

export const tiposGrafica = { linea:"Línea", barras:"Barras", cambio:"Variación" };

export function serieGrafica(serie, tipo) {
  if (tipo !== "cambio") return serie;
  return serie.slice(1).map(({ corte, valor }, i) => ({
    corte, desde:serie[i].corte,
    valor: valor == null || serie[i].valor == null ? null : valor - serie[i].valor
  }));
}

export function escalaGrafica(valores, tipo) {
  const min = Math.min(...valores), max = Math.max(...valores);
  const amplitud = Math.max(Math.abs(min), Math.abs(max), 1);
  const margen = Math.max((max - min) / 10, amplitud * 0.001, 1);
  const inferior = tipo === "linea" ? (min >= 0 ? Math.max(0,min-margen) : min-margen) : Math.min(0,min);
  const superior = tipo === "linea" ? max+margen : Math.max(0,max);
  const bruto = Math.max(1,(superior-inferior)/5);
  const unidad = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1,1.5,2,2.5,3,4,5,6,8,10].find(n => n*unidad >= bruto) * unidad;
  const base = Math.floor(inferior/paso)*paso;
  const tramos = Math.max(1,Math.ceil((superior-base)/paso));
  return { base, paso, tramos, amplitud };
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
