import React from 'react';
import {createRoot} from 'react-dom/client';
import '../src/styles.css';
import TeamActivityWorkspace from '../src/modules/actividad/TeamActivityWorkspace.jsx';
import {getSharedProfileWebSocketManager} from '../src/utils/profileWebSocket.js';
// Datos simulados solo para QA local (forma real, nombres inventados); no se escriben en el servidor.
// ?empty sin actividad · ?pocos como un equipo pequeño · ?rol=gerente · ?nuevo medición recién empezada
// ?falla el consumo no carga la primera vez · window.__pedidos anota cada consulta
// ?vivo y window.__vivo() simulan una acción que llega por el socket
const params = new URLSearchParams(location.search);
window.__pedidos = [];
const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
const ev = (id, actor_id, actor_name, action, categoria, summary, min, final = false, enlace = null, entity_type = '', entity_id = '') => ({id, actor_id, actor_name, action, categoria, summary, created_at: hace(min), final, enlace, entity_type, entity_id});
const ficha = (id) => ({view: 'records', fichaId: id});
const ITEMS = params.has('empty') ? [] : [
  ev(52, 9, 'diego', 'banco_clandestinos.sent_to_ficha', 'fichas', 'Banco → ficha 14-04-08-41 (clandestino)', 2, true, ficha(1830), 'inmueble', '1830'),
  ev(51, 9, 'diego', 'inmueble.created', 'fichas', 'Ficha 14-04-08-41 creada', 2, false, ficha(1830), 'inmueble', '1830'),
  ev(50, 12, 'elmer', 'inmueble.internal_notes_updated', 'fichas', 'Observaciones internas actualizadas en 42-46-02', 11, false, ficha(1829), 'inmueble', '1829'),
  ev(49, 12, 'elmer', 'inmueble.updated', 'fichas', 'Ficha 42-46-02 actualizada', 11, false, ficha(1829), 'inmueble', '1829'),
  ev(48, 12, 'elmer', 'banco_clandestinos.sent_to_ficha', 'fichas', 'Banco → ficha 42-46-02 (clandestino)', 12, true, ficha(1829), 'inmueble', '1829'),
  ev(47, 12, 'elmer', 'inmueble.created', 'fichas', 'Ficha 42-46-02 creada', 12, false, ficha(1829), 'inmueble', '1829'),
  ev(46, 12, 'elmer', 'banco_clandestinos.verified', 'fichas', 'Banco verificado contra padrones: 372 candidatos, 0 cambiaron, 0 descartados por aparecer en Aguas', 14, false, {view: 'banco'}, 'banco_clandestinos', '0'),
  ev(45, 11, 'oscar ivan alvarez', 'inmueble.internal_notes_updated', 'fichas', 'Observaciones internas actualizadas en 42-60-03', 17, false, ficha(1828), 'inmueble', '1828'),
  ev(44, 11, 'oscar ivan alvarez', 'inmueble.updated', 'fichas', 'Ficha 42-60-03 actualizada', 17, false, ficha(1828), 'inmueble', '1828'),
  ev(43, 11, 'oscar ivan alvarez', 'banco_clandestinos.sent_to_ficha', 'fichas', 'Banco → ficha 42-60-03 (clandestino)', 18, true, ficha(1828), 'inmueble', '1828'),
  ev(42, 11, 'oscar ivan alvarez', 'inmueble.created', 'fichas', 'Ficha 42-60-03 creada', 18, false, ficha(1828), 'inmueble', '1828'),
  ev(41, 9, 'diego', 'inspeccion.gps_registered', 'inspecciones', 'GPS registrado en la inspección INS-0142', 40, false, {view: 'inspecciones'}, 'inspeccion', '142'),
  ev(40, 7, 'Melisa maradiaga', 'DOCUMENTO_REENTREGADO', 'entregas', 'Aviso de cobro entregado en Barrio El Centro', 48, true, {view: 'entregas', loteId: 12}, 'entrega', '311'),
  ev(34, 9, 'diego', 'inspeccion.finalized', 'inspecciones', 'Inspección INS-0139 finalizada', 60 * 20, true, {view: 'inspecciones'}, 'inspeccion', '139'),
  ev(33, 7, 'Melisa maradiaga', 'LOTE_CERRADO', 'entregas', 'Lote #11 cerrado', 60 * 22, true, {view: 'entregas', loteId: 11}, 'entrega', '11'),
  ev(32, 11, 'oscar ivan alvarez', 'report.generated', 'otros', 'Reporte de mora generado', 60 * 50),
  ...Array.from({length: 26}, (_, n) => { const [area, accion, texto, final] = [['campo', 'map_point.created', 'Punto GPS marcado en Col. Ficticia', false], ['inspecciones', 'inspeccion.finalized', `Inspección INS-01${10 + n} finalizada`, true], ['entregas', 'INTENTO_REGISTRADO', 'Intento de entrega registrado', false], ['padron', 'barrio.updated', 'Barrio 113 actualizado', false]][n % 4]; const [a, b] = [[5, 'Sindy'], [7, 'Melisa maradiaga'], [9, 'diego'], [14, 'karen']][(n * 3) % 4]; return ev(900 + n, a, b, accion, area, texto, 1440 * (1 + (n % 5)) + n * 37, final, null, area, String(n)); })
];
// Varios días de descartes del banco, para probar la paginación y el índice por día.
if (!params.has('empty')) {
  const personas = [[12, 'elmer'], [5, 'Sindy'], [9, 'diego']];
  let id = 31;
  for (let dia = 1; dia <= (params.has('pocos') ? 1 : 12); dia += 1) {
    if (new Date(Date.now() - dia * 86400000).getDay() === 0) continue;
    const cuantas = 6 + ((dia * 7) % 23);
    for (let n = 0; n < cuantas; n += 1) {
      const [actorId, nombre] = personas[(dia + n) % personas.length];
      const clave = `${40 + dia}-0${(n % 9) + 1}-${String(10 + n).padStart(2, '0')}`;
      ITEMS.push(ev(id, actorId, nombre, 'banco_clandestinos.discarded', 'fichas', `Candidato ${clave} descartado`, dia * 1440 - 60 + n * 9, true, {view: 'banco'}, 'banco_clandestinos', String(5000 + id)));
      id -= 1;
    }
  }
}
const isoLocal = (value) => { const d = new Date(value); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const areaDe = (i) => i.categoria;
const horaLocal = (value) => String(new Date(value).getHours());
// Consumo simulado: diez personas de cinco departamentos, con su pantalla de costumbre.
const GENTE = [[1, 'admin', 'juan', 1], [9, 'operator', 'diego', 0.7], [12, 'operator', 'elmer', 0.45], [5, 'validadora_campo', 'Sindy', 1.6], [11, 'validadora_campo', 'oscar ivan alvarez', 0.8], [7, 'reclamos', 'Melisa maradiaga', 0.9], [20, 'comercializacion', 'Ana Ficticia Comercial', 1.1], [21, 'comercializacion', 'Luis Prueba', 0.3], [30, 'gerente', 'Gerencia QA', 0.2], [0, '', '', 0.6]];
const PANTALLAS = {admin: ['dashboard', 'entregas', 'cobranza', 'teamActivity'], operator: ['records', 'inspecciones', 'map', 'midia'], validadora_campo: ['map', 'midia', 'entregas'], reclamos: ['reclamos', 'servicios', 'entregas'], comercializacion: ['lookup', 'constancias'], gerente: ['dashboard', 'requests'], '': ['mapas', 'acceso']};
const azar = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
const medir = (n, peso) => { const peticiones = Math.round((20 + azar(n) * 160) * peso); return {peticiones, ms: Math.round(peticiones * (12 + azar(n + 7) * 70)), bytes: Math.round(peticiones * (3000 + azar(n + 3) * 45000))}; };
const consumo = (desde, hasta) => {
  const hoy = isoLocal(Date.now());
  const inicio = params.has('nuevo') ? hoy : isoLocal(Date.now() - 40 * 86400000);
  const base = {desde, hasta, por: desde === hasta ? 'hora' : 'dia', inicio, dias_guardados: 90, personas: GENTE.filter(([id]) => id).map(([id, , nombre]) => ({id, nombre})), celdas: [], pantallas: [], consultas: [], previo: null};
  if (params.has('empty')) return {...base, inicio: null};
  const ts = [];
  if (desde === hasta) { if (desde >= inicio) for (let h = 7; h <= 17; h += 1) ts.push([String(h), 0.12, h]); }
  else for (let d = new Date(`${desde}T12:00:00`); isoLocal(d) <= hasta; d.setDate(d.getDate() + 1)) if (isoLocal(d) >= inicio && d.getDay()) ts.push([isoLocal(d), 1, d.getDate() + 40]);
  for (const [id, rol, , peso] of GENTE) for (const [t, escala, n] of ts) { const m = medir(id * 31 + n, peso * escala); if (azar(id + n * 3) > 0.12 && m.peticiones) base.celdas.push({id, rol, t, ...m}); }
  const sumar = (filas) => filas.reduce((s, f) => ({peticiones: s.peticiones + f.peticiones, ms: s.ms + f.ms, bytes: s.bytes + f.bytes}), {peticiones: 0, ms: 0, bytes: 0});
  for (const [id, rol] of GENTE) { const s = sumar(base.celdas.filter((c) => c.id === id)); PANTALLAS[rol].forEach((pantalla, i, todas) => { const k = (todas.length - i) / ((todas.length * (todas.length + 1)) / 2); if (s.peticiones) base.pantallas.push({id, rol, pantalla, peticiones: Math.round(s.peticiones * k), ms: Math.round(s.ms * k), bytes: Math.round(s.bytes * k)}); }); }
  const t = sumar(base.celdas);
  base.consultas = [['GET /claves/cobranza', 'cobranza', 0.004, 0.02, 0.24], ['GET /map-tiles/:z/:x/:y.png', 'mapas', 0.22, 0.06, 0.18], ['GET /entregas/avance-mes', 'entregas', 0.09, 0.2, 0.12], ['GET /map-points', 'map', 0.05, 0.1, 0.1], ['GET /mi-dia', 'midia', 0.06, 0.12, 0.05], ['GET /claves/consulta', 'lookup', 0.12, 0.05, 0.05], ['GET /profile/messages', 'profile', 0.2, 0.09, 0.03], ['POST /clandestinos/banco/verificar', 'records', 0.0004, 0.08, 0.001], ['GET /clandestinos/fichas/:id', 'records', 0.03, 0.03, 0.03], ['GET /entregas/reclamos', 'reclamos', 0.04, 0.05, 0.04], ['GET /reclamos-servicio/version', 'servicios', 0.1, 0.01, 0.002]]
    .map(([consulta, pantalla, a, b, c]) => ({consulta, pantalla, peticiones: Math.max(1, Math.round(t.peticiones * a)), ms: Math.round(t.ms * b), bytes: Math.round(t.bytes * c), max_ms: 900}));
  if (!params.has('nuevo')) base.previo = {peticiones: Math.round(t.peticiones * 0.9), ms: Math.round(t.ms * 1.2), bytes: Math.round(t.bytes * 0.88)};
  return base;
};
const responder = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
const apiFetch = async (path, options = {}) => {
  window.__pedidos.push(`${options.method || 'GET'} ${path}`);
  const url = new URL(path, location.origin);
  if (url.pathname.endsWith('/seen')) return new Response('{}', {status: 200});
  const desde = url.searchParams.get('desde'), hasta = url.searchParams.get('hasta');
  await new Promise((r) => setTimeout(r, Number(params.get('demora')) || 150));
  if (url.pathname.endsWith('/consumo')) return params.has('falla') && window.__pedidos.length < 5 ? responder({message: 'No se pudo consultar la base de datos.'}, 500) : responder(consumo(desde, hasta));
  const actor = url.searchParams.get('actor'), categoria = url.searchParams.get('categoria');
  const limit = Number(url.searchParams.get('limit')) || 50, pagina = Number(url.searchParams.get('pagina')) || 1;
  const enRango = ITEMS.filter((i) => isoLocal(i.created_at) >= desde && isoLocal(i.created_at) <= hasta).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const todos = enRango.filter((i) => (!actor || String(i.actor_id) === actor) && (!categoria || i.categoria === categoria));
  const items = todos.slice((pagina - 1) * limit, pagina * limit);
  const porDia = new Map();
  for (const i of todos) porDia.set(isoLocal(i.created_at), (porDia.get(isoLocal(i.created_at)) || 0) + 1);
  const dias = [...porDia].map(([dia, acciones]) => ({dia, acciones}));
  const por = desde === hasta ? 'hora' : 'dia', celdas = new Map(), tecnicos = new Map();
  for (const i of enRango) {
    const t = por === 'hora' ? horaLocal(i.created_at) : isoLocal(i.created_at), llave = `${i.actor_id}|${t}|${areaDe(i)}`;
    const celda = celdas.get(llave) || {id: i.actor_id, t, area: areaDe(i), n: 0, cerrados: 0};
    celda.n += 1; if (i.final) celda.cerrados += 1; celdas.set(llave, celda);
    if (!tecnicos.has(i.actor_id)) tecnicos.set(i.actor_id, {id: i.actor_id, nombre: i.actor_name, total: 0, hoy: 0, finalizados: 0, ultima: i.created_at});
  }
  return responder({items, tecnicos: [...tecnicos.values()], tablero: {por, celdas: [...celdas.values()]}, total: todos.length, dias, pagina, por_pagina: limit, has_more: pagina * limit < todos.length, unread: 3, categorias: {fichas: 'Fichas y banco', inspecciones: 'Inspecciones', entregas: 'Entregas', campo: 'GPS y planos', padron: 'Padrón y barrios'}});
};
createRoot(document.getElementById('root')).render(<TeamActivityWorkspace apiFetch={apiFetch} session={{token: params.has('vivo') ? 'qa' : '', user: {id: 1, role: params.get('rol') || 'admin'}}} onOpen={(item) => { document.title = `abrir ${JSON.stringify(item.enlace)}`; }} />);
let nuevo = 5000;
window.__vivo = (cambios = {}) => { nuevo += 1; getSharedProfileWebSocketManager('qa').emit('team_activity', {...ev(nuevo, 14, 'karen', 'inspeccion.finalized', 'inspecciones', `Inspección INS-0${nuevo} finalizada`, 0, true, {view: 'inspecciones'}, 'inspeccion', String(nuevo)), ...cambios}); };
