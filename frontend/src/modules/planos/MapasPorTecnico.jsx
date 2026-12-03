import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Icon } from "../../components/Icon";
import TraspasoBarrios from "../entregas/components/TraspasoBarrios";
import { FUENTE_MAPA, mapasDelTecnico, tecnicosDelReparto } from "./mapasTecnico.js";

const numero = (valor) => Number(valor || 0).toLocaleString("es-HN");
const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
const TECNICO_KEY = "controlaguas.planos.tecnico";
const leerJson = async (respuesta) => {
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.message || "No se pudo cargar el reparto.");
  return datos;
};
const nombreArchivo = (tecnico) => `mapas-${String(tecnico).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;

const descargar = (blob, nombre) => {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// El PDF se carga en un marco oculto y se abre el diálogo de impresión; si el navegador
// no deja, se descarga.
const imprimirBlob = (blob, nombre) => new Promise((resolve) => {
  const url = URL.createObjectURL(blob);
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  const limpiar = () => window.setTimeout(() => { marco.remove(); URL.revokeObjectURL(url); }, 120000);
  marco.onload = () => {
    try {
      marco.contentWindow.focus();
      marco.contentWindow.print();
    } catch {
      descargar(blob, nombre);
    }
    limpiar();
    resolve();
  };
  marco.onerror = () => { descargar(blob, nombre); limpiar(); resolve(); };
  marco.src = url;
  document.body.append(marco);
});

// Planos y croquis › Por técnico: los barrios que cada técnico tiene en el reparto de
// entregas, con el mapa de cada uno (actualizado, plano base o ninguno). Imprime o
// descarga todos sus mapas en un PDF y pasa sus barrios a otra persona.
export default function MapasPorTecnico({ apiFetch, planos = [], versiones = [], mapaDeBarrio, puedeEditar = false }) {
  const [reparto, setReparto] = useState(null);
  const [personal, setPersonal] = useState([]);
  const [error, setError] = useState("");
  const [tecnico, setTecnico] = useState(() => window.localStorage.getItem(TECNICO_KEY) || "");
  const [ocupado, setOcupado] = useState("");
  const [avance, setAvance] = useState(null);
  const [traspaso, setTraspaso] = useState(false);

  const cargar = useCallback(async () => {
    setError("");
    try {
      const [datos, gente] = await Promise.all([
        apiFetch("/entregas/reparto").then(leerJson),
        apiFetch("/entregas/personal").then(leerJson).catch(() => [])
      ]);
      setReparto(Array.isArray(datos.barrios) ? datos.barrios : []);
      setPersonal(Array.isArray(gente) ? gente : gente.items || []);
    } catch (problema) {
      setError(problema.message || "No se pudo cargar el reparto de barrios.");
    }
  }, [apiFetch]);
  useEffect(() => { cargar(); }, [cargar]);

  const tecnicos = useMemo(() => tecnicosDelReparto({ reparto: reparto || [], personal, planos, versiones }).map((item) => {
    const suyos = mapasDelTecnico({ reparto: reparto || [], planos, versiones, responsableId: item.id });
    const fuentes = { actualizado: 0, base: 0, sin_plano: 0 };
    suyos.forEach((mapa) => { fuentes[mapa.fuente] += 1; });
    return { ...item, fuentes };
  }), [reparto, personal, planos, versiones]);
  // Si no hay uno guardado (o ya no tiene barrios), se abre el primero: nunca un panel vacío.
  const elegido = tecnicos.find((item) => String(item.id) === String(tecnico)) || tecnicos[0] || null;
  const mapas = useMemo(() => (elegido ? mapasDelTecnico({ reparto: reparto || [], planos, versiones, responsableId: elegido.id }) : []), [elegido, reparto, planos, versiones]);
  const sinPlano = mapas.filter((mapa) => mapa.fuente === "sin_plano").length;
  const totalClaves = mapas.reduce((suma, mapa) => suma + Number(mapa.claves || 0), 0) || 1;

  const elegir = (id) => {
    setTecnico(String(id));
    try { window.localStorage.setItem(TECNICO_KEY, String(id)); } catch { /* sin almacenamiento */ }
  };

  const generar = async (accion) => {
    if (!elegido || ocupado) return;
    setOcupado(accion);
    setAvance({ hechos: 0, total: mapas.length - sinPlano });
    try {
      const { armarMapasTecnicoPdf } = await import("./mapasTecnicoPdf.js");
      const resultado = await armarMapasTecnicoPdf({
        tecnico: elegido.nombre,
        mapas,
        cargar: (mapa) => mapaDeBarrio(mapa.plano, mapa.version),
        onAvance: (hechos, total) => setAvance({ hechos, total })
      });
      const nombre = nombreArchivo(elegido.nombre);
      if (accion === "imprimir") await imprimirBlob(resultado.blob, nombre);
      else descargar(resultado.blob, nombre);
      const fallidos = mapas.length - sinPlano - resultado.impresos;
      if (fallidos > 0) toast.warning(`${plural(fallidos, "mapa no se pudo cargar", "mapas no se pudieron cargar")}; en la portada dice cuáles.`);
      else toast.success(`${plural(resultado.impresos, "mapa", "mapas")} de ${elegido.nombre} (${plural(resultado.hojas, "hoja", "hojas")}).`);
    } catch (problema) {
      toast.error(problema.message || "No se pudieron armar los mapas.");
    } finally {
      setOcupado("");
      setAvance(null);
    }
  };

  const aplicarTraspaso = async (asignaciones, origen) => {
    const respuesta = await apiFetch("/entregas/reparto/lote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asignaciones, origen })
    });
    await leerJson(respuesta);
    await cargar();
  };

  if (error) {
    return <section className="planos-tecnico"><p className="planos-tecnico-error" role="alert">{error} <button type="button" onClick={cargar}>Reintentar</button></p></section>;
  }
  if (!reparto) return <section className="planos-tecnico"><p className="planos-tecnico-vacio">Cargando el reparto de barrios…</p></section>;

  return (
    <section className="planos-tecnico">
      <nav className="planos-tecnico-lista" aria-label="Técnicos del reparto">
        <h3>Técnicos</h3>
        {tecnicos.length ? tecnicos.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === elegido?.id} onClick={() => elegir(item.id)}>
            <strong>{item.nombre}</strong>
            <span className="planos-tecnico-mini" aria-hidden="true">
              {["actualizado", "base", "sin_plano"].filter((fuente) => item.fuentes[fuente]).map((fuente) => <i key={fuente} className={`is-${fuente}`} style={{ flexGrow: item.fuentes[fuente] }} />)}
            </span>
            <span>{plural(item.barrios, "barrio", "barrios")} · {numero(item.claves)} claves{item.fuentes.sin_plano ? <em> · {numero(item.fuentes.sin_plano)} sin plano</em> : null}</span>
          </button>
        )) : <p className="planos-tecnico-vacio">Nadie tiene barrios en el reparto de entregas.</p>}
      </nav>

      <div className="planos-tecnico-detalle">
        {elegido ? <>
          <header>
            <div>
              <h3>{elegido.nombre}</h3>
              <p>{plural(elegido.barrios, "barrio", "barrios")} · {numero(elegido.claves)} claves · {plural(elegido.con_mapa, "mapa para imprimir", "mapas para imprimir")}, en su orden de ruta del reparto de entregas.</p>
            </div>
            <div className="planos-tecnico-acciones">
              <button type="button" className="planos-primary-action" onClick={() => generar("imprimir")} disabled={Boolean(ocupado) || !elegido.con_mapa}>
                <Icon name="print" />{ocupado === "imprimir" ? "Preparando…" : "Imprimir mapas"}
              </button>
              <button type="button" onClick={() => generar("pdf")} disabled={Boolean(ocupado) || !elegido.con_mapa}>
                <Icon name="download" />{ocupado === "pdf" ? "Preparando…" : "PDF"}
              </button>
              {puedeEditar ? <button type="button" onClick={() => setTraspaso(true)} disabled={Boolean(ocupado)}>
                <Icon name="users" />Pasar barrios…
              </button> : null}
            </div>
          </header>
          <figure className="planos-tecnico-ruta">
            <figcaption>Su ruta, por claves de cada barrio</figcaption>
            <ol>
              {mapas.map((mapa, indice) => (
                <li key={mapa.codigo} className={`is-${mapa.fuente}`} style={{ flexGrow: Number(mapa.claves || 0) / totalClaves * 100 || 1 }} title={`${mapa.orden_ruta || "Sin orden"} · ${mapa.nombre} · ${numero(mapa.claves)} claves · ${FUENTE_MAPA[mapa.fuente]}`}>
                  <b>{mapa.orden_ruta || "—"}</b><span>{mapa.nombre}</span>
                  {avance && mapa.fuente !== "sin_plano" ? <i className={mapas.slice(0, indice).filter((otro) => otro.fuente !== "sin_plano").length < avance.hechos ? "is-listo" : ""} /> : null}
                </li>
              ))}
            </ol>
            <div className="planos-tecnico-leyenda" aria-hidden="true">
              <span className="is-actualizado">Mapa actualizado</span><span className="is-base">Plano base</span><span className="is-sin_plano">Sin plano</span>
            </div>
          </figure>
          {avance ? <p className="planos-tecnico-avance" role="status">Cargando mapas: {numero(avance.hechos)} de {numero(avance.total)}…</p> : null}
          {sinPlano ? <p className="planos-tecnico-aviso"><Icon name="warning" />{plural(sinPlano, "barrio no tiene", "barrios no tienen")} plano en Planos y croquis: aparecen en la portada sin mapa. Se agregan en la pestaña Barrios.</p> : null}
          <table className="planos-tecnico-tabla">
            <thead><tr><th className="is-num">Ruta</th><th>Código</th><th>Barrio</th><th className="is-num">Claves</th><th>Mapa que se imprime</th></tr></thead>
            <tbody>
              {mapas.map((mapa) => (
                <tr key={mapa.codigo}>
                  <td className="is-num">{mapa.orden_ruta || "—"}</td>
                  <td className="is-codigo">{mapa.codigo}</td>
                  <td><strong>{mapa.nombre}</strong></td>
                  <td className="is-num">{numero(mapa.claves)}</td>
                  <td className={`is-fuente is-${mapa.fuente}`}><i aria-hidden="true" />
                    {mapa.fuente === "actualizado" ? `${FUENTE_MAPA.actualizado} · versión ${mapa.version.numero_version}` : FUENTE_MAPA[mapa.fuente]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </> : <p className="planos-tecnico-vacio">Elige un técnico para ver sus barrios y sus mapas.</p>}
      </div>

      {traspaso ? (
        <TraspasoBarrios
          barrios={reparto}
          personal={personal}
          origenInicial={elegido?.id || ""}
          onAplicar={aplicarTraspaso}
          onClose={() => setTraspaso(false)}
          notify={(mensaje) => toast.success(mensaje)}
        />
      ) : null}
    </section>
  );
}
