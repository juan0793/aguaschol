import React from "react";
import ReactDOM from "react-dom/client";
import { Bell } from "lucide-react";
import BuscadorGlobal from "../app/BuscadorGlobal";
import "../app/appChrome.css";
import AppSidebar from "../components/sidebar/AppSidebar.jsx";
import { buildSidebarSections } from "../components/sidebar/sidebarConfig.js";
import ciudad from "../../../backend/data/ciudad-tablero.json";
import TableroCiudad from "../modules/dashboard/ciudad/TableroCiudad";
import { corteInicial } from "../modules/dashboard/cortes";
import { Icon } from "../components/Icon";
import "../styles.css";
import "../components/sidebar/sidebar.css";
import "../components/ds/design-system.css";

// Banco de pruebas del Tablero (la ciudad). El plano es el de la app; nombres y cifras son
// inventados. ?vista=deuda|entregas|pendientes abre esa vista · ?sinplano = no carga el plano.

// La forma la fija debtRankingAll: barrio_colonia, deuda, servicios, total_registros.
const barrio = (nombre, total, deudores, criticos, registros) => ({
  barrio_colonia: nombre,
  total_registros: registros,
  deuda: { capital: total * 0.5, intereses: total * 0.5, total, deudores, criticos },
  servicios: [
    { field: "agua", label: "Agua", active: registros, inactive: 0, unknown: 0, deuda: { total: total * 0.6 } },
    { field: "recoleccion", label: "Recolección de desechos", active: registros, inactive: 0, unknown: 0, deuda: { total: total * 0.4 } }
  ]
});

// Siete dias terminando hoy, con la forma que arma lastDaysSeries.
const serie = (totales) =>
  totales.map((total, index) => ({ key: `2026-09-${String(16 + index).padStart(2, "0")}`, total }));

// Un barrio inventado por cada código del plano, y dos que el plano no tiene.
const azar = (semilla) => { const x = Math.sin(semilla * 12.9898) * 43758.5453; return x - Math.floor(x); };
const PRUEBA = ["LAS ACACIAS", "SAN MIGUEL", "EL MIRADOR", "LOS PINOS", "SANTA ROSA", "LA CEIBA", "EL PORVENIR", "VISTA HERMOSA"];
const codigos = [...new Set(ciudad.m.map(([codigo]) => codigo).filter(Boolean))].sort();
const manzanasDe = (codigo) => ciudad.m.filter(([k]) => k === codigo).length;
const codigoDe = new Map([...codigos, "901", "902"].map((codigo, i) => [`${i % 2 ? "COL." : "BO."} ${PRUEBA[i % PRUEBA.length]} ${codigo}`, codigo]));
const barriosQA = [...codigoDe].map(([nombre, codigo], i) => {
  const cuentas = Math.round((manzanasDe(codigo) || 30) * (8 + azar(i) * 14));
  return barrio(nombre, cuentas * (3000 + azar(i + 90) * 17000), Math.round(cuentas * 0.75), Math.round(cuentas * 0.5), cuentas);
});

