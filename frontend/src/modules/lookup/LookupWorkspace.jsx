// Buscar clave de administración, técnicos y Gerencia. La clave es una dirección (barrio, manzana,
// lote, cuenta): lo que se escribe mueve la ciudad y abre la cuenta con Aguas y Alcaldía lado a lado.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { BUSQUEDA_EVENTO, tomarBusquedaPendiente } from "../../utils/busquedaGlobal";
import { useSalida } from "../impresion/useSalida";
import CuentaBuscador from "./buscador/CuentaBuscador";
import { ListaBarrio, ListaCoincidencias, ListaLote, ListaManzana } from "./buscador/ListasBuscador";
import { guardado, pedir, pedirPlano, preparar, sesion, usarMemoriaDe } from "./buscador/buscadorApi";
import { cuantos, cuentaDelPadron, datoLote, fechasTexto, fichaSinCuenta, idDe, leerBusqueda, leerEscrito, llaveDe, lotesDe, nombreDe, resolver } from "./buscador/buscadorDatos";
import { crearCiudad } from "./buscador/ciudadClaves";
import "@fontsource-variable/figtree";
import "./buscador/buscador.css";

const manzanaDe = (fila) => fila.base.split("-").slice(0, 2).join("-");
const conMouse = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

// Lo escrito, en tramos: 99 · - · 01 · - · 02.
const tramosDe = (q) => (/^\s*\d{1,3}(?:[ .-]\d{0,3}){0,3}$/.test(q) ? q.trimStart().split(/([ .-])/) : null);

