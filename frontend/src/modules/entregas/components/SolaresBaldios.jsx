import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/Icon";
import SolaresPrint from "../print/SolaresPrint";
import SolarFichaPrint from "../print/SolarFichaPrint";
import SolaresElegidosPrint from "../print/SolaresElegidosPrint";
import SolaresFacturasPrint from "../print/SolaresFacturasPrint";
import { ESTADOS_DOCUMENTO, facturasDeSolares, motivoTexto, resumenFacturas, totalesElegidos } from "../utils/solaresFicha";
import { useImprimirHoja } from "../hooks/useImprimirHoja";
import { useCifraViva } from "../hooks/useCifraViva";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import { indicePaginas, paginar } from "../utils/descartes";
import { llaveExclusion } from "../utils/cierreLoteUtils";
import {
  ESTADOS_CICLO, FUENTES, ORDENES, PESTANAS, RANGOS, SERVICIOS, SITUACIONES, barrioDe, cuentaLinea, datosInspeccion, etiquetaSolar, filtrarSolares,
  motivoFila, ordenarSolares, resumenFranja, serviciosTexto, tituloCiclo, totalesSolares
} from "../utils/solares";
import "../styles/solares.css";

// Solares baldíos (2026-12-03; rediseño 2026-12-10): lo que los técnicos dejaron sin
// entregar por ser solar, los lotes marcados baldíos en campo y lo que agrega
// administración, con su saldo en el padrón. El trabajo es "Por revisar": cada solar
// que solo dice una observación se confirma o se descarta, con "Deshacer" unos
// segundos y con el teclado (flechas, S, N, Enter). Administración decide; Gerencia consulta.
// Las cifras de arriba son listas de trabajo: tocar "Agua" deja los solares con agua
// activa, dice qué sigue y en cada fila se manda la inspección.
const TIPOS = [
  { codigo: "CLAVE", etiqueta: "Claves catastrales", una: "clave", varias: "claves", ejemplo: "25-11-08-03\n18-21-04-01" },
  { codigo: "ABONADO", etiqueta: "Números de abonado", una: "abonado", varias: "abonados", ejemplo: "5838\n9417" }
];
const POR_PAGINA = 25;
const VENTANA_DESHACER = 5000;
const SALIDA_MS = 240;
const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
const FILTROS_VACIOS = { buscar: "", barrio: "", fuente: "", rango: "", situacion: "", inspeccion: "" };
const ESTADO_INSPECCION = { ASIGNADA: "Asignada", EN_PROCESO: "En proceso", SEGUIMIENTO: "En seguimiento", FINALIZADA: "Finalizada" };
// Al ir a Inspecciones se guarda la vista para volver a la misma lista.
const LLAVE_VISTA = "controlaguas.solares.vista";
const vistaGuardada = () => {
  try { return JSON.parse(sessionStorage.getItem(LLAVE_VISTA)) || {}; } catch { return {}; }
};
const DECISIONES = {
  si: { texto: "Confirmado como solar baldío", tono: "is-si" },
  no: { texto: "Marcado: no es solar", tono: "is-no" },
  quitar: { texto: "Quitado de la lista", tono: "is-no" }
};
const objetivoDe = (solar) => (solar.clave ? { tipo: "CLAVE", valor: solar.clave } : { tipo: "ABONADO", valor: solar.abonado });
const sinAcentos = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Cifra({ valor, formato = formatNumber }) {
  const mostrado = useCifraViva(valor);
  const final = Math.abs(mostrado - Number(valor)) < 0.005 ? Number(valor) : mostrado;
  // Los conteos no muestran decimales mientras cuentan.
  return formato(formato === formatNumber ? Math.round(final) : final);
}

// Los últimos ciclos del solar: un cuadro por ciclo (rojo, sin entregar).
function Franja({ franja = [], grande = false }) {
  const resumen = resumenFranja(franja);
  if (!franja.length) return <span className="ent-sol-sin-dato">{resumen.texto}</span>;
  if (grande) {
    return <div className="ent-sol-franja is-grande" role="list" aria-label={resumen.texto}>
      {franja.map((ciclo, indice) => <div key={`${ciclo.mes}-${indice}`} role="listitem" title={tituloCiclo(ciclo)} style={{ "--i": indice }}>
        <i className={`is-${ciclo.estado}${ciclo.en_curso ? " is-curso" : ""}`} />
        <small>{ciclo.mes}{ciclo.en_curso ? " ·" : ""}</small>
        <span className="sr-only">{tituloCiclo(ciclo)}</span>
      </div>)}
    </div>;
  }
  return <div className="ent-sol-franja" role="img" aria-label={`${resumen.texto}: ${franja.map(tituloCiclo).join("; ")}`}>
    <span className="ent-sol-cuadros" aria-hidden="true">
      {franja.map((ciclo, indice) => <i key={`${ciclo.mes}-${indice}`} className={`is-${ciclo.estado}`} title={tituloCiclo(ciclo)} />)}
    </span>
    <em><b>{formatNumber(resumen.sin)}</b> sin entregar</em>
  </div>;
}

// Los cuatro servicios en posición fija: se leen como columna. Agua activa en ocre.
function Servicios({ solar, foco = "" }) {
  if (!solar.cuentas.length) return <span className="ent-sol-sin-dato">Sin cuenta</span>;
  return <span className="ent-sol-srv" role="img" aria-label={`Servicios: ${serviciosTexto(solar)}`}>
    {SERVICIOS.map(([clave, etiqueta, icono]) => <i key={clave} title={`${etiqueta}: ${solar.servicios?.[clave] ? "activo" : "no"}`}
      className={[solar.servicios?.[clave] ? "is-activo" : "", foco === clave ? "is-foco" : ""].filter(Boolean).join(" ")}><Icon name={icono} /></i>)}
  </span>;
}

// Totales de la columna lateral: tocar una fila filtra la lista (otra vez, lo quita).
function Totales({ titulo, filas, activa, onElegir, monto = false }) {
  const mayor = Math.max(1, ...filas.map((fila) => fila.n));
  return <section className="ent-sol-totales" aria-label={titulo}>
    <h3>{titulo}</h3>
    <ul>
      {filas.map((fila) => <li key={fila.codigo}>
        <button type="button" aria-pressed={activa === fila.codigo} onClick={() => onElegir(activa === fila.codigo ? "" : fila.codigo)} disabled={!fila.n && activa !== fila.codigo}>
          <span className="ent-sol-tot-nombre">{fila.etiqueta}</span>
          <span className="ent-sol-tot-n">{formatNumber(fila.n)}</span>
          {monto ? <span className="ent-sol-tot-monto">{formatLempiras(fila.saldo)}</span> : null}
          <span className="ent-sol-tot-barra" aria-hidden="true"><i style={{ "--escala": fila.n / mayor }} /></span>
        </button>
      </li>)}
    </ul>
  </section>;
}