// Respuestas de los módulos que alimentan los depósitos y los pendientes.
// ?calma = nada atrasado · ?falla = inspecciones y reclamos no responden.
const opciones = new URLSearchParams(window.location.search);
const calma = opciones.has("calma");
const falla = opciones.has("falla");
const diasAtras = (dias) => new Date(Date.now() - dias * 86400000).toISOString();
const ficha = (id, estado, dias) => ({ id, estado_operativo: estado, estado_padron: "clandestino", created_at: diasAtras(dias), codigo_barrio: codigos[(id * 7) % codigos.length], barrio_colonia: `Barrio de prueba ${codigos[(id * 7) % codigos.length]}` });
const respuestas = {
  "/clandestinos/fichas": {
    items: calma ? [] : [...Array.from({ length: 7 }, (_, i) => ficha(i + 1, "pending", 15 + i * 25)), ...Array.from({ length: 5 }, (_, i) => ficha(30 + i, "confirmed", 20))],
    counts: { draft: 2, pending: 21, visit: 9, confirmed: 14, regularization: 9, regularized: 31, discarded: 12 }
  },
  "/clandestinos/banco": { counts: { clandestino: 300, sin_determinar: 72, registrado: 4 }, sin_asignar: calma ? 0 : 120, items: [] },
  "/inspecciones/resumen": { asignadas: 5, en_proceso: 3, seguimiento: 2, finalizadas_mes: 14, finalizadas_mes_anterior: 11, bandeja: calma ? [] : [{ id: 41, estado: "ASIGNADA", antiguedad_dias: 38, clave_catastral: "44-01-02" }, { id: 42, estado: "ASIGNADA", antiguedad_dias: 9, clave_catastral: "28-01-02" }] },
  "/entregas/resumen": { asignadas: 1840, entregadas: 1702, pendientes: 98, reentregadas: 40, no_localizadas: 7, pendientes_mas_7_dias: calma ? 0 : 31, lotes_abiertos: 4, efectividad: 92.5 }
};
const apiFetch = async (ruta) => {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const { pathname } = new URL(ruta, window.location.origin);
  const cuerpo = falla && pathname === "/inspecciones/resumen" ? null : respuestas[pathname];
  return new Response(JSON.stringify(cuerpo || { message: "Error de prueba" }), { status: cuerpo ? 200 : 500, headers: { "Content-Type": "application/json" } });
};
const model = {
  userName: "ana díaz",
  apiFetch,
  abrirMenu: (key, opciones) => { window.__abierto = `${key} ${opciones?.barrio || ""}`; },
  abrirReclamo: (id) => { window.__abierto = `reclamo ${id}`; },
  fetchCiudad: async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (opciones.has("sinplano")) throw new Error("Error de prueba");
    return ciudad;
  },
  fetchReclamos: async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (falla) throw new Error("Error de prueba");
    return { abiertos: calma ? [] : [{ id: 7, estado: "SIN_RESPUESTA", barrio_codigo: "14", created_at: diasAtras(22) }, { id: 8, estado: "SIN_RESPUESTA", created_at: diasAtras(5) }] };
  },
  cacheCortes: {},
  fetchCorte: async ({codigo, detalle, barrio, filtro, anterior, grupo, pagina, buscar}) => {
    if (grupo) {
      const resumenes = {};
      for (const id of grupo.split(",")) resumenes[id] = (await model.fetchCorte({codigo:id})).resumen;
      return { resumenes };
    }
    const resumen = corteInicial(model);
    const sinHistoria = new URLSearchParams(location.search).get("lotes") === "no";
    const lotes = Array.from({length:sinHistoria ? 1 : 20}, (_,i)=>({
      codigo:"qa-"+i, fecha:new Date(Date.UTC(2026,10,4-7*i,14)).toISOString()
    }));
    const i = Math.max(0,lotes.findIndex(l=>l.codigo===codigo));
    if (detalle) {
      const serie = lotes.map((_,j)=>[78100,0,65000,59000,48000,44000,41000,38000][j] ?? 38000-j*1300);
      const total = serie[i];
      const filas = filtro && !["mora","reincidente"].includes(filtro) ? [] :
        [{nombre:"000123", barrio:barrio || "BO. CABAÑAS", total, antes:serie[lotes.findIndex(l=>l.codigo===anterior)] ?? null, serie, reincidente:i===0,
          titular:"María Elena Rivera", clave:"01-02-003-004", capital:Math.min(68000,total), intereses:Math.max(0,total-68000), servicios:["agua","alcantarillado","recoleccion"]}];
      const cuentas = filas.flatMap(fila => Array.from({length:14},(_,n)=>({
        ...fila,nombre:String(123+n).padStart(6,"0"),titular:n ? "Abonado de prueba "+n : fila.titular
      }))).filter(fila=>fila.nombre.includes(buscar || ""));
      const inicio = Number(pagina || 0)*10;
      return {filas:cuentas.slice(inicio,inicio+10),cantidad:cuentas.length};
    }
    // La mora sube con la facturación cada cinco cortes y baja con los pagos.
    let total = 0;
    resumen.barrios.forEach((b, j) => {
      b.codigo = codigoDe.get(b.nombre);
      for (let k = 0; k < i; k += 1) b.total -= Math.round(b.total * ((k + 2) % 5 === 0 ? 0.03 : -0.007) * (0.2 + azar(j * 31 + k) * 1.6));
      total += b.total;
    });
    // Como en producción: el corte más viejo se importó sin saldos.
    resumen.global.total = i === lotes.length - 1 && i ? 0 : total;
    resumen.global.mora += i * 9;
    return {lotes,resumen};
  },
  navigate: (view) => { window.__abierto = `${view} ${window.location.hash}`; },
  refresh: () => {},
  refreshing: false,
  connectionStatus: "live",
  syncLabel: "Sincronizado hace un momento",
  lastUpdatedAt: "2026-11-15T14:42:00Z",
  padronTotals: { records: 25158, barrios: 127, updatedAt: "2026-11-04T14:05:00Z" },
  onlineUsers: [
    { id: 1, full_name: "Ana Díaz", roleLabel: "Administradora" },
    { id: 2, full_name: "Diego Andino", roleLabel: "Técnico" },
    { id: 3, full_name: "Elena López", roleLabel: "Validadora" },
    { id: 4, full_name: "Luis Herrera", roleLabel: "Técnico" }
  ],
  metrics: [
    { key: "records", label: "Fichas activas", value: 55, helper: "3 movimientos hoy · 6 ayer", series: serie([4, 7, 0, 5, 9, 6, 3]), icon: "records", tone: "" },
    { key: "gps", label: "Puntos GPS", value: 5394, helper: "18 hoy · promedio 31 por día", series: serie([42, 38, 0, 0, 51, 67, 18]), icon: "map", tone: "is-map" },
    { key: "online", label: "Usuarios en línea", value: 7, helper: "10 usuarios registrados", icon: "users", tone: "is-live" },
    { key: "alerts", label: "Alertas", value: 10, helper: "Pendientes con plazo crítico", trend: "4 vencidas / 2 vencen hoy", breakdown: { overdue: 4, due: 2, upcoming: 4 }, icon: "warning", tone: "is-critical" }
  ],
  attention: [
    { key: "c", level: "Informativo", tone: "is-info", title: "Jornada activa", detail: "Hoy: puntos listos para revisar.", count: 18, icon: "map", actionView: "mapReports" },
    { key: "b", level: "Atención", tone: "is-warning", title: "Fichas sin foto", detail: "Fichas visibles que aún no tienen evidencia fotográfica.", count: 36, icon: "records", actionView: "records" },
    { key: "a", level: "Crítico", tone: "is-warning", title: "Fichas con plazo crítico", detail: "En alerta o vencidas por la regla de 7 días hábiles.", count: 10, icon: "warning", actionView: "records", filter: "alerts" }
  ],
  debtSummary: { ...barriosQA.reduce((suma, b) => Object.fromEntries(Object.keys(suma).map((k) => [k, suma[k] + b.deuda[k]])), { capital: 0, intereses: 0, total: 0, deudores: 0, criticos: 0 }) },
  debtBarrios: barriosQA,
  // Responde como /claves/padron/lotes/comparacion (?lotes=no: sin lote anterior).
  fetchLotesComparacion: async (anterior = "") => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const lotes = [
      { codigo: "FOX-20261028-0800", fecha_extraccion: "2026-10-28T14:00:00Z", estado: "APLICADO" },
      { codigo: "FOX-20261021-0800", fecha_extraccion: "2026-10-21T14:00:00Z", estado: "APLICADO" }
    ];
    const base = { ok: true, actual: { codigo: "FOX-20261104-0800", fecha_extraccion: "2026-11-04T14:00:00Z", fecha_recepcion: "2026-11-04T14:10:00Z", fecha_corte: "2026-11-04T18:09:00Z" }, lotes,
      pendiente: new URLSearchParams(window.location.search).has("pendiente") ? { codigo: "FOX-20261105-0800", fecha_extraccion: "2026-11-05T14:00:00Z", fecha_recepcion: "2026-11-05T14:12:00Z", nuevos: 6, modificados: 2140 } : null };
    if (new URLSearchParams(window.location.search).get("lotes") === "no") return { ...base, lotes: [], disponible: false, motivo: "Todavía no hay un lote anterior aplicado para comparar." };
    const k = anterior === lotes[1].codigo ? 2 : 1;
    return {
      ...base,
      anterior: lotes[k - 1],
      disponible: true,
      comparacion: {
        anterior: { cuentas: 25158 - 6 * k, con_mora: 19106 - 210 * k, mora_alta: 12925 + 75 * k, capital: 0, intereses: 0, total: 231919057.42 - 4120000 * k },
        actual: { cuentas: 25158, con_mora: 19106, mora_alta: 12925, capital: 0, intereses: 0, total: 231919057.42 },
        movimientos: {
          nuevas: { cuentas: 9 * k, monto: 18400 * k }, salieron: { cuentas: 3 * k, monto: 2100 * k },
          aumentaron: { cuentas: 8120 * k, monto: 6905000 * k }, bajaron: { cuentas: 1020 * k, monto: 1980000 * k },
          saldaron: { cuentas: 431 * k, monto: 821300 * k }, cayeron_en_mora: { cuentas: 640 * k, monto: 512000 * k },
          sin_cambio: 15200, cambio_servicio: 37 * k, cambio_barrio: 4 * k
        },
        barrios: {
          subieron: [["BO. CABAÑAS", 910000], ["COL. JULIO MIDENCE", 640500], ["RESIDENCIAL MONTELIMAR 1 Y 2", 512300], ["BO. LA LIBERTAD", 388000], ["COL. VENECIA", 240100], ["BO. SAN JUAN", 98000]]
            .map(([barrio, d], i) => ({ barrio, antes: 9000000, ahora: 9000000 + d * k, diferencia: d * k, cuentas: i === 2 ? 4 : 0 })),
          bajaron: [["BO. EL CENTRO", -310000], ["COL. LAS COLINAS", -122000], ["BO. EL TAMARINDO", -41000]]
            .map(([barrio, d]) => ({ barrio, antes: 6000000, ahora: 6000000 + d * k, diferencia: d * k, cuentas: -1 })),
          con_cambios: 118
        }
      }
    };
  },
  // Responde como el endpoint /claves/services/accounts.
  fetchServiceAccounts: async (field) =>
    new Promise((resolve) =>
      setTimeout(
        () =>
          resolve({
            ok: true,
            field,
            total_cuentas: 42,
            cuentas: [
              { clave_catastral: "14-02-06-03", abonado: "10233", nombre: "INDUSTRIAS DEL SUR S. DE R.L.", barrio_colonia: "BO. EL CENTRO", deuda: 184320.55 },
              { clave_catastral: "43-19-06", abonado: "20981", nombre: "HOSPITAL DEL VALLE", barrio_colonia: "COL. VENECIA", deuda: 96210.1 },
              { clave_catastral: "21-08-11", abonado: "30114", nombre: "TALLER MECÁNICO LA ESPERANZA", barrio_colonia: "BO. CABAÑAS", deuda: 45980.33 }
            ]
          }),
        250
      )
    ),
  feed: [
    { key: 1, title: "Ficha 0301-0012-0045 actualizada", detail: "admin · hace 4 minutos", icon: "records" },
    { key: 2, title: "Punto GPS registrado en COL. VENECIA", detail: "Melisa Maradiaga · hace 12 minutos", icon: "map" },
    { key: 3, title: "Lote FOX-20261105-0800 recibido", detail: "Importación · hace 30 minutos", icon: "download" },
    { key: 4, title: "Ficha 0214-0031-0007 validada", detail: "Elena López · hace 47 minutos", icon: "records" },
    { key: 5, title: "Inspección INS-0412 cerrada", detail: "Diego Andino · hace 1 hora", icon: "records" }
  ],
  // Responde como /entregas/avance-mes (ver avanceEntregasResumen.test.mjs).
  fetchAvanceEntregas: async () => ({
    desde: "2026-11-01", total: 76, entregados: 41, en_curso: 6, documentos_entregados: 15604, documentos_asignados: 25158,
    hoy: { lotes: 6, abiertos: 4, asignadas: 2180, entregadas: 1310 },
    tiempos: [1, 2, 3].map((id) => ({ responsable_id: id, nombre: ["Diego Andino", "Luis Herrera", "Melisa Maradiaga"][id - 1], barrios: 19, terminados: 5, lugar: null, completado_en: null, tiempos: { minutos: 830, documentos: 1204, efectividad: 96, barrios: [
      ["Colonia Ficticia", 300, 380], ["Barrio de Prueba Norte", 240, 410], ["Barrio Ejemplo Sur", 170, 234], ["Colonia Muestra", 120, 180]
    ].map(([nombre, minutos, documentos]) => ({ nombre, jornadas: 1, minutos, documentos, parte_tiempo: Math.round(minutos / 8.3), parte_documentos: Math.round(documentos / 12.04) })) } })),
    completados: [{ responsable_id: 5, nombre: "Rosa Medina", lugar: 1 }],
    barrios: codigos.map((codigo, i) => ({
      codigo, nombre: [...codigoDe].find(([, k]) => k === codigo)[0], responsable_id: (i % 4) + 1, responsable_nombre: ["Diego Andino", "Luis Herrera", "Melisa Maradiaga", "Carlos Rivera"][i % 4],
      claves: 300, estado: calma || i < 55 ? "entregado" : i < 58 ? "en_curso" : "pendiente", parcial: !calma && i === 9 ? { facturas: 120, esperadas: 400 } : null,
      entregadas: calma || i < 55 ? 380 : 0, lotes_abiertos: i >= 55 && i < 58 ? [i] : [], lotes_cerrados: i < 55 ? [100 + i] : []
    }))
  })
};