export default function LookupWorkspace({ model }) {
  const { apiFetch, usuarioId, readOnly, showAlert, barrios, startNewRecordFromLookup, buildRecordPatchFromAguasMatch, openLookupMatchInRecord, abrirFicha } = model;
  usarMemoriaDe(usuarioId);
  const api = useRef(apiFetch);
  api.current = apiFetch;

  const [q, setQ] = useState(sesion.q);
  const [terminado, setTerminado] = useState(false);
  const [elegida, setElegida] = useState(sesion.elegida);
  const [marca, setMarca] = useState("");
  const [recibido, setRecibido] = useState({ llave: "", datos: null });
  const [fallo, setFallo] = useState({ llave: "", texto: "" });
  const [intento, setIntento] = useState(0);
  const [lento, setLento] = useState(false);
  const [hoja, setHoja] = useState(sesion.hoja);
  const [vecinas, setVecinas] = useState(null);
  const { salir, ocupado } = useSalida(showAlert);
  useEffect(() => { Object.assign(sesion, { q, elegida, hoja }); }, [q, elegida, hoja]);

  const que = useMemo(() => leerEscrito(q, { terminado }), [q, terminado]);
  const llave = llaveDe(que);
  const datos = !llave ? null : recibido.llave === llave ? recibido.datos : guardado(llave);
  const error = fallo.llave === llave && !datos ? fallo.texto : "";

  // La consulta: lo ya visto sale al instante; lo demás espera apenas a que se termine de teclear.
  useEffect(() => {
    if (!llave) return undefined;
    let vigente = true;
    const recibir = (nuevos) => { if (vigente) setRecibido({ llave, datos: nuevos }); };
    const previo = guardado(llave);
    if (previo) { recibir(previo); return () => { vigente = false; }; }
    const reloj = setTimeout(() => pedir(api.current, llave).then(recibir, (e) => {
      if (vigente) setFallo({ llave, texto: navigator.onLine === false ? "Sin conexión. Se busca al volver la señal." : e.message || "No se pudo consultar." });
    }), ["nombre", "identidad"].includes(que.tipo) ? 160 : 50);
    return () => { vigente = false; clearTimeout(reloj); };
  }, [llave, intento]); // eslint-disable-line react-hooks/exhaustive-deps -- la llave ya resume la búsqueda
  useEffect(() => {
    if (!llave || datos || error) { setLento(false); return undefined; }
    const reloj = setTimeout(() => setLento(true), 220);
    return () => clearTimeout(reloj);
  }, [llave, datos, error]);
  useEffect(() => {
    const listo = () => { if (!document.hidden) preparar(api.current); };
    const volvio = () => setIntento((n) => n + 1);
    listo();
    window.addEventListener("focus", listo);
    window.addEventListener("online", volvio);
    return () => { window.removeEventListener("focus", listo); window.removeEventListener("online", volvio); };
  }, []);

  const r = useMemo(() => resolver({ que, datos, elegida }), [que, datos, elegida]);
  const fila = r.vista === "cuenta" ? r.fila : null;
  // Una cuenta hallada por nombre pide su manzana para dibujarla.
  const llaveFila = fila?.base ? manzanaDe(fila) : "";
  const manzana = que.mz ? datos?.manzana || null
    : !llaveFila ? null
      : datos?.manzana && `${datos.manzana.barrio}-${datos.manzana.mz}` === llaveFila ? datos.manzana
        : vecinas?.llave === llaveFila ? vecinas.manzana : guardado(llaveFila)?.manzana || null;
  useEffect(() => {
    if (!llaveFila || manzana) return undefined;
    let vigente = true;
    pedir(api.current, llaveFila).then((d) => { if (vigente) setVecinas({ llave: llaveFila, manzana: d.manzana }); }, () => {});
    return () => { vigente = false; };
  }, [llaveFila, manzana]);
  const lotes = useMemo(() => (manzana ? lotesDe(manzana.filas).map((l) => ({
    ...l, nombre: l.filas.length > 1 ? `${nombreDe(l.filas[0])} y ${l.filas.length - 1} más` : nombreDe(l.filas[0]), dato: l.saldo > 0 ? `Debe ${datoLote(l).texto}` : l.sin ? "Sin cuenta en Aguas" : "Al día"
  })) : []), [manzana]);

  /* La ciudad */
  const lienzo = useRef(null), marco = useRef(null), ciudad = useRef(null), panel = useRef(null), campo = useRef(null), espejo = useRef(null);
  const [plano, setPlano] = useState(null);
  const [sinPlano, setSinPlano] = useState(false);
  const nombres = useRef(new Map());
  nombres.current = useMemo(() => new Map((barrios || []).map((b) => [String(b.codigo), b.barrio])), [barrios]);
  const traerPlano = useCallback(() => { setSinPlano(false); pedirPlano(api.current).then(setPlano, () => setSinPlano(true)); }, []);
  useEffect(() => { traerPlano(); }, [traerPlano]);
  useEffect(() => {
    if (!plano || !lienzo.current) return undefined;
    const c = crearCiudad({ canvas: lienzo.current, marco: marco.current, plano, nombre: (codigo) => nombres.current.get(codigo) || "" });
    ciudad.current = c;
    return () => { c.destruir(); ciudad.current = null; };
  }, [plano]);

  const vista = useMemo(() => {
    const conHoja = hoja.length > 0;
    if (manzana && lotes.length && (que.mz || fila)) return { nivel: "manzana", barrio: manzana.barrio, mz: manzana.mz, lotes, sel: fila?.base || que.base || marca, hoja: conHoja };
    if (que.barrio) return { nivel: "barrio", barrio: que.barrio, hoja: conHoja };
    const filas = fila ? [fila] : r.filas || [];
    const marcas = [...new Set(filas.filter((f) => f.base).map(manzanaDe))], suyos = new Set(marcas.map((k) => k.split("-")[0]));
    if (!marcas.length) return { nivel: "ciudad", hoja: conHoja };
    return suyos.size === 1 ? { nivel: "barrio", barrio: [...suyos][0], marcas, hoja: conHoja } : { nivel: "ciudad", marcas, hoja: conHoja };
  }, [manzana, lotes, que, fila, marca, r.filas, hoja.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps -- solo importa si hay hoja o no
  // Sin animar la primera vez que hay plano; mientras llega una respuesta la ciudad espera donde está.
  useEffect(() => {
    if (!ciudad.current || (r.vista === "espera" && !que.barrio)) return;
    ciudad.current.ir(vista);
    ciudad.current.medir();
  }, [vista, plano, r.vista, que.barrio]);

  /* Escribir, elegir y recorrer */
  const escribir = useCallback((texto) => { setQ(texto); setTerminado(false); setElegida(""); setMarca(""); }, []);
  const ir = useCallback((texto) => { escribir(texto); if (conMouse()) campo.current?.focus({ preventScroll: true }); }, [escribir]);
  const elegir = useCallback((f) => { setElegida(idDe(f)); if (conMouse()) campo.current?.focus({ preventScroll: true }); }, []);
  const precargar = useCallback((k) => { if (!guardado(k)) pedir(api.current, k).catch(() => {}); }, []);
  useEffect(() => {
    const tomar = () => { const texto = tomarBusquedaPendiente(); if (texto) { escribir(texto); setTerminado(true); } };
    tomar();
    window.addEventListener(BUSQUEDA_EVENTO, tomar);
    // La búsqueda anterior dejaba nombres y claves guardados en el navegador.
    try { window.localStorage.removeItem("aguaschol-lookup-history"); } catch { /* sin almacenamiento */ }
    if (conMouse()) campo.current?.focus({ preventScroll: true });
    return () => window.removeEventListener(BUSQUEDA_EVENTO, tomar);
  }, [escribir]);
  // Las últimas cuentas abiertas, en la memoria de la pestaña.
  const idFila = fila ? idDe(fila) : "";
  useEffect(() => {
    if (!fila) return undefined;
    const reloj = setTimeout(() => {
      const texto = fila.clave || `abonado ${fila.aguas?.abonado}`;
      sesion.ultimas = [{ texto, nombre: nombreDe(fila) }, ...sesion.ultimas.filter((u) => u.texto !== texto)].slice(0, 4);
    }, 900);
    return () => clearTimeout(reloj);
  }, [idFila]); // eslint-disable-line react-hooks/exhaustive-deps

  /* La hoja */
  const ids = useMemo(() => new Set(hoja.map((h) => idDe(h.fila))), [hoja]);
  const enHoja = useMemo(() => {
    const poner = (filas) => setHoja((actual) => { const ya = new Set(actual.map((h) => idDe(h.fila))); return [...actual, ...filas.filter((f) => !ya.has(idDe(f))).map((f) => ({ fila: f, fechas: sesion.fechas }))]; });
    const quitar = (filas) => { const fuera = new Set(filas.map(idDe)); setHoja((actual) => actual.filter((h) => !fuera.has(idDe(h.fila)))); };
    return { tiene: (f) => ids.has(idDe(f)), sumar: poner, quitar, alternar: (f) => (ids.has(idDe(f)) ? quitar([f]) : poner([f])) };
  }, [ids]);
  const subir = (i) => setHoja((actual) => { const h = [...actual]; [h[i - 1], h[i]] = [h[i], h[i - 1]]; return h; });
  // Si entró otro padrón desde que se eligieron, la hoja sale con los saldos nuevos.
  const alDia = async (elegidas) => {
    let fechas = sesion.fechas, filas = elegidas.map((h) => h.fila);
    const primera = filas.find((f) => f.base);
    try {
      if (primera) fechas = (await pedir(api.current, manzanaDe(primera))).fechas;
      const vieja = (h) => h.fila.base && (h.fechas?.aguas !== fechas?.aguas || h.fechas?.alcaldia !== fechas?.alcaldia);
      const llaves = [...new Set(elegidas.filter(vieja).map((h) => manzanaDe(h.fila)))];
      if (llaves.length) {
        const nuevas = new Map((await Promise.all(llaves.map((k) => pedir(api.current, k)))).flatMap((d) => d.manzana?.filas || []).map((f) => [idDe(f), f]));
        filas = filas.map((f) => nuevas.get(idDe(f)) || f);
      }
    } catch { fechas = elegidas[0]?.fechas || fechas; }
    return { filas, fechas };
  };
  const sacar = (modo, elegidas, clave = modo) => salir(modo, async () => {
    const [{ hojaConsultas }, { filas, fechas }] = await Promise.all([import("./buscador/consultasHoja"), alDia(elegidas)]);
    return hojaConsultas(filas, fechas);
  }, clave);

  const ficha = readOnly ? null : {
    abrir: (id, f) => abrirFicha(id, f.clave),
    actualizar: (f) => openLookupMatchInRecord(cuentaDelPadron(f)),
    crear: (f) => (f.aguas
      ? startNewRecordFromLookup({ ...buildRecordPatchFromAguasMatch(cuentaDelPadron(f)), comentarios: "Datos copiados desde el padrón de Aguas" }, `Ficha nueva preparada para la clave ${f.clave}.`)
      : startNewRecordFromLookup(fichaSinCuenta(f), `Ficha nueva preparada para la clave ${f.clave}.`))
  };
  const fichaVacia = !readOnly && r.vista === "vacia" && que.tipo === "clave" ? () => startNewRecordFromLookup({ clave_catastral: que.clave, estado_padron: "clandestino", comentarios: "Clandestino" }, `Ficha nueva preparada para la clave ${que.clave}.`) : null;

  // Con ↑ ↓ se recorren los lotes de la manzana o los renglones de la lista.
  const recorrido = que.mz && lotes.length ? lotes.map((l) => l.base)
    : r.vista === "barrio" ? [...r.filas.map(idDe), ...(datos.resumen?.manzanas || []).map(([mz]) => `${que.barrio}-${mz}`)]
      : r.vista === "lista" ? [...(datos.barrios || []).map((b) => b.codigo), ...r.filas.map(idDe)] : [];
  const abrirMarca = () => {
    const f = r.filas?.find((x) => idDe(x) === marca);
    if (f) elegir(f); else escribir(marca);
  };
  const tecla = (e) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && recorrido.length) {
      e.preventDefault();
      const i = recorrido.indexOf(que.base || marca), paso = e.key === "ArrowDown" ? 1 : -1;
      const siguiente = recorrido[Math.max(0, Math.min(recorrido.length - 1, i < 0 ? 0 : i + paso))];
      if (que.base) escribir(siguiente); else setMarca(siguiente);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (fila) { if (!enHoja.tiene(fila)) enHoja.sumar([fila]); } else if (marca && recorrido.includes(marca)) abrirMarca();
      else if (/^\d$/.test(q.trim())) ir(`abonado ${q.trim()}`); else setTerminado(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (r.volver) setElegida(""); else escribir("");
    }
  };
  useEffect(() => { panel.current?.querySelector("[data-marca]")?.scrollIntoView({ block: "nearest" }); }, [marca]);
  useEffect(() => { panel.current?.scrollTo?.({ top: 0 }); }, [llave, idFila]);
  const tocar = (e) => {
    const zona = ciudad.current?.en(e);
    if (zona?.base) escribir(zona.base); else if (zona?.barrio) escribir(zona.mz && (que.barrio === zona.barrio || vista.marcas) ? `${zona.barrio}-${zona.mz}` : zona.barrio);
  };

  /* Los tramos de la clave, cada uno con lo que es debajo */
  const tramos = tramosDe(q);
  const [anchos, setAnchos] = useState([]);
  const medirTramos = useCallback(() => {
    const nuevos = [...(espejo.current?.querySelectorAll("span") || [])].map((n) => n.offsetWidth);
    setAnchos((antes) => (antes.join() === nuevos.join() ? antes : nuevos));
  }, []);
  useLayoutEffect(medirTramos, [q, medirTramos]);
  useEffect(() => {
    window.addEventListener("resize", medirTramos);
    document.fonts?.ready.then(medirTramos);
    return () => window.removeEventListener("resize", medirTramos);
  }, [medirTramos]);
  const ruta = useMemo(() => {
    if (!tramos || !que.barrio) return [];
    const p = tramos.filter((_, i) => i % 2 === 0), delLote = lotes.find((l) => l.base === que.base);
    const falta = (completo) => (completo ? (datos ? "No existe" : "…") : "¿Cuál?");
    return [
      { nivel: "Barrio", valor: nombres.current.get(que.barrio) || datos?.resumen?.nombre || manzana?.nombre || `Código ${que.barrio}`, ir: que.barrio },
      p.length > 1 && { nivel: "Manzana", valor: lotes.length ? cuantos(lotes.length, "lote", "lotes") : falta(que.mz), ir: que.mz && `${que.barrio}-${que.mz}` },
      p.length > 2 && { nivel: "Lote", valor: delLote ? (delLote.sin ? "Sin cuenta" : delLote.filas.length > 1 ? cuantos(delLote.filas.length, "registro", "registros") : "Con cuenta") : falta(que.base), ir: que.base },
      p.length > 3 && { nivel: "Cuenta", valor: fila ? (fila.aguas ? `Abonado ${fila.aguas.abonado}` : "Sin cuenta") : falta(que.clave && que.clave !== que.base), ir: "" }
    ].filter(Boolean);
  }, [tramos?.join(""), que, lotes, datos, manzana, fila]); // eslint-disable-line react-hooks/exhaustive-deps
  const anchoDe = (i) => (i === ruta.length - 1 ? undefined : Math.max(62, (anchos[i * 2] || 0) + (anchos[i * 2 + 1] || 0)));

  /* El panel: mientras llega lo nuevo se queda lo anterior, atenuado */
  const ultimo = useRef(null);
  const volver = r.volver ? { texto: que.tipo === "clave" ? `Los ${r.filas.length} registros del lote` : que.tipo === "barrio" ? "Todo el barrio" : "Todas las coincidencias", ir: () => setElegida("") } : null;
  const comunes = { escribir: ir, elegir, marca, marcar: setMarca, hoja: enHoja };
  const contenido = error ? (
    <div className="bq-cabeza is-lista" role="alert"><h2>No se pudo buscar</h2><p>{error}</p><div className="bq-acciones"><button type="button" className="bq-boton is-borde" onClick={() => { setFallo({ llave: "", texto: "" }); setIntento((n) => n + 1); }}>Reintentar</button></div></div>
  ) : fila ? (
    <CuentaBuscador key={idFila} fila={fila} apiFetch={apiFetch} enHoja={enHoja.tiene(fila)} alternar={() => enHoja.alternar(fila)} imprimirSola={hoja.length ? null : () => sacar("imprimir", [{ fila, fechas: datos.fechas }], "sola")} ocupado={ocupado} ficha={ficha} volver={volver} />
  ) : r.vista === "barrio" ? <ListaBarrio codigo={que.barrio} resumen={datos.resumen} filas={r.filas} ubicado={!plano || ciudad.current?.ubicada(que.barrio)} precargar={precargar} {...comunes} />
    : r.vista === "manzana" ? <ListaManzana manzana={manzana} lotes={lotes} ubicada={!plano || ciudad.current?.ubicada(que.barrio, que.mz)} {...comunes} />
      : r.vista === "lote" ? <ListaLote base={que.base} filas={r.filas} {...comunes} />
        : r.vista === "lista" ? <ListaCoincidencias datos={datos} {...comunes} />
          : r.vista === "vacia" ? (
            <div className="bq-cabeza is-lista">
              <h2>No está en ninguno de los dos padrones</h2>
              <p>{r.lote ? `El lote ${que.base} sí existe, con ${cuantos(r.lote.length, "registro", "registros")}.` : que.tipo === "nombre" ? "Prueba con un solo apellido o con la clave." : que.tipo === "abonado" ? `No hay abonado ${que.numero}.` : que.tipo === "manzana" ? `Ningún lote usa la manzana ${que.mz} del barrio ${que.barrio}.` : que.mz && manzana ? `La manzana ${que.mz} sí existe, con ${cuantos(lotes.length, "lote", "lotes")}.` : "Revisa cómo está escrita."}</p>
              <div className="bq-acciones">
                {r.lote ? <button type="button" className="bq-boton is-borde" onClick={() => ir(que.base)}>Ver el lote</button>
                  : que.mz && manzana ? <button type="button" className="bq-boton is-borde" onClick={() => ir(`${que.barrio}-${que.mz}`)}>Ver la manzana</button>
                    : que.mz ? <button type="button" className="bq-boton is-borde" onClick={() => ir(que.barrio)}>Ver el barrio</button> : null}
                {fichaVacia ? <button type="button" className="bq-boton" onClick={fichaVacia}>Crear ficha con esta clave</button> : null}
              </div>
            </div>
          ) : null;
  const espera = r.vista === "espera" && !error;
  useEffect(() => { if (r.vista === "inicio") ultimo.current = null; else if (!espera) ultimo.current = contenido; });
  const visible = espera ? ultimo.current : contenido;
  const resumen = espera || r.vista === "inicio" ? "" : fila ? `${nombreDe(fila)}, clave ${fila.clave || "sin clave"}` : r.vista === "manzana" ? cuantos(lotes.length, "lote", "lotes") : r.filas?.length ? cuantos(r.filas.length, "coincidencia", "coincidencias") : r.vista === "vacia" ? "No está en ninguno de los dos padrones" : "";
  const fechas = fechasTexto(datos?.fechas || sesion.fechas);
  const largo = tramos ? "" : q.length > 26 ? " is-largo" : q.length > 13 ? " is-medio" : "";

  return (
    <main className={`bq${hoja.length ? " con-hoja" : ""}${visible || (espera && lento) ? " con-panel" : ""}`}>
      <header className="bq-busca">
        <h1>Buscar clave</h1>
        <div className={`bq-campo${largo}`}>
          {tramos ? <div className="bq-espejo" ref={espejo} aria-hidden="true">{tramos.map((t, i) => <span key={i} className={i % 2 ? "is-guion" : undefined}>{t}</span>)}</div> : null}
          <input ref={campo} type="text" className={tramos ? "is-clave" : undefined} aria-label="Clave, abonado, nombre o identidad" placeholder="Clave o nombre" value={q} onChange={(e) => escribir(e.target.value)} onKeyDown={tecla} maxLength={100} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck="false" enterKeyHint="search" />
          {q ? <button type="button" className="bq-borrar" aria-label="Borrar la búsqueda" onClick={() => ir("")}><X aria-hidden="true" /></button> : null}
        </div>
        {ruta.length ? (
          <div className="bq-ruta">
            {ruta.map((p, i) => <button key={p.nivel} type="button" style={{ width: anchoDe(i) }} title={p.valor} disabled={!p.ir} onClick={() => ir(p.ir)}><span>{p.nivel}</span><strong className={/No existe|Sin cuenta/.test(p.valor) ? "is-ocre" : undefined}>{p.valor}</strong></button>)}
          </div>
        ) : !q.trim() ? (
          sesion.ultimas.length ? <div className="bq-ultimas"><span>Últimas:</span>{sesion.ultimas.map((u) => <button key={u.texto} type="button" title={u.nombre} onClick={() => ir(u.texto)}>{u.texto}</button>)}</div>
            : <p className="bq-ayuda">Escribe 99-01-02, un abonado, un nombre o una identidad, o toca un barrio.</p>
        ) : que.tipo === "clave" ? <p className="bq-ayuda">Clave {que.clave}</p>
          : fila?.clave ? <p className="bq-ayuda">Clave {fila.clave}</p>
            : leerBusqueda(q).tipo === "corta" ? <p className="bq-ayuda">{/^\d$/.test(q.trim()) ? `Sigue escribiendo, o presiona Enter para ver el abonado ${q.trim()}.` : "Sigue escribiendo."}</p> : null}
      </header>
      {fechas ? <p className="bq-fechas">{fechas}</p> : null}

      <div className="bq-escena" ref={marco}>
        <canvas ref={lienzo} aria-hidden="true" onClick={tocar} onMouseMove={(e) => ciudad.current?.senalar(ciudad.current.en(e))} onMouseLeave={() => ciudad.current?.senalar(null)} />
        {sinPlano ? <p className="bq-sin-plano">No se pudo cargar el plano; la búsqueda sigue funcionando. <button type="button" className="bq-enlace" onClick={traerPlano}>Reintentar</button></p> : null}
      </div>

      <p className="bq-oculto" role="status">{resumen}</p>
      {visible ? <section ref={panel} className={`bq-panel${espera ? " is-viejo" : ""}`} aria-label="Resultado" aria-busy={espera}>{visible}</section>
        : espera && lento ? <section className="bq-panel"><div className="bq-cabeza is-lista"><p>Buscando…</p></div></section> : null}

      <div className="bq-abajo">
      {vista.nivel === "manzana" && !sinPlano ? <ul className="bq-leyenda"><li><i className="is-debe" />Debe: más alto, más debe</li><li><i className="is-dia" />Al día</li><li><i className="is-sin" />Sin cuenta en Aguas</li></ul> : null}
      {hoja.length ? (
        <section className="bq-hoja" aria-label="Hoja para imprimir">
          <div className="bq-mini" aria-hidden="true"><div className={hoja.length > 4 ? "is-pila" : undefined}>{hoja.slice(0, 4).map((h) => <span key={idDe(h.fila)} />)}</div></div>
          <div className="bq-hoja-cuerpo">
            <div className="bq-hoja-acciones">
              <button type="button" className="bq-boton is-lleno" disabled={Boolean(ocupado)} onClick={() => sacar("imprimir", hoja)}>{ocupado === "imprimir" ? "Preparando…" : `Imprimir ${cuantos(hoja.length, "consulta", "consultas")}`}</button>
              <button type="button" className="bq-boton" disabled={Boolean(ocupado)} onClick={() => sacar("pdf", hoja)}>{ocupado === "pdf" ? "Preparando…" : "PDF"}</button>
              <button type="button" className="bq-enlace" onClick={() => setHoja([])}>Vaciar</button>
            </div>
            <ol>
              {hoja.map((h, i) => {
                const texto = h.fila.clave || `Abonado ${h.fila.aguas?.abonado}`;
                return (
                  <li key={idDe(h.fila)}>
                    <button type="button" className="is-ver" title={nombreDe(h.fila)} onClick={() => ir(h.fila.clave || `abonado ${h.fila.aguas?.abonado}`)}>{texto}</button>
                    {i ? <button type="button" aria-label={`Pasar antes ${texto}`} title="Pasar antes" onClick={() => subir(i)}><ArrowLeft aria-hidden="true" /></button> : null}
                    <button type="button" aria-label={`Quitar de la hoja ${texto}`} title="Quitar" onClick={() => enHoja.quitar([h.fila])}><X aria-hidden="true" /></button>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      ) : null}
      </div>
    </main>
  );
}
