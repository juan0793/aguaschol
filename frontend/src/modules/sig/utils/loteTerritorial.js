export const money = (value) => `L ${Number(value || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const text = (value, fallback = "Sin dato") => {
  const clean = String(value ?? "").trim();
  return clean || fallback;
};

export const activeServices = (servicios = {}) =>
  Object.entries(servicios)
    .filter(([, value]) => String(value).toUpperCase() === "S")
    .map(([key]) => key.replaceAll("_", " "));

export const vinculoLabel = (estado) => ({
  linked: "Vinculado",
  probable: "Vínculo probable",
  partial: "Vínculo parcial",
  unlinked: "Sin vínculo",
  ambiguous: "Vínculo ambiguo"
}[estado] || "Sin vínculo");

const entero = (value) => Number(value || 0).toLocaleString("es-HN");
const metros = (value) => `${Number(value || 0).toLocaleString("es-HN", { maximumFractionDigits: 1 })} m`;

// "dentro" ya es la clave del lote; "cercano"/"dudoso" salen del punto más cercano.
export const claveProbableTexto = (cruce) => {
  if (!cruce) return null;
  if (cruce.varias) return { valor: cruce.claves.join(" · "), nota: `${cruce.claves.length} claves distintas en el lote` };
  if (!cruce.clave) return null;
  if (cruce.fuente === "dentro") return { valor: cruce.clave, nota: "punto de catastro dentro del lote" };
  if (cruce.fuente === "cercano") return { valor: cruce.clave, nota: `probable · punto a ${metros(cruce.distancia_m)}` };
  return { valor: cruce.clave, nota: `dudosa · punto a ${metros(cruce.distancia_m)}, otro lote casi igual de cerca` };
};

export const fuentePuntoTexto = (punto = {}) => ({
  dentro: "dentro",
  cercano: `a ${metros(punto.distancia_m)}`,
  dudoso: `a ${metros(punto.distancia_m)} · dudoso`
}[punto.fuente] || "");

export const cifrasCruce = (resumen) => {
  if (!resumen?.calculado) return [];
  const pct = (parte, total) => (total ? `${Math.round((parte / total) * 100)} %` : "");
  return [
    { key: "con", label: "Lotes con cuenta", valor: entero(resumen.lotes_con_cuenta), detalle: `${pct(resumen.lotes_con_cuenta, resumen.lotes)} de ${entero(resumen.lotes)} lotes` },
    { key: "dentro", label: "Punto dentro del lote", valor: entero(resumen.lotes_dentro), detalle: "clave segura" },
    { key: "cercano", label: "Punto cercano", valor: entero(resumen.lotes_cercano), detalle: "clave probable" },
    { key: "dudoso", label: "Solo punto dudoso", valor: entero(resumen.lotes_dudoso), detalle: "otro lote casi igual de cerca", tono: "alerta" },
    { key: "varias", label: "Con varias claves", valor: entero(resumen.lotes_varias), detalle: "revisar cuál corresponde", tono: "alerta" },
    { key: "sin", label: "Puntos sin lote", valor: entero(resumen.puntos - resumen.puntos_asignados), detalle: `a más de ${resumen.tolerancia_m} m de todo lote` }
  ];
};

export const loteTitle =(data = {}) => `Lote ${text(data.numero_lote || data.id, "sin número")}`;