// ?marco: el tablero dentro del mismo marco que App.jsx (page-shell con
// dashboard-refactor-mode y la barra superior), para revisar la barra sin sesión.
// Etiqueta del banco: estas cifras no son reales (PRODUCT.md, Evidence on Hand).
const estiloEtiqueta = document.createElement("style");
estiloEtiqueta.textContent = ".qa-datos-prueba{display:inline-block;margin:4px 0 24px;padding:4px 8px;border:1px dashed #5f6a75;border-radius:4px;background:#f6f7f8;color:#47525e;font:600 12px system-ui,sans-serif}";
document.head.append(estiloEtiqueta);

if (opciones.get("vista")) localStorage.setItem("aguas.dashboard.ciudad-vista", opciones.get("vista"));
const conMarco = new URLSearchParams(window.location.search).has("marco");
const secciones = buildSidebarSections(
  ["records", "lookup", "map", "mapReports", "padron", "importacion", "entregas", "logs"].map((key) => ({ key, label: { records: "Fichas", lookup: "Buscar clave", map: "Puntos GPS", mapReports: "Reportes", padron: "Padrón", importacion: "Importación", entregas: "Control de entregas", logs: "Bitácora" }[key], icon: "records", helper: "Datos de prueba" })),
  { key: "dashboard", label: "Tablero", helper: "Control", icon: "dashboard" }
);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {conMarco ? (
      <div className="page-shell dashboard-refactor-mode">
        <AppSidebar sections={secciones} activeKey="dashboard" collapsed={false} mobileOpen={false} userName="Ana Díaz" userRole="Administradora" onToggleCollapsed={() => {}} onNavigate={() => {}} onCloseMobile={() => {}} onLogout={() => {}} />
        <header className="hero app-chrome no-print hero-admin">
          <div className="app-topbar">
            <button type="button" className="app-menu-button" aria-label="Abrir menú">
              <Icon name="menu" />
            </button>
            <BuscadorGlobal model={{ apiFetch }} />
            <div className="app-topbar-kpis" hidden />
            <div className="app-topbar-session">
              <div className="notification-center-container">
                <button type="button" className="notification-bell" aria-label="Abrir notificaciones"><Bell size={20} /></button>
              </div>
              <button type="button" className="app-user-chip is-avatar" aria-label="Tu cuenta: Ana Díaz, Administradora"><span className="app-avatar" aria-hidden="true">AD</span></button>
            </div>
          </div>
        </header>
        <TableroCiudad model={model} />
        <p className="qa-datos-prueba" role="note">Datos de prueba: cifras inventadas con la forma real del padrón.</p>
      </div>
    ) : (
      <TableroCiudad model={model} />
    )}
  </React.StrictMode>
);
