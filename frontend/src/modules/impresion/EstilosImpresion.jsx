// Sistema › Estilos de impresión: logo, fondo, papel y, por departamento, color, dibujo y letras.
// Lo que se ve a la derecha es una hoja de ejemplo con los cambios sin guardar.
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import HojaEnPantalla from "./HojaEnPantalla";
import { FIRMA } from "../constancias/constanciaTexto";
import { areaCon, fijarAjustes } from "./ajustes";
import { AREAS, legible } from "./areas";
import { DIBUJOS, dibujoSvg } from "./dibujos";
import { hojaDeMuestra } from "./hojaDeMuestra";
import { LETRAS } from "./letras";
import { PAPELES } from "./papeles";
import { useSalida } from "./useSalida";
import "./estilosImpresion.css";

const LADO = 480, MAXIMO = 380000;
// La imagen se reduce aquí: así ninguna hoja se vuelve pesada por un logo de cámara.
const reducir = (archivo) => new Promise((listo, falla) => {
  const url = URL.createObjectURL(archivo), imagen = new Image();
  imagen.onload = () => {
    const escala = Math.min(1, LADO / Math.max(imagen.naturalWidth, imagen.naturalHeight));
    const lienzo = Object.assign(document.createElement("canvas"), { width: LADO, height: LADO }), w = imagen.naturalWidth * escala, h = imagen.naturalHeight * escala;
    // Cuadrada y con aire a los lados: el logo ocupa un cuadro en todas las hojas y no se estira.
    const lado = Math.max(w, h); lienzo.width = lado; lienzo.height = lado;
    lienzo.getContext("2d").drawImage(imagen, (lado - w) / 2, (lado - h) / 2, w, h);
    URL.revokeObjectURL(url);
    const datos = lienzo.toDataURL("image/png");
    if (datos.length > MAXIMO) falla(new Error("La imagen tiene demasiado detalle. Usa un logo de colores planos o una imagen más pequeña.")); else listo(datos);
  };
  imagen.onerror = () => { URL.revokeObjectURL(url); falla(new Error("Ese archivo no se pudo abrir. Usa una imagen PNG o JPG.")); };
  imagen.src = url;
});

const limpiar = (ajustes) => {
  const firma = ajustes.firma && (ajustes.firma.nombre !== FIRMA.nombre || ajustes.firma.cargo !== FIRMA.cargo) ? { nombre: ajustes.firma.nombre, cargo: ajustes.firma.cargo } : "";
  const areas = Object.fromEntries(Object.entries(ajustes.areas || {}).map(([clave, cambio]) => [clave, Object.fromEntries(Object.entries(cambio).filter(([campo, valor]) => valor !== undefined && valor !== AREAS[clave][campo]))]).filter(([, cambio]) => Object.keys(cambio).length));
  return Object.fromEntries(Object.entries({ logo: ajustes.logo, fondo: ajustes.fondo, papel: ajustes.papel === "carta" ? "" : ajustes.papel, confidencial: ajustes.confidencial, firma, areas: Object.keys(areas).length ? areas : "" }).filter(([, valor]) => valor));
};

function Imagen({ titulo, ayuda, valor, original, cambiar, avisar, bloqueado }) {
  const elegir = async (evento) => {
    const [archivo] = evento.target.files; evento.target.value = "";
    if (archivo) try { cambiar(await reducir(archivo)); } catch (error) { avisar(error.message); }
  };
  return (
    <div className="ei-imagen">
      <span className="ei-muestra">{valor || original ? <img src={valor || original} alt="" /> : null}</span>
      <div><strong>{titulo}</strong><small>{ayuda}</small>
        <p><label className={bloqueado ? "is-apagado" : ""}><input type="file" accept="image/png,image/jpeg" disabled={bloqueado} onChange={elegir} />Cambiar</label>
          {valor ? <button type="button" disabled={bloqueado} onClick={() => cambiar("")}>Volver al original</button> : null}</p></div>
    </div>
  );
}

