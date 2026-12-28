// Datos ficticios para Padrón, Códigos de barrios y Transporte (?oficina=1 en qa-shell-preview.html).
// &vacio=1 deja las tres pantallas sin datos.
const hace = (minutos) => new Date(Date.now() - minutos * 60000).toISOString();

const NOMBRES = ["Barrio Ficticio Norte", "Barrio Ficticio Sur", "Colonia de Prueba", "Residencial Ejemplo", "Colonia Inventada", "Barrio Muestra"];
let barrios = Array.from({ length: 24 }, (_, i) => ({ codigo: String(i + 1).padStart(2, "0"), barrio: `${NOMBRES[i % NOMBRES.length]} ${i + 1}`, activo: i % 9 !== 4 }));

const lotes = ["LISTO", "APLICADO", "PARCIALMENTE_APLICADO", "ERROR"].map((estado, i) => ({
  id: 90 + i, codigo_lote: `FOX-PRUEBA-0${4 - i}`, estado, fecha_recepcion: hace(1440 * (i * 7 + 1)), total_registros: 1200 - i * 14,
  registros_error: i === 2 ? 3 : 0, registros_nuevos: 12 - i, registros_modificados: 40 + i, registros_recibidos: i === 1 ? 0 : 1200 - i * 14
}));

const meta = (total, archivo, resumen) => ({ file_name: archivo, sheet_name: "Hoja1", updated_at: hace(2880), total_records: total, source_file_available: true, source_file_name: "padron-ficticio.xlsx", last_import_summary: resumen });
const aguas = meta(1186, "FOX-PRUEBA-03", { added: 12, removed: 4, changed: 9, source_rows: 1186, source: "FOXPRO_MANUAL", codigo_lote: "FOX-PRUEBA-03" });
const alcaldia = meta(3410, "alcaldia-ficticia.xlsx", { added: 31, removed: 2, changed: 18, source_rows: 3410 });

const candidatas = Array.from({ length: 34 }, (_, i) => ({ clave_catastral: `99-0${1 + (i % 9)}-${String(i + 1).padStart(2, "0")}`, nombre: i % 6 === 5 ? "" : `PERSONA FICTICIA ${i + 1}`, direccion: i % 4 ? "Calle de prueba, frente al parque" : "", caserio: "" }));

const trazo = Array.from({ length: 6 }, (_, i) => ({ latitude: 13.3017 + i * 0.0006, longitude: -87.1889 + i * 0.0004 }));
const posicion = (i, dentro) => ({ ...trazo[i], captured_at: hace(6 - i), is_on_route: dentro, deviation_meters: dentro ? 3.4 : 52.8, accuracy_meters: 5 });
const ruta = (id, extra) => ({ id, name: `Recolección de prueba ${id}`, description: "Tramo ficticio entre la calle A y la calle B.", status: "draft", assigned_user_id: 1, assigned_user_name: "Conductor de Prueba", allowed_deviation_meters: 35, route_path: trazo, tracked_path: [], latest_position: null, is_off_route: false, off_route_count: 0, ...extra });
const rutas = [
  ruta(1, { status: "active", tracked_path: [0, 1, 2, 3].map((i) => posicion(i, true)), latest_position: posicion(3, true) }),
  ruta(2, { status: "active", tracked_path: [0, 1, 2].map((i) => posicion(i, i < 2)), latest_position: posicion(2, false), is_off_route: true, off_route_count: 2 }),
  ruta(3, { description: "", assigned_user_id: null, assigned_user_name: "" })
];

let listaMayores = null;
export function responderOficina(ruta, init, { vacio = false } = {}) {
  const [camino] = ruta.split("?");
  const metodo = init?.method || "GET";
  if (camino === "/barrios" && metodo === "POST") {
    const item = JSON.parse(init.body);
    barrios = [...barrios.filter((fila) => fila.codigo !== item.codigo), item];
    return { barrios, item };
  }
  if (camino === "/barrios") return { barrios: vacio ? [] : barrios };
  // Como el servidor: un código del catálogo (hasta el 20) queda inactivo; uno agregado se borra.
  if (camino.startsWith("/barrios/") && metodo === "DELETE") {
    const codigo = decodeURIComponent(camino.slice(9));
    barrios = Number(codigo) <= 20 ? barrios.map((fila) => (fila.codigo === codigo ? { ...fila, activo: false } : fila)) : barrios.filter((fila) => fila.codigo !== codigo);
    return { barrios, codigo };
  }
  if (camino === "/claves/meta") return { meta: vacio ? null : aguas };
  if (camino === "/claves/alcaldia/meta") return { meta: vacio ? null : alcaldia };
  if (camino === "/claves/alcaldia/compare") return { summary: { exact_matches: 1022, candidate_clandestine: candidatas.length }, candidates: candidatas };
  if (camino === "/integracion/foxpro/lotes") return { rows: vacio ? [] : lotes };
  if (camino.endsWith("/verificar")) return { verification: { ok: true, verified_percent: 100, selected_lot: "FOX-PRUEBA-03", active_lot: "FOX-PRUEBA-03", active_records: 1186, verified_records: 1186, normalized_source_rows: 1186, missing_records: 0, extra_records: 0, excluded_invalid_keys: 0 } };
  if (camino.endsWith("/activar") || camino === "/claves/upload") return { meta: aguas, import_summary: aguas.last_import_summary, verification: { ok: true, verified_percent: 100, verified_records: 1186, normalized_source_rows: 1186, missing_records: 0, extra_records: 0 } };
  if (camino === "/claves/alcaldia/upload") return { meta: alcaldia, import_summary: alcaldia.last_import_summary };
  if (camino === "/claves/tercera-edad" && metodo === "GET") return listaMayores || (vacio ? { total: 0, corte: null } : { total: 2741, corte: "2026-12-04", actualizado: hace(4000), por: "Usuario de Prueba" });
  if (camino === "/claves/tercera-edad") {
    const cambios = { total: 2760, entran: vacio ? 2760 : 31, salen: vacio ? 0 : 12, corte: "2026-12-20", corte_vigente: vacio ? null : "2026-12-04", sin_padron: 2, ejemplos_sin_padron: ["99001", "99002"], sin_numero: 1 };
    if (!init.body.get("aplicar")) return { cambios };
    listaMayores = { total: 2760, corte: "2026-12-20", actualizado: hace(0), por: "Usuario de Prueba" };
    return { cambios, lista: listaMayores };
  }
  if (camino === "/transport") return vacio ? [] : rutas;
  if (/^\/transport\/\d+\//.test(camino)) return { ...rutas[0], is_on_route: true, deviation_meters: 2 };
  return undefined;
}
