import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, RefreshCw, Search, X } from "lucide-react";
import FiltroFecha from "../reclamos/FiltroFecha";
import IndicePaginas from "../reclamos/IndicePaginas";
import "../reclamos/reclamos.css";
import FilaConstancia from "./FilaConstancia";
import { adelantar, listaGuardada, traerLista } from "./constanciasApi";

// Todas las constancias extendidas, en una ventana: se buscan por clave, abonado, nombre o fecha.
export default function BuscarConstancias({ apiFetch, preview, sacar, eliminar, cerrar }) {
  const ventana = useRef(null);
  const [texto, escribir] = useState("");
  const [filtros, filtrar] = useState({ q: "", fecha: "", orden: "", pagina: 1 });
  const [datos, mostrar] = useState(() => listaGuardada({}));
  const [error, avisar] = useState("");
  const [version, renovar] = useState(0);
  const cambiar = (nuevo) => filtrar((actual) => ({ ...actual, pagina: 1, ...nuevo }));

  useEffect(() => { const caja = ventana.current; caja.showModal();
    // En el teléfono el foco abriría el teclado encima de la lista.
    if (!window.matchMedia("(pointer: coarse)").matches) caja.querySelector("input").focus();
    return () => caja.close(); }, []);
  useEffect(() => {
    const espera = setTimeout(() => filtrar((actual) => (actual.q === texto.trim() ? actual : { ...actual, q: texto.trim(), pagina: 1 })), 130);
    return () => clearTimeout(espera);
  }, [texto]);
  useEffect(() => {
    let vigente = true;
    const guardada = listaGuardada(filtros);
    if (guardada) mostrar(guardada);
    traerLista(apiFetch, filtros).then((lista) => {
      if (!vigente) return;
      // Al eliminar la última de una página se pasa a la anterior.
      if (!lista.items.length && lista.pagina > 1) { filtrar((actual) => ({ ...actual, pagina: lista.paginas })); return; }
      mostrar(lista); avisar("");
      if (lista.pagina < lista.paginas) adelantar(apiFetch, { ...filtros, pagina: lista.pagina + 1 });
    }).catch((fallo) => { if (vigente) avisar(fallo.message); });
    return () => { vigente = false; };
  }, [apiFetch, filtros, version]);

  const quitar = async (item) => { await eliminar(item); renovar((n) => n + 1); };
  const antiguas = filtros.orden === "ANTIGUAS";
  const Orden = antiguas ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  const filtrada = Boolean(filtros.q || filtros.fecha);
  return createPortal(
    <dialog ref={ventana} className="rc cst cst-ventana" aria-labelledby="cst-ventana-titulo" onCancel={(event) => { if (event.target === ventana.current) { event.preventDefault(); cerrar(); } }}
      onClick={(event) => { if (event.target === ventana.current) cerrar(); }}>
      <div className="cst-ventana-hoja">
        <header>
          <h2 id="cst-ventana-titulo">Constancias extendidas</h2>
          <button type="button" className="cst-cerrar" onClick={cerrar} aria-label="Cerrar"><X aria-hidden="true" /></button>
          <label className="cst-buscar"><Search aria-hidden="true" /><input type="search" autoComplete="off" spellCheck={false} aria-label="Buscar constancia" placeholder="Clave, abonado, nombre o 25/12/2026" value={texto} maxLength={80} onChange={(event) => escribir(event.target.value)} /></label>
          <div className="cst-filtros">
            <FiltroFecha valor={filtros.fecha} primero={datos?.primero ? `${datos.primero}T12:00:00Z` : undefined} etiqueta="Fecha de la constancia" onCambiar={(fecha) => cambiar({ fecha })} />
            <button type="button" className="cst-orden" onClick={() => cambiar({ orden: antiguas ? "" : "ANTIGUAS" })}><Orden aria-hidden="true" />{antiguas ? "Más antiguas primero" : "Más recientes primero"}</button>
          </div>
        </header>
        <div className="cst-ventana-lista">
          {error ? <p className="cst-error" role="alert">{error} <button type="button" onClick={() => renovar((n) => n + 1)}><RefreshCw aria-hidden="true" />Reintentar</button></p> : null}
          {datos && !datos.items.length && !error ? <p className="cst-vacia" role="status">{filtrada ? "Ninguna constancia coincide." : "Todavía no hay constancias extendidas."}</p> : null}
          {datos?.items.map((item) => <FilaConstancia key={item.id} item={item} preview={preview} sacar={sacar} eliminar={quitar} />)}
        </div>
        {datos?.total ? <IndicePaginas pagina={datos.pagina} porPagina={datos.por_pagina} total={datos.total} uno="constancia" varios="constancias" onPagina={(pagina) => { cambiar({ pagina }); ventana.current.querySelector(".cst-ventana-lista").scrollTop = 0; }} /> : null}
      </div>
    </dialog>, document.body);
}
