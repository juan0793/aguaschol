// Consumo de la aplicación: qué personas, departamentos y pantallas le piden más al servidor.
// Aquí solo hay reglas y el contador en memoria; guardar y leer está en consumoService.js.

// La app manda en X-Vista la pantalla abierta. La lista es cerrada: un valor inventado no
// puede crear filas nuevas en la tabla.
const PANTALLAS = new Set(["midia", "dashboard", "notes", "records", "inspecciones", "entregas", "reclamos", "servicios", "lookup", "constancias",
  "cobranza", "requests", "padron", "importacion", "barrioCodes", "barriosSinAguas", "sigTerritorial", "map", "fieldValidation", "mapReports", "planos",
  "pozos", "executiveReport", "users", "teamActivity", "logs", "fallas", "estilosImpresion", "profile", "transport"]);

// Sin X-Vista (imágenes, cuadros del mapa, una versión anterior de la app) se reconoce por la dirección.
const POR_RUTA = [
  [/^\/api\/map-tiles\//, "mapas"], [/^\/(api\/)?(uploads|planos-pdf)\//, "fotos"], [/^\/api\/auth\b/, "acceso"],
  [/^\/api\/(integracion|claves\/(padron|sync|upload|reprocess|tercera-edad))\b/, "padron"], [/^\/api\/claves\/(consulta|buscador|search|sugerencias|alcaldia\/search)\b/, "lookup"],
  [/^\/api\/claves\/cobranza\b/, "cobranza"], [/^\/api\/claves\b/, "requests"], [/^\/api\/entregas\/reclamos\b/, "reclamos"], [/^\/api\/entregas\b/, "entregas"],
  [/^\/api\/reclamos-servicio\b/, "servicios"], [/^\/api\/reclamos-comercial\b/, "reclamos"], [/^\/api\/mi-dia\b/, "midia"], [/^\/api\/constancias\b/, "constancias"], [/^\/api\/(clandestinos|inmuebles)\b/, "records"],
  [/^\/api\/inspecciones\b/, "inspecciones"], [/^\/api\/map-points\b/, "map"], [/^\/api\/field-validation\b/, "fieldValidation"], [/^\/api\/gis\b/, "sigTerritorial"],
  [/^\/api\/planos\b/, "planos"], [/^\/api\/pozos\b/, "pozos"], [/^\/api\/barrios\b/, "barrioCodes"], [/^\/api\/admin\/notes\b/, "notes"],
  [/^\/api\/admin\/team-activity\b/, "teamActivity"], [/^\/api\/users\b/, "users"], [/^\/api\/profile\b/, "profile"], [/^\/api\/transport\b/, "transport"]
];
export const pantallaDe = (vista, ruta) => (PANTALLAS.has(vista) ? vista : POR_RUTA.find(([patron]) => patron.test(ruta))?.[1] || "otra");

// Nombre de la consulta sin claves, números ni nombres: "GET /clandestinos/fichas/:id".
// `ruta` es el patrón que declara Express; lo que va antes sale de la dirección.
const segmentos = (texto) => String(texto || "").split("?")[0].split("/").filter(Boolean);
export const consultaDe = ({ metodo, url, ruta }) => {
  const camino = segmentos(url);
  if (typeof ruta !== "string") return camino.includes("planos-pdf") ? `${metodo} /planos-pdf/:archivo` : "";
  const propia = segmentos(ruta);
  const base = camino.slice(0, Math.max(0, camino.length - propia.length)).map((parte) => (/\d/.test(parte) ? ":id" : parte));
  const partes = [...base, ...propia];
  if (partes[0] === "api") partes.shift();
  return `${metodo} /${partes.join("/")}`.slice(0, 90);
};

// Día y hora de Honduras (UTC−6, sin horario de verano).
export const momentoHonduras = (ahora = Date.now()) => {
  const iso = new Date(ahora - 6 * 3_600_000).toISOString();
  return { dia: iso.slice(0, 10), hora: Number(iso.slice(11, 13)) };
};
export const moverDia = (dia, dias) => new Date(Date.parse(`${dia}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

const DIA_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DIAS_GUARDADOS = 90;
// Rango pedido y el anterior del mismo largo, para comparar. Si termina hoy, el anterior se
// corta a la misma hora: comparar un día a medias con uno completo siempre daría "menos".
export const rangoConsumo = ({ desde, hasta } = {}, ahora = Date.now()) => {
  const { dia: hoy, hora } = momentoHonduras(ahora);
  let fin = DIA_RE.test(hasta || "") ? hasta : hoy;
  if (fin > hoy) fin = hoy;
  let inicio = DIA_RE.test(desde || "") ? desde : moverDia(fin, -6);
  if (inicio > fin) inicio = fin;
  if (inicio < moverDia(hoy, -DIAS_GUARDADOS)) inicio = moverDia(hoy, -DIAS_GUARDADOS);
  if (inicio > fin) fin = inicio;
  const largo = Math.round((Date.parse(fin) - Date.parse(inicio)) / 86_400_000) + 1;
  return { desde: inicio, hasta: fin, por: inicio === fin ? "hora" : "dia", previo: { desde: moverDia(inicio, -largo), hasta: moverDia(fin, -largo), hasta_hora: fin === hoy ? hora : 23 } };
};

// Suma en memoria lo que pasó desde el último guardado. Con la base caída deja de crear
// filas al llegar al máximo, para que la medición nunca sea la que llene la memoria.
export const crearContador = (maximo = 4000) => {
  let uso = new Map();
  let consultas = new Map();
  const sumar = (mapa, llave, fila) => {
    const actual = mapa.get(llave);
    if (actual) {
      actual.peticiones += fila.peticiones;
      actual.ms += fila.ms;
      actual.bytes += fila.bytes;
      if ("max_ms" in fila) actual.max_ms = Math.max(actual.max_ms, fila.max_ms);
      if (fila.rol) actual.rol = fila.rol;
    } else if (mapa.size < maximo) mapa.set(llave, { ...fila });
  };
  const sumarUso = (fila) => sumar(uso, `${fila.dia}|${fila.hora}|${fila.usuario}|${fila.pantalla}`, fila);
  const sumarConsulta = (fila) => sumar(consultas, `${fila.dia}|${fila.consulta}`, fila);
  return {
    anotar({ dia, hora, usuario = 0, rol = "", pantalla, consulta, ms = 0, bytes = 0 }) {
      sumarUso({ dia, hora, usuario, rol, pantalla, peticiones: 1, ms, bytes });
      if (consulta) sumarConsulta({ dia, consulta, peticiones: 1, ms, bytes, max_ms: ms });
    },
    vaciar() {
      const lote = { uso: [...uso.values()], consultas: [...consultas.values()] };
      uso = new Map();
      consultas = new Map();
      return lote;
    },
    // Si no se pudo guardar, vuelve a la cuenta y se intenta en el siguiente turno.
    devolver(lote) {
      lote.uso.forEach(sumarUso);
      lote.consultas.forEach(sumarConsulta);
    },
    pendientes: () => uso.size + consultas.size
  };
};