export default function EstilosImpresion({ apiFetch, soloLectura = false, notify }) {
  const [guardado, setGuardado] = useState(null), [borrador, setBorrador] = useState({}), [error, setError] = useState("");
  const [clave, setClave] = useState("administracion"), [guardando, setGuardando] = useState(false), [logoOriginal, setLogoOriginal] = useState("");
  const { salir, ocupado } = useSalida(notify);

  const cargar = () => {
    setError("");
    apiFetch("/impresion/ajustes").then(async (respuesta) => {
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) throw new Error(cuerpo.message);
      setGuardado(cuerpo.ajustes); setBorrador(cuerpo.ajustes);
    }).catch((fallo) => setError(fallo.message || "No se pudieron leer los estilos."));
  };
  useEffect(() => { cargar(); import("../../assets/logo-impresion.png").then((m) => setLogoOriginal(m.default)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const listo = useMemo(() => limpiar(borrador), [borrador]);
  const cambiado = guardado && JSON.stringify(listo) !== JSON.stringify(limpiar(guardado));
  const area = areaCon(clave, listo, LETRAS), muestra = useMemo(() => hojaDeMuestra(clave), [clave]);
  const firma = { ...FIRMA, ...borrador.firma }, sinFirma = Object.values(firma).some((valor) => valor.trim().length < 3);
  const general = (cambio) => setBorrador((actual) => ({ ...actual, ...cambio }));
  const propio = (cambio) => setBorrador((actual) => ({ ...actual, areas: { ...actual.areas, [clave]: { ...actual.areas?.[clave], ...cambio } } }));

  const guardar = async () => {
    setGuardando(true);
    try {
      const respuesta = await apiFetch("/impresion/ajustes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...listo, firma: listo.firma || null }) });
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) throw new Error(cuerpo.message || "No se pudieron guardar los estilos.");
      setGuardado(cuerpo.ajustes); setBorrador(cuerpo.ajustes); fijarAjustes(cuerpo.ajustes);
      notify?.("Cambios guardados. Las hojas nuevas ya salen así.");
    } catch (fallo) { notify?.(fallo.message); } finally { setGuardando(false); }
  };

  if (error) return <main className="ei"><p className="ei-aviso" role="alert">{error}<button type="button" onClick={cargar}>Volver a intentarlo</button></p></main>;
  if (!guardado) return <main className="ei"><p className="ei-aviso">Cargando los estilos…</p></main>;
  return (
    <main className="ei">
      <header className="ei-cabeza">
        <div><h1>Estilos de impresión</h1><p>{soloLectura ? "Estás probando otro perfil: aquí solo puedes mirar." : "Cada departamento tiene su propia hoja. Los cambios valen para todos después de guardar."}</p></div>
        <div className="ei-acciones">
          <button type="button" disabled={soloLectura || !Object.keys(listo).some((campo) => campo !== "firma")} onClick={() => setBorrador(borrador.firma ? { firma: borrador.firma } : {})}>Volver al diseño original</button>
          <button type="button" className="is-principal" disabled={soloLectura || !cambiado || sinFirma || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </header>
      <div className="ei-cuerpo">
        <div className="ei-controles">
          <section aria-labelledby="ei-todas">
            <h2 id="ei-todas">Todas las hojas</h2>
            <Imagen titulo="Logo" ayuda="Va arriba de cada hoja. PNG o JPG." valor={borrador.logo} original={logoOriginal} cambiar={(logo) => general({ logo })} avisar={notify} bloqueado={soloLectura} />
            <Imagen titulo="Fondo" ayuda="La imagen tenue detrás del texto. Si no pones una, se usa el logo." valor={borrador.fondo} original={borrador.logo || logoOriginal} cambiar={(fondo) => general({ fondo })} avisar={notify} bloqueado={soloLectura} />
            <label className="ei-campo"><span>Papel de siempre</span>
              <select value={borrador.papel || "carta"} disabled={soloLectura} onChange={(e) => general({ papel: e.target.value })}>{Object.entries(PAPELES).map(([id, { nombre, medida }]) => <option key={id} value={id}>{nombre} ({medida})</option>)}</select></label>
            <label className="ei-casilla"><input type="checkbox" checked={borrador.confidencial === "todas"} disabled={soloLectura} onChange={(e) => general({ confidencial: e.target.checked ? "todas" : "" })} />
              <span>Poner «Confidencial» en todas<small>Comercialización nunca lo lleva, porque sus hojas se entregan al abonado.</small></span></label>
          </section>
          <section aria-labelledby="ei-firma">
            <h2 id="ei-firma">Quién firma las constancias</h2>
            <label className="ei-campo is-texto"><span>Nombre</span><input type="text" value={firma.nombre} maxLength={60} autoComplete="off" disabled={soloLectura} onChange={(e) => general({ firma: { ...firma, nombre: e.target.value } })} /></label>
            <label className="ei-campo is-texto"><span>Cargo</span><input type="text" value={firma.cargo} maxLength={60} autoComplete="off" disabled={soloLectura} onChange={(e) => general({ firma: { ...firma, cargo: e.target.value } })} /></label>
            {sinFirma ? <p className="ei-falta" role="alert">Escribe el nombre y el cargo.</p> : <p className="ei-firma" aria-label="Así sale la firma"><span>{firma.nombre}</span><b>{firma.cargo}</b></p>}
          </section>
          <section aria-labelledby="ei-depto">
            <h2 id="ei-depto">Por departamento</h2>
            <div className="ei-deptos" role="group" aria-label="Departamento">
              {Object.values(AREAS).map(({ clave: id, nombre }) => <button key={id} type="button" aria-pressed={id === clave} onClick={() => setClave(id)}><i style={{ background: areaCon(id, listo, LETRAS).acento }} />{nombre}</button>)}
            </div>
            <label className="ei-campo"><span>Color</span><span className="ei-color"><input type="color" value={borrador.areas?.[clave]?.acento || AREAS[clave].acento} disabled={soloLectura} onChange={(e) => propio({ acento: e.target.value })} />
              {legible(borrador.areas?.[clave]?.acento || AREAS[clave].acento) !== (borrador.areas?.[clave]?.acento || AREAS[clave].acento) ? "Se oscurece un poco para que se lea en papel" : area.acento}</span></label>
            <fieldset className="ei-dibujos" disabled={soloLectura}><legend>Dibujo</legend>
              {Object.entries(DIBUJOS).map(([id, nombre]) => <label key={id}><input type="radio" name="ei-dibujo" checked={area.dibujo === id} onChange={() => propio({ dibujo: id })} />
                <span className="ei-dibujo" dangerouslySetInnerHTML={{ __html: dibujoSvg(id, area.acento) }} />{nombre}</label>)}
            </fieldset>
            <label className="ei-campo"><span>Letra de los títulos</span><select value={area.titulos} disabled={soloLectura} onChange={(e) => propio({ titulos: e.target.value })}>{Object.entries(LETRAS).map(([id, { nombre }]) => <option key={id} value={id}>{nombre}</option>)}</select></label>
            <label className="ei-campo"><span>Letra del texto</span><select value={area.letra} disabled={soloLectura} onChange={(e) => propio({ letra: e.target.value })}>{Object.entries(LETRAS).filter(([, { texto }]) => texto).map(([id, { nombre }]) => <option key={id} value={id}>{nombre}</option>)}</select></label>
            <label className="ei-casilla"><input type="checkbox" checked={area.marca} disabled={soloLectura} onChange={(e) => propio({ marca: e.target.checked })} /><span>Mostrar el fondo</span></label>
            {area.marca ? <label className="ei-campo"><span>Fuerza del fondo</span><input type="range" min="0.03" max="0.2" step="0.01" value={area.fuerza || 0.06} disabled={soloLectura} onChange={(e) => propio({ fuerza: Number(e.target.value) })} /></label> : null}
          </section>
        </div>
        <section className="ei-hoja" aria-label="Hoja de ejemplo">
          <header><h2>Así sale una hoja de {AREAS[clave].nombre}</h2><button type="button" disabled={Boolean(ocupado) || cambiado} title={cambiado ? "Guarda los cambios para imprimir la hoja de ejemplo" : ""} onClick={() => salir("imprimir", () => muestra)}><Icon name="print" />Ver la hoja en papel</button></header>
          <div className="ei-papel"><HojaEnPantalla encajar doc={muestra} ajustes={listo} /></div>
        </section>
      </div>
    </main>
  );
}