export default function SolaresBaldios({ api, config, notify, onOpenDocumento, onInspeccionar }) {
  const puedeEditar = Boolean(config.permissions.can_manage_exclusiones);
  const verSaldo = Boolean(config.permissions.can_view_saldo);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [filtros, setFiltrosEstado] = useState(() => ({ ...FILTROS_VACIOS, ...vistaGuardada().filtros }));
  const [pestana, setPestanaEstado] = useState(() => vistaGuardada().pestana ?? null);
  const [orden, setOrden] = useState(() => vistaGuardada().orden || (verSaldo ? "saldo" : "veces"));
  const [pagina, setPagina] = useState(() => vistaGuardada().pagina || 1);
  // "solares": un renglón por solar. "facturas": cada factura no entregada de los
  // solares filtrados (por ejemplo, las de un barrio), la más reciente primero.
  const [ver, setVer] = useState("solares");
  const [abierto, setAbierto] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [formAbierto, setFormAbierto] = useState(false);
  const [tipo, setTipo] = useState("CLAVE");
  const [valores, setValores] = useState("");
  const [nota, setNota] = useState("");
  const [resultado, setResultado] = useState(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [elegidos, setElegidos] = useState(() => new Set());
  const [preparando, setPreparando] = useState(null);
  // Decisiones recientes: la fila se queda en su lugar unos segundos con "Deshacer".
  const [retenidos, setRetenidos] = useState(() => new Map());
  const temporizadores = useRef(new Map());
  const filasRef = useRef([]);
  const [hoja, imprimir] = useImprimirHoja();

  const setFiltros = (cambio) => { setFiltrosEstado((previo) => ({ ...previo, ...cambio })); setPagina(1); setAbierto(null); };
  const setPestana = (codigo) => { setPestanaEstado(codigo); setPagina(1); setAbierto(null); if (codigo === "descartados") setVer("solares"); };
  // Tocar una cifra deja solo esos solares, confirmados o no, para que el número cuadre.
  const elegirSituacion = (codigo) => {
    const quitar = filtros.situacion === codigo;
    setFiltros({ situacion: quitar ? "" : codigo, inspeccion: "" });
    setPestanaEstado(quitar ? null : "todos");
    setVer("solares");
    if (codigo === "con_deuda" && !quitar) setOrden("saldo");
  };
  useEffect(() => { try { sessionStorage.removeItem(LLAVE_VISTA); } catch { /* sin almacenamiento */ } }, []);
  const inspeccionar = (solar) => {
    try { sessionStorage.setItem(LLAVE_VISTA, JSON.stringify({ filtros, pestana, orden, pagina })); } catch { /* sin almacenamiento */ }
    onInspeccionar(datosInspeccion(solar));
  };

  useEffect(() => {
    let vigente = true;
    api.solares()
      .then((respuesta) => { if (vigente) setDatos(respuesta); })
      .catch((problema) => { if (vigente) setError(problema.message); });
    return () => { vigente = false; };
  }, [api]);
  useEffect(() => {
    const pendientes = temporizadores.current;
    return () => pendientes.forEach((id) => clearTimeout(id));
  }, []);

  const lista = useMemo(() => datos?.solares || [], [datos]);
  // Lo que se ve: la lista del servidor y, en su lugar de antes, lo recién decidido.
  const listaVista = useMemo(() => {
    if (!retenidos.size) return lista;
    const porLlave = new Map(lista.map((solar) => [solar.llave, solar]));
    retenidos.forEach((retenido, llave) => porLlave.set(llave, retenido.solar));
    return [...porLlave.values()];
  }, [lista, retenidos]);

  const resumen = useMemo(() => totalesSolares(filtrarSolares(lista, filtros)), [filtros, lista]);
  // Cifras de arriba: siguen al barrio y la búsqueda, pero no a la cifra elegida.
  const panorama = useMemo(() => totalesSolares(filtrarSolares(lista, { ...filtros, situacion: "", inspeccion: "" })), [filtros, lista]);
  const situacion = SITUACIONES.find((item) => item.codigo === filtros.situacion) || null;
  const deSituacion = useMemo(() => totalesSolares(situacion ? filtrarSolares(lista, { ...filtros, inspeccion: "" }) : []), [filtros, lista, situacion]);
  const descartados = useMemo(() => {
    const texto = sinAcentos(filtros.buscar.trim());
    return (datos?.descartados || []).filter((item) => !texto || sinAcentos([item.valor, item.nota, item.quien].join(" ")).includes(texto));
  }, [datos, filtros.buscar]);
  const pestanaActiva = pestana ?? (resumen.por_revisar ? "por_revisar" : "todos");
  const enDescartados = pestanaActiva === "descartados";
  // Con un servicio elegido la última columna deja de ser la decisión y pasa a la inspección.
  const modoInspeccion = Boolean(situacion?.inspeccionar) && pestanaActiva !== "por_revisar";
  const puedeInspeccionar = (solar) => puedeEditar && Boolean(onInspeccionar) && Boolean(solar.clave) && solar.cuentas.length > 0;
  const certeza = PESTANAS.find((item) => item.codigo === pestanaActiva)?.certeza || "";
  const visibles = useMemo(() => ordenarSolares(filtrarSolares(listaVista, { ...filtros, certeza }), orden), [certeza, filtros, listaVista, orden]);
  const totales = useMemo(() => totalesSolares(visibles), [visibles]);
  const filasFacturas = useMemo(() => facturasDeSolares(visibles), [visibles]);
  const resumenFact = useMemo(() => resumenFacturas(filasFacturas), [filasFacturas]);
  const verFacturas = ver === "facturas" && !enDescartados;
  const pag = paginar(enDescartados ? descartados : verFacturas ? filasFacturas : visibles, pagina, POR_PAGINA);
  const barrios = useMemo(() => [...new Set(lista.map(barrioDe))].sort((a, b) => a.localeCompare(b, "es")), [lista]);
  const conteo = { por_revisar: resumen.por_revisar, confirmado: resumen.confirmados, descartados: descartados.length, todos: resumen.total };

  const actual = TIPOS.find((item) => item.codigo === tipo) || TIPOS[0];
  const escritos = useMemo(() => new Set(valores.split(/[\n,;\t ]+/)
    .map((valor) => llaveExclusion(tipo, valor))
    .filter((llave) => (tipo === "CLAVE" ? llave.length >= 6 && /[1-9]/.test(llave) : llave))).size, [valores, tipo]);

  const agregar = async (event) => {
    event.preventDefault();
    if (!escritos || ocupado) return;
    setOcupado("agregar");
    setResultado(null);
    try {
      const respuesta = await api.agregarSolares({ tipo, valores, nota });
      setDatos(respuesta);
      setResultado(respuesta);
      if (respuesta.agregadas) { setValores(""); setNota(""); }
    } catch (problema) {
      setResultado({ error: problema.message });
    } finally {
      setOcupado(null);
    }
  };

  // --- Decidir con "Deshacer" -------------------------------------------------------
  const soltar = (llave) => {
    clearTimeout(temporizadores.current.get(llave));
    temporizadores.current.delete(llave);
    setRetenidos((previo) => {
      if (!previo.has(llave)) return previo;
      const nuevo = new Map(previo);
      nuevo.delete(llave);
      return nuevo;
    });
  };
  const programarSalida = (llave) => {
    clearTimeout(temporizadores.current.get(llave));
    temporizadores.current.set(llave, setTimeout(() => {
      setRetenidos((previo) => {
        if (!previo.has(llave)) return previo;
        return new Map(previo).set(llave, { ...previo.get(llave), saliendo: true });
      });
      temporizadores.current.set(llave, setTimeout(() => soltar(llave), SALIDA_MS));
    }, VENTANA_DESHACER));
  };

  const decidir = async (solar, accion) => {
    if (ocupado || retenidos.has(solar.llave)) return;
    setOcupado(solar.llave);
    const objetivo = objetivoDe(solar);
    try {
      let respuesta;
      let deshacerId = null;
      if (accion === "si") {
        respuesta = await api.agregarSolares({ tipo: objetivo.tipo, valores: objetivo.valor, nota: "Revisado: sí es solar baldío" });
        deshacerId = respuesta.solares?.find((item) => item.llave === solar.llave)?.manual?.id ?? null;
      } else if (accion === "no") {
        respuesta = await api.descartarSolar(objetivo);
        deshacerId = respuesta.descartados?.find((item) => item.tipo === objetivo.tipo && item.valor === objetivo.valor)?.id ?? null;
      } else {
        respuesta = await api.quitarSolar(solar.manual.id);
      }
      setDatos(respuesta);
      setRetenidos((previo) => new Map(previo).set(solar.llave, { solar, accion, deshacerId, saliendo: false }));
      programarSalida(solar.llave);
      if (abierto === solar.llave) setAbierto(null);
    } catch (problema) {
      notify?.(problema.message || "No se pudo guardar la decisión.");
    } finally {
      setOcupado(null);
    }
  };

  const deshacer = async (llave) => {
    const retenido = retenidos.get(llave);
    if (!retenido || ocupado) return;
    clearTimeout(temporizadores.current.get(llave));
    setOcupado(llave);
    try {
      let respuesta;
      if (retenido.accion === "quitar") {
        const objetivo = objetivoDe(retenido.solar);
        respuesta = await api.agregarSolares({ tipo: objetivo.tipo, valores: objetivo.valor, nota: retenido.solar.manual?.nota || "" });
      } else if (retenido.deshacerId) {
        respuesta = await api.quitarSolar(retenido.deshacerId);
      } else {
        throw new Error("No se pudo deshacer aquí; búscalo en la pestaña que corresponda.");
      }
      setDatos(respuesta);
      soltar(llave);
    } catch (problema) {
      notify?.(problema.message || "No se pudo deshacer.");
      programarSalida(llave);
    } finally {
      setOcupado(null);
    }
  };

  const devolverDescartado = async (item) => {
    setOcupado(`id-${item.id}`);
    try {
      setDatos(await api.quitarSolar(item.id));
      notify?.(`${item.valor} vuelve a contarse si se detecta.`);
    } catch (problema) {
      notify?.(problema.message || "No se pudo devolver.");
    } finally {
      setOcupado(null);
    }
  };

  // --- Impresión y PDF ------------------------------------------------------------
  const filtrosEnPalabras = () => [
    { rotulo: "Lista", valor: PESTANAS.find((item) => item.codigo === pestanaActiva)?.etiqueta },
    filtros.buscar.trim() ? { rotulo: "Búsqueda", valor: filtros.buscar.trim() } : null,
    filtros.barrio ? { rotulo: "Barrio", valor: filtros.barrio } : null,
    situacion ? { rotulo: "Situación", valor: `Solares ${situacion.titulo}` } : null,
    filtros.inspeccion ? { rotulo: "Inspección", valor: filtros.inspeccion === "con" ? "Ya mandados a inspección" : "Sin inspección" } : null,
    filtros.fuente ? { rotulo: "Identificado por", valor: FUENTES.find((item) => item.codigo === filtros.fuente)?.etiqueta } : null,
    filtros.rango ? { rotulo: "Saldo", valor: RANGOS.find((item) => item.codigo === filtros.rango)?.etiqueta } : null
  ].filter(Boolean);
  const armarHoja = () => (verFacturas
    ? { tipo: "facturas", filas: filasFacturas, barrio: filtros.barrio, motivos: config.motivos || [], generadoEn: new Date().toISOString() }
    : { verSaldo, lista: visibles, totales, filtros: filtrosEnPalabras(), orden: ORDENES.find((item) => item.codigo === orden)?.etiqueta, generadoEn: new Date().toISOString() });
  const hayQueSalir = !enDescartados && (verFacturas ? filasFacturas.length > 0 : visibles.length > 0);
  const descargarPdf = async () => {
    setGenerandoPdf(true);
    try {
      if (verFacturas) {
        const { descargarFacturasPdf } = await import("../print/solarFichaPdf");
        await descargarFacturasPdf(armarHoja());
      } else {
        const { descargarSolaresPdf } = await import("../print/solaresPdf");
        await descargarSolaresPdf(armarHoja());
      }
    } catch (problema) {
      notify?.(problema.message || "No se pudo generar el PDF.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  // Elegidos: se conservan al cambiar de página, pestaña o filtro.
  const listaElegidos = useMemo(() => ordenarSolares(lista.filter((solar) => elegidos.has(solar.llave)), orden), [elegidos, lista, orden]);
  const totalElegidos = useMemo(() => totalesElegidos(listaElegidos), [listaElegidos]);
  const alternar = (llave) => setElegidos((previo) => {
    const nuevo = new Set(previo);
    if (nuevo.has(llave)) nuevo.delete(llave); else nuevo.add(llave);
    return nuevo;
  });
  const filasSolar = verFacturas || enDescartados ? [] : pag.items;
  const paginaElegida = filasSolar.length > 0 && filasSolar.every((solar) => elegidos.has(solar.llave));
  const paginaParcial = !paginaElegida && filasSolar.some((solar) => elegidos.has(solar.llave));
  const alternarPagina = () => setElegidos((previo) => {
    const nuevo = new Set(previo);
    filasSolar.forEach((solar) => (paginaElegida ? nuevo.delete(solar.llave) : nuevo.add(solar.llave)));
    return nuevo;
  });
  const hojaElegidos = () => ({ tipo: "elegidos", verSaldo, lista: listaElegidos, generadoEn: new Date().toISOString() });
  const pdfElegidos = async () => {
    setPreparando("elegidos");
    try {
      const { descargarElegidosPdf } = await import("../print/solarFichaPdf");
      await descargarElegidosPdf(hojaElegidos());
    } catch (problema) {
      notify?.(problema.message || "No se pudo generar el PDF.");
    } finally {
      setPreparando(null);
    }
  };

  // Ficha de un solar en una hoja: ciclo por ciclo con la deuda del padrón de cada ciclo.
  // La primera puede tardar: el servidor baja las copias anteriores del padrón.
  const ficha = async (solar, salida) => {
    setPreparando(`${salida}-${solar.llave}`);
    try {
      const datosFicha = await api.fichaSolar(solar.llave);
      const hojaFicha = { tipo: "ficha", ficha: datosFicha, motivos: config.motivos || [], verSaldo, generadoEn: new Date().toISOString() };
      if (salida === "pdf") {
        const { descargarFichaSolarPdf } = await import("../print/solarFichaPdf");
        await descargarFichaSolarPdf(hojaFicha);
      } else {
        imprimir(hojaFicha);
      }
    } catch (problema) {
      notify?.(problema.message || "No se pudo preparar la ficha.");
    } finally {
      setPreparando(null);
    }
  };

  // --- Teclado: flechas para moverse, S / N para decidir, Enter para el detalle ------
  const enfocar = (indice) => {
    const destino = Math.max(0, Math.min(filasSolar.length - 1, indice));
    filasRef.current[destino]?.focus();
  };
  const alTeclear = (event, solar, indice) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const enFila = event.target === event.currentTarget;
    const tecla = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const pendiente = puedeEditar && !modoInspeccion && solar.certeza === "por_revisar" && !retenidos.has(solar.llave);
    const acciones = {
      ArrowDown: () => enfocar(indice + 1),
      ArrowUp: () => enfocar(indice - 1),
      Home: () => enfocar(0),
      End: () => enfocar(filasSolar.length - 1),
      Enter: () => setAbierto((previo) => (previo === solar.llave ? null : solar.llave)),
      x: () => alternar(solar.llave),
      s: () => { if (pendiente) { decidir(solar, "si"); enfocar(indice + 1); } },
      n: () => { if (pendiente) { decidir(solar, "no"); enfocar(indice + 1); } }
    };
    if (!acciones[tecla] || (tecla === "Enter" && !enFila)) return;
    event.preventDefault();
    acciones[tecla]();
  };

  const hayFiltros = Object.values(filtros).some(Boolean);
  const barriosStat = totales.por_barrio.slice(0, 8).map((fila) => ({ codigo: fila.barrio, etiqueta: fila.barrio, n: fila.n, saldo: fila.saldo }));
  if (filtros.barrio && !barriosStat.some((fila) => fila.codigo === filtros.barrio)) barriosStat.push({ codigo: filtros.barrio, etiqueta: filtros.barrio, n: 0, saldo: 0 });
  const columnas = 6 + (verSaldo ? 1 : 0);
  const etiquetaRango = RANGOS.find((item) => item.codigo === filtros.rango)?.etiqueta;
  const etiquetaFuente = FUENTES.find((item) => item.codigo === filtros.fuente)?.corta;

  const vacio = () => {
    if (!lista.length) return "Todavía no hay solares baldíos. Aparecen cuando un técnico anota una factura con el motivo «Solar baldío» (o lo escribe en la observación), cuando se marca un lote baldío en campo o cuando se agregan aquí.";
    if (hayFiltros) return "Nada coincide con los filtros.";
    if (pestanaActiva === "por_revisar") return "Todo revisado. Lo nuevo aparece aquí cuando un técnico escribe «solar» en la observación de una factura.";
    return "No hay solares en esta lista.";
  };

  return <section className="cl-inbox ent-operational-inbox ent-solares">
    <header className="ent-sol-head">
      <div>
        <h2>Solares baldíos</h2>
        <p>Predios sin casa a los que se les factura. Entran solos cuando el técnico cierra un lote con el motivo <q>Solar baldío</q> o lo escribe en la observación, o cuando se marcan en campo.</p>
      </div>
      <div className="ent-sol-salidas">
        {puedeEditar ? <button type="button" className="cl-secondary" aria-expanded={formAbierto} onClick={() => setFormAbierto((previo) => !previo)}><Icon name="plus" />Agregar claves</button> : null}
        {lista.length ? <>
          <button type="button" className="cl-secondary" onClick={() => imprimir(armarHoja())} disabled={!hayQueSalir || Boolean(hoja)}><Icon name="print" />{verFacturas ? "Imprimir facturas" : "Imprimir"}</button>
          <button type="button" className="cl-secondary" onClick={descargarPdf} disabled={!hayQueSalir || generandoPdf}><Icon name="download" />{generandoPdf ? "Generando…" : "PDF"}</button>
        </> : null}
      </div>
    </header>

    {puedeEditar && formAbierto ? <form className="ent-exc-form ent-sol-form" onSubmit={agregar}>
      <div className="ent-exc-tipo" role="group" aria-label="Qué vas a agregar">
        {TIPOS.map((opcion) => <button key={opcion.codigo} type="button" aria-pressed={tipo === opcion.codigo} onClick={() => { setTipo(opcion.codigo); setResultado(null); }}>{opcion.etiqueta}</button>)}
      </div>
      <label className="cl-field">
        {actual.etiqueta}, una por línea
        <textarea rows={4} value={valores} onChange={(event) => setValores(event.target.value)} placeholder={actual.ejemplo} spellCheck={false} />
      </label>
      <label className="cl-field">
        De dónde sale (opcional)
        <input value={nota} maxLength={200} onChange={(event) => setNota(event.target.value)} placeholder="Ej.: Recorrido de Catastro, 30 de noviembre" />
      </label>
      <div className="ent-exc-enviar">
        <button type="submit" className="cl-primary" disabled={!escritos || Boolean(ocupado)}>
          <Icon name="plus" />{ocupado === "agregar" ? "Agregando…" : escritos ? `Agregar ${plural(escritos, actual.una, actual.varias)}` : "Agregar"}
        </button>
        <button type="button" className="cl-quiet" onClick={() => setFormAbierto(false)}>Cerrar</button>
        {resultado ? <p className={`ent-exc-resultado${resultado.error ? " is-error" : ""}`} role="status">
          {resultado.error || [
            resultado.agregadas ? `${plural(resultado.agregadas, "agregado", "agregados")}.` : "No se agregó nada nuevo.",
            resultado.repetidas ? `${plural(resultado.repetidas, "ya estaba", "ya estaban")} en la lista.` : "",
            resultado.invalidos?.length ? `No se reconoció: ${resultado.invalidos.slice(0, 5).join(", ")}${resultado.invalidos.length > 5 ? "…" : ""}.` : ""
          ].filter(Boolean).join(" ")}
        </p> : null}
      </div>
    </form> : null}

    {error ? <p className="cl-alert" role="alert">{error}</p> : null}

    <div className={`ent-sol-panorama${datos ? "" : " is-cargando"}${verSaldo ? "" : " sin-saldo"}`} aria-busy={!datos} role="group" aria-label="Situación de los solares">
      <div className="ent-sol-celda">
        <span className="ent-sol-rotulo">Solares</span>
        <strong className="ent-sol-cifra"><Cifra valor={panorama.total} /></strong>
        <span>{plural(panorama.confirmados, "confirmado", "confirmados")}</span>
        {panorama.por_revisar ? <button type="button" className="ent-sol-ir is-ocre" onClick={() => { setFiltros({ situacion: "", inspeccion: "" }); setPestana("por_revisar"); }}>Revisar {formatNumber(panorama.por_revisar)}<Icon name="arrowRight" /></button> : null}
      </div>
      <div className="ent-sol-celda is-servicios">
        <span className="ent-sol-rotulo">Servicios activos donde no hay casa</span>
        <div>
          {SERVICIOS.map(([clave, etiqueta, icono]) => <button key={clave} type="button" className={`ent-sol-servicio is-${clave}`} aria-pressed={filtros.situacion === clave} disabled={!panorama.por_servicio[clave] && filtros.situacion !== clave} onClick={() => elegirSituacion(clave)}>
            <Icon name={icono} />
            <strong><Cifra valor={panorama.por_servicio[clave]} /></strong>
            <span>{etiqueta}</span>
          </button>)}
        </div>
      </div>
      {verSaldo ? <button type="button" className="ent-sol-celda is-deuda" aria-pressed={filtros.situacion === "con_deuda"} disabled={!panorama.con_saldo && filtros.situacion !== "con_deuda"} onClick={() => elegirSituacion("con_deuda")}>
        <span className="ent-sol-rotulo">Deuda acumulada</span>
        <strong className="ent-sol-cifra"><Cifra valor={panorama.saldo} formato={formatLempiras} /></strong>
        <span className="ent-sol-cm" aria-hidden="true"><i style={{ "--escala": panorama.saldo > 0 ? panorama.capital / panorama.saldo : 0 }} /></span>
        <span><span className="is-mora">{formatLempiras(panorama.mora)}</span> es mora</span>
        <span className="ent-sol-ir">Ver los {formatNumber(panorama.con_saldo)} que deben<Icon name="arrowRight" /></span>
      </button> : null}
      <button type="button" className="ent-sol-celda" aria-pressed={filtros.situacion === "sin_cuenta"} disabled={!panorama.sin_padron && filtros.situacion !== "sin_cuenta"} onClick={() => elegirSituacion("sin_cuenta")}>
        <span className="ent-sol-rotulo">Sin cuenta en el padrón</span>
        <strong className="ent-sol-cifra"><Cifra valor={panorama.sin_padron} /></strong>
        <span>No se les factura</span>
        <span className="ent-sol-ir">Ver cuáles<Icon name="arrowRight" /></span>
      </button>
    </div>

    {situacion ? <div className="ent-sol-guia" role="status" key={situacion.codigo}>
      <div>
        <strong>{plural(deSituacion.total, "solar", "solares")} {situacion.titulo}{verSaldo && situacion.codigo !== "sin_cuenta" ? ` · deben ${formatLempiras(deSituacion.saldo)}` : ""}</strong>
        <p>{situacion.guia}</p>
      </div>
      {situacion.inspeccionar ? <div className="ent-sol-avance" role="group" aria-label="Inspección">
        {[["", "Todos", deSituacion.total], ["sin", "Sin inspección", deSituacion.total - deSituacion.con_inspeccion], ["con", "Con inspección", deSituacion.con_inspeccion]].map(([codigo, texto, n]) => <button key={codigo} type="button" aria-pressed={filtros.inspeccion === codigo} onClick={() => setFiltros({ inspeccion: codigo })}>{texto} <b>{formatNumber(n)}</b></button>)}
      </div> : null}
      <div className="ent-sol-guia-acc">
        <button type="button" className="cl-secondary" onClick={() => setElegidos((previo) => new Set([...previo, ...visibles.map((solar) => solar.llave)]))} disabled={!visibles.length || enDescartados}>{visibles.length === 1 ? "Elegir este" : `Elegir estos ${formatNumber(visibles.length)}`}</button>
        <button type="button" className="cl-quiet" onClick={() => elegirSituacion(situacion.codigo)}>Ver todos los solares</button>
      </div>
    </div> : null}

    <div className="ent-sol-bandeja">
      <div className="ent-sol-pestanas" role="tablist" aria-label="Listas de solares">
        {PESTANAS.map((item) => <button key={item.codigo} type="button" role="tab" aria-selected={pestanaActiva === item.codigo} onClick={() => setPestana(item.codigo)}
          className={item.codigo === "por_revisar" && conteo.por_revisar ? "is-pendiente" : ""}>
          {item.etiqueta}<b><Cifra valor={conteo[item.codigo]} /></b>
        </button>)}
      </div>
      {enDescartados ? null : <div className="ent-sol-ver" role="group" aria-label="Ver">
        <span>Ver</span>
        <button type="button" aria-pressed={!verFacturas} onClick={() => { setVer("solares"); setPagina(1); }}>Solares</button>
        <button type="button" aria-pressed={verFacturas} onClick={() => { setVer("facturas"); setPagina(1); }}>Facturas no entregadas</button>
      </div>}
    </div>

    <div className="ent-sol-filtros">
      <label className="ent-sol-buscar"><Icon name="search" /><span className="sr-only">Buscar solares</span>
        <input type="search" value={filtros.buscar} onChange={(event) => setFiltros({ buscar: event.target.value })} placeholder={enDescartados ? "Buscar clave, abonado o nota" : "Buscar clave, abonado, nombre o técnico"} />
      </label>
      {enDescartados ? null : <>
        <label className={`ent-sol-select${filtros.barrio ? " is-activo" : ""}`}><span className="sr-only">Barrio</span>
          <select value={filtros.barrio} onChange={(event) => setFiltros({ barrio: event.target.value })}>
            <option value="">Todos los barrios</option>
            {barrios.map((barrio) => <option key={barrio} value={barrio}>{barrio}</option>)}
          </select>
        </label>
        {verFacturas ? null : <label className="ent-sol-select"><span className="sr-only">Orden</span>
          <select value={orden} onChange={(event) => { setOrden(event.target.value); setPagina(1); }}>
            {ORDENES.filter((opcion) => verSaldo || opcion.codigo !== "saldo").map((opcion) => <option key={opcion.codigo} value={opcion.codigo}>{opcion.etiqueta}</option>)}
          </select>
        </label>}
        {etiquetaRango ? <button type="button" className="ent-sol-ficha-filtro" onClick={() => setFiltros({ rango: "" })} aria-label={`Quitar filtro de saldo: ${etiquetaRango}`}>Saldo: {etiquetaRango}<Icon name="close" /></button> : null}
        {etiquetaFuente ? <button type="button" className="ent-sol-ficha-filtro" onClick={() => setFiltros({ fuente: "" })} aria-label={`Quitar filtro de origen: ${etiquetaFuente}`}>{etiquetaFuente}<Icon name="close" /></button> : null}
      </>}
      {hayFiltros ? <button type="button" className="cl-quiet ent-sol-limpiar" onClick={() => setFiltros(FILTROS_VACIOS)}>Limpiar</button> : null}
    </div>

    {pestanaActiva === "por_revisar" && puedeEditar && !verFacturas && pag.items.length ? <p className="ent-sol-teclas">
      Con el teclado: <kbd>↑</kbd> <kbd>↓</kbd> para moverte, <kbd>S</kbd> sí es solar, <kbd>N</kbd> no es solar, <kbd>Enter</kbd> detalle, <kbd>X</kbd> elegir.
    </p> : null}

    <div className={`ent-sol-cuerpo${verFacturas || enDescartados ? " is-ancho" : ""}`}>
      <div className="ent-sol-principal">
        {!datos && !error ? <div className="ent-sol-huesos" aria-label="Buscando solares baldíos…" role="status">
          {Array.from({ length: 6 }, (_, indice) => <span key={indice} style={{ "--i": indice }} />)}
        </div> : null}

        {datos && enDescartados ? (pag.items.length ? <table className="ent-sol-lista ent-sol-descartes">
          <thead><tr><th>Clave o abonado</th><th>Nota</th><th>Quién y cuándo</th>{puedeEditar ? <th><span className="sr-only">Acción</span></th> : null}</tr></thead>
          <tbody>
            {pag.items.map((item) => <tr key={item.id}>
              <td><span className="ent-sol-clave">{item.valor}</span><small>{item.tipo === "CLAVE" ? "Clave catastral" : "Abonado"}</small></td>
              <td>{item.nota || <span className="ent-sol-sin-dato">Sin nota</span>}</td>
              <td className="ent-sol-tenue">{[item.quien, formatDate(item.fecha)].filter(Boolean).join(" · ")}</td>
              {puedeEditar ? <td className="ent-sol-acc"><button type="button" className="ent-sol-btn" onClick={() => devolverDescartado(item)} disabled={ocupado === `id-${item.id}`}>{ocupado === `id-${item.id}` ? "Guardando…" : "Volver a contar"}</button></td> : null}
            </tr>)}
          </tbody>
        </table> : <p className="ent-sol-vacio">{filtros.buscar ? "Nada coincide con la búsqueda." : "Nadie ha marcado una clave como “no es solar”."}</p>) : null}

        {datos && verFacturas ? <>
          <p className="ent-sol-fact-resumen" role="status">
            <strong>{plural(resumenFact.n, "factura no entregada", "facturas no entregadas")}</strong> de {plural(resumenFact.solares, "solar", "solares")}{filtros.barrio ? ` en ${filtros.barrio}` : ""}
            {resumenFact.como_solar ? ` · ${formatNumber(resumenFact.como_solar)} anotadas como solar` : ""}
            {resumenFact.por_tecnico.length ? ` · ${resumenFact.por_tecnico.map((fila) => `${fila.tecnico} ${formatNumber(fila.n)}`).join(", ")}` : ""}
            {!filtros.barrio && filasFacturas.length ? <small>Elige un barrio arriba para ver solo las suyas.</small> : null}
          </p>
          {pag.items.length ? <table className="ent-sol-lista ent-sol-facturas">
            <thead><tr><th>Fecha</th><th>Solar</th>{filtros.barrio ? null : <th>Barrio</th>}<th>Técnico</th><th>Motivo / observación</th><th>Estado</th></tr></thead>
            <tbody>
              {pag.items.map((fila) => <tr key={fila.id}>
                <td className="ent-sol-fecha"><button type="button" className="ent-sol-enlace" onClick={() => onOpenDocumento?.(fila)} title="Abrir el documento">{formatDate(fila.fecha)}</button></td>
                <td><span className="ent-sol-clave">{etiquetaSolar(fila.solar)}</span><small>{[fila.solar.nombre, fila.solar.abonado ? `Ab. ${fila.solar.abonado}` : ""].filter(Boolean).join(" · ") || "No está en el padrón"}</small></td>
                {filtros.barrio ? null : <td>{barrioDe(fila.solar)}</td>}
                <td>{fila.tecnico || "—"}</td>
                <td><span className={fila.detecta ? "ent-sol-rojo" : ""}>{motivoTexto(fila.motivo, config.motivos || [])}</span>{fila.observacion ? <small>«{fila.observacion}»</small> : null}</td>
                <td>{ESTADOS_DOCUMENTO[fila.estado] || fila.estado || "—"}</td>
              </tr>)}
            </tbody>
          </table> : <p className="ent-sol-vacio">{lista.length ? "Los solares filtrados no tienen facturas no entregadas." : "Todavía no hay solares baldíos."}</p>}
        </> : null}

        {datos && !verFacturas && !enDescartados ? (pag.items.length ? <table className={`ent-sol-lista ent-sol-solares${verSaldo ? " con-saldo" : ""}`}>
          <thead><tr>
            <th className="ent-sol-elegir"><input type="checkbox" checked={paginaElegida} ref={(nodo) => { if (nodo) nodo.indeterminate = paginaParcial; }} onChange={alternarPagina} aria-label={paginaElegida ? "Quitar los solares de esta página" : "Elegir los solares de esta página"} /></th>
            <th>Solar</th>
            <th>Por qué se toma como baldío</th>
            <th className="ent-sol-c-ciclos">Últimos 6 ciclos</th>
            <th className="ent-sol-c-servicios">Servicios</th>
            {verSaldo ? <th className="is-num ent-sol-c-deuda">Deuda</th> : null}
            <th className="ent-sol-acc-th">{modoInspeccion ? "Inspección" : puedeEditar ? "Decisión" : <span className="sr-only">Detalle</span>}</th>
          </tr></thead>
          <tbody>
            {pag.items.map((solar, indice) => {
              const motivo = motivoFila(solar);
              const expandido = abierto === solar.llave;
              const elegido = elegidos.has(solar.llave);
              const retenido = retenidos.get(solar.llave);
              const decision = retenido ? DECISIONES[retenido.accion] : null;
              const clases = ["ent-sol-fila", elegido ? "is-elegido" : "", expandido ? "is-abierta" : "", decision ? `is-decidida ${decision.tono}` : "", retenido?.saliendo ? "is-saliendo" : ""].filter(Boolean).join(" ");
              return <Fragment key={solar.llave}>
                <tr className={clases} tabIndex={0} ref={(nodo) => { filasRef.current[indice] = nodo; }} onKeyDown={(event) => alTeclear(event, solar, indice)} aria-label={`${etiquetaSolar(solar)}, ${solar.nombre || barrioDe(solar)}`}>
                  <td className="ent-sol-elegir"><input type="checkbox" checked={elegido} onChange={() => alternar(solar.llave)} aria-label={`Elegir ${etiquetaSolar(solar)}`} tabIndex={-1} /></td>
                  <td className="ent-sol-solar">
                    <span className="ent-sol-clave">{etiquetaSolar(solar)}</span>
                    <strong title={solar.nombre || undefined}>{solar.nombre || (solar.cuentas.length ? "Sin nombre en el padrón" : "No está en el padrón")}</strong>
                    <small title={cuentaLinea(solar)}>{cuentaLinea(solar)}</small>
                  </td>
                  <td className="ent-sol-motivo">
                    <span className={`ent-sol-origen${motivo.revisar ? " is-revisar" : ""}`}>{motivo.origen}</span>
                    {motivo.cita ? <small title={motivo.cita}>{motivo.cita}</small> : null}
                  </td>
                  <td className="ent-sol-ciclos"><Franja franja={solar.franja} /></td>
                  <td className="ent-sol-servicios"><Servicios solar={solar} foco={filtros.situacion} /></td>
                  {verSaldo ? <td className="ent-sol-deuda">{solar.cuentas.length ? <>{formatLempiras(solar.saldo?.total)}{Number(solar.saldo?.mora) > 0 ? <small>mora {formatLempiras(solar.saldo?.mora)}</small> : null}</> : <span className="ent-sol-sin-dato">Sin cuenta</span>}</td> : null}
                  <td className="ent-sol-acc">
                    {decision ? <span className="ent-sol-decidido" role="status">
                      <Icon name={retenido.accion === "si" ? "checkCircle" : "close"} /><span>{decision.texto}</span>
                      <button type="button" className="ent-sol-enlace" onClick={() => deshacer(solar.llave)} disabled={ocupado === solar.llave}>{ocupado === solar.llave ? "Deshaciendo…" : "Deshacer"}</button>
                    </span> : <>
                      {modoInspeccion ? (solar.inspeccion ? <span className="ent-sol-insp" title={solar.inspeccion.hallazgo || undefined}>
                        <b className={solar.inspeccion.abierta ? "is-abierta" : ""}>{solar.inspeccion.abierta ? ESTADO_INSPECCION[solar.inspeccion.estado] || "Abierta" : `Verificada ${formatDate(solar.inspeccion.fecha)}`}</b>
                        <small>{[solar.inspeccion.numero, solar.inspeccion.abierta ? solar.inspeccion.tecnico : solar.inspeccion.hallazgo].filter(Boolean).join(" · ")}</small>
                      </span> : puedeInspeccionar(solar)
                        ? <button type="button" className="ent-sol-btn" onClick={() => inspeccionar(solar)} tabIndex={-1}><Icon name="clipboard" />Mandar a inspección</button>
                        : <span className="ent-sol-sin-dato">Sin inspección</span>) : puedeEditar && solar.certeza === "por_revisar" ? <>
                        <button type="button" className="ent-sol-btn is-si" onClick={() => decidir(solar, "si")} disabled={Boolean(ocupado)} tabIndex={-1}>{ocupado === solar.llave ? "Guardando…" : "Sí es solar"}</button>
                        <button type="button" className="ent-sol-btn" onClick={() => decidir(solar, "no")} disabled={Boolean(ocupado)} tabIndex={-1}>No es solar</button>
                      </> : puedeEditar ? (solar.manual && solar.detectado_por.length === 1
                        ? <button type="button" className="ent-sol-btn is-callado" onClick={() => decidir(solar, "quitar")} disabled={Boolean(ocupado)} tabIndex={-1}>Quitar</button>
                        : <button type="button" className="ent-sol-btn is-callado" onClick={() => decidir(solar, "no")} disabled={Boolean(ocupado)} tabIndex={-1}>No es solar</button>) : null}
                      <button type="button" className="ent-sol-abrir" aria-expanded={expandido} aria-label={expandido ? "Cerrar el detalle" : "Ver el detalle"} onClick={() => setAbierto(expandido ? null : solar.llave)} tabIndex={-1}><Icon name="chevronDown" /></button>
                    </>}
                  </td>
                </tr>
                {expandido && !decision ? <tr className="ent-sol-detalle">
                  <td colSpan={columnas}>
                    <div className="ent-sol-det">
                      <section>
                        <h4>Ciclo por ciclo</h4>
                        <Franja franja={solar.franja} grande />
                        <p className="ent-sol-leyenda" aria-hidden="true">{Object.entries(ESTADOS_CICLO).map(([codigo, texto]) => <span key={codigo} className={`is-${codigo}`}>{texto}</span>)}</p>
                        {solar.entregas.length || solar.campo.length ? <ol className="ent-sol-historial">
                          {solar.entregas.map((item) => <li key={`e${item.id}`}>
                            <button type="button" className="ent-sol-enlace" onClick={() => onOpenDocumento?.(item)}>{formatDate(item.fecha)}</button>
                            <span className={item.detecta ? "ent-sol-rojo" : ""}>{item.detecta ? "Sin entregar · solar" : `Sin entregar · ${motivoTexto(item.motivo, config.motivos || [])}`}</span>
                            <small>{[item.tecnico, item.observacion && `«${item.observacion}»`].filter(Boolean).join(" · ")}</small>
                          </li>)}
                          {solar.campo.map((punto) => <li key={`c${punto.id}`}>
                            <span className="ent-sol-tenue">{formatDate(punto.fecha)}</span>
                            <span className="ent-sol-verde">Marcado en campo</span>
                            <small>{punto.comentario ? `«${punto.comentario}»` : ""}</small>
                          </li>)}
                        </ol> : null}
                      </section>
                      <section>
                        <dl>
                          <div><dt>Servicios</dt><dd className={solar.servicios?.agua ? "is-ocre" : ""}>{serviciosTexto(solar)}</dd></div>
                          {solar.inspeccion ? <div><dt>Inspección</dt><dd>{solar.inspeccion.numero} · {ESTADO_INSPECCION[solar.inspeccion.estado] || solar.inspeccion.estado} · {formatDate(solar.inspeccion.fecha)}{solar.inspeccion.hallazgo ? <small>«{solar.inspeccion.hallazgo}»</small> : null}</dd></div> : null}
                          {verSaldo && solar.cuentas.length ? <div><dt>Deuda hoy</dt><dd>{formatLempiras(solar.saldo?.capital)} capital + <span className="is-mora">{formatLempiras(solar.saldo?.mora)} mora</span></dd></div> : null}
                          <div><dt>Responsable</dt><dd>{solar.tecnicos?.join(", ") || "—"}</dd></div>
                          {solar.cuentas.length > 1 ? <div><dt>Cuentas</dt><dd>{solar.cuentas.map((cuenta) => cuenta.abonado).join(", ")}</dd></div> : null}
                          {solar.manual ? <div><dt>Agregado</dt><dd>{[solar.manual.quien, formatDate(solar.manual.fecha), solar.manual.nota].filter(Boolean).join(" · ")}</dd></div> : null}
                          {solar.campo[0]?.latitude != null ? <div><dt>Ubicación</dt><dd className="ent-sol-coords">{solar.campo[0].latitude.toFixed(6)}, {solar.campo[0].longitude.toFixed(6)}</dd></div> : null}
                        </dl>
                        <div className="ent-sol-det-acc">
                          {modoInspeccion && puedeEditar && solar.certeza === "por_revisar" ? <>
                            <button type="button" className="ent-sol-btn is-si" onClick={() => decidir(solar, "si")} disabled={Boolean(ocupado)}>Sí es solar</button>
                            <button type="button" className="ent-sol-btn" onClick={() => decidir(solar, "no")} disabled={Boolean(ocupado)}>No es solar</button>
                          </> : null}
                          {puedeInspeccionar(solar) && !solar.inspeccion?.abierta && (!modoInspeccion || solar.inspeccion) ? <button type="button" className="cl-secondary" onClick={() => inspeccionar(solar)}><Icon name="clipboard" />{solar.inspeccion ? "Inspeccionar otra vez" : "Mandar a inspección"}</button> : null}
                          <button type="button" className="cl-secondary" onClick={() => ficha(solar, "imprimir")} disabled={Boolean(preparando) || Boolean(hoja)}><Icon name="print" />{preparando === `imprimir-${solar.llave}` ? "Preparando…" : "Imprimir ficha"}</button>
                          <button type="button" className="cl-secondary" onClick={() => ficha(solar, "pdf")} disabled={Boolean(preparando)}><Icon name="download" />{preparando === `pdf-${solar.llave}` ? "Preparando…" : "PDF"}</button>
                        </div>
                      </section>
                    </div>
                  </td>
                </tr> : null}
              </Fragment>;
            })}
          </tbody>
        </table> : <p className={`ent-sol-vacio${pestanaActiva === "por_revisar" && !hayFiltros && lista.length ? " is-listo" : ""}`}>{vacio()}</p>) : null}

        {pag.totalPaginas > 1 ? <nav className="ent-desc-paginas" aria-label="Páginas de la lista">
          <span className="ent-desc-rango">{formatNumber(pag.desde)}–{formatNumber(pag.hasta)} de {formatNumber(pag.total)}</span>
          <div>
            <button type="button" onClick={() => setPagina(pag.pagina - 1)} disabled={pag.pagina <= 1} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
            {indicePaginas(pag.pagina, pag.totalPaginas, 2).map((numero, indice) => (numero === "…"
              ? <span key={`salto-${indice}`} className="ent-desc-salto" aria-hidden="true">…</span>
              : <button key={numero} type="button" aria-current={numero === pag.pagina ? "page" : undefined} aria-label={`Página ${numero}`} onClick={() => setPagina(numero)}>{numero}</button>))}
            <button type="button" onClick={() => setPagina(pag.pagina + 1)} disabled={pag.pagina >= pag.totalPaginas} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
          </div>
        </nav> : null}
      </div>

      {datos && !verFacturas && !enDescartados && visibles.length ? <aside className="ent-sol-lateral" aria-label="Totales de la lista">
        <Totales titulo="Por barrio" filas={barriosStat} activa={filtros.barrio} onElegir={(barrio) => setFiltros({ barrio })} monto={verSaldo} />
        {verSaldo ? <Totales titulo="Por deuda" filas={[...totales.por_rango].reverse().map((rango) => ({ codigo: rango.codigo, etiqueta: rango.etiqueta, n: rango.n, saldo: rango.saldo }))} activa={filtros.rango} onElegir={(rango) => setFiltros({ rango })} monto /> : null}
        <Totales titulo="Cómo llegó a la lista" filas={FUENTES.map((fuente) => ({ codigo: fuente.codigo, etiqueta: fuente.corta, n: totales.por_fuente[fuente.codigo] }))} activa={filtros.fuente} onElegir={(fuente) => setFiltros({ fuente })} />
      </aside> : null}
    </div>

    {listaElegidos.length ? <div className="ent-sol-elegidos" role="region" aria-label="Solares elegidos">
      <p><strong>{plural(listaElegidos.length, "solar elegido", "solares elegidos")}</strong>{verSaldo ? <span><Cifra valor={totalElegidos.total} formato={formatLempiras} /></span> : null}</p>
      <div>
        <button type="button" className="ent-sol-elegidos-prim" onClick={() => imprimir(hojaElegidos())} disabled={Boolean(hoja)}><Icon name="print" />Imprimir elegidos</button>
        <button type="button" onClick={pdfElegidos} disabled={Boolean(preparando)}><Icon name="download" />{preparando === "elegidos" ? "Generando…" : "PDF"}</button>
        <button type="button" className="is-quitar" onClick={() => setElegidos(new Set())}>Quitar</button>
      </div>
    </div> : null}

    {hoja ? createPortal(<div className="ent-acta-portal">
      {hoja.tipo === "ficha" ? <SolarFichaPrint hoja={hoja} /> : hoja.tipo === "facturas" ? <SolaresFacturasPrint hoja={hoja} /> : hoja.tipo === "elegidos" ? <SolaresElegidosPrint hoja={hoja} /> : <SolaresPrint hoja={hoja} />}
    </div>, document.body) : null}
  </section>;
}
