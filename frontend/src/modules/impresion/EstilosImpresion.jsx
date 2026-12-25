// Sistema › Impresión, en tres columnas: qué se cambia, sus opciones y cómo queda la hoja
// (con los cambios sin guardar). Todas las opciones van igual: rótulo arriba y control debajo.
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/Icon";
import HojaEnPantalla from "./HojaEnPantalla";
import HojaConstancia from "../constancias/HojaConstancia";
import { FIRMA, hoyHonduras } from "../constancias/constanciaTexto";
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

const GENERALES = ["logo", "fondo", "papel", "confidencial"];

function Opcion({ titulo, ayuda, como: Etiqueta = "label", children }) {
  return <Etiqueta className="ei-opcion"><span className="ei-rotulo">{titulo}</span>{children}{ayuda ? <small>{ayuda}</small> : null}</Etiqueta>;
}

function Imagen({ titulo, ayuda, valor, original, cambiar, avisar, bloqueado }) {
  const elegir = async (evento) => {
    const [archivo] = evento.target.files; evento.target.value = "";
    if (archivo) try { cambiar(await reducir(archivo)); } catch (error) { avisar(error.message); }
  };
  return (
    <Opcion titulo={titulo} ayuda={ayuda} como="div">
      <div className="ei-imagen">
        <span className="ei-muestra">{valor || original ? <img src={valor || original} alt="" /> : null}</span>
        <label className={`ei-boton${bloqueado ? " is-apagado" : ""}`}><input type="file" accept="image/png,image/jpeg" aria-label={`Cambiar ${titulo.toLowerCase()}`} disabled={bloqueado} onChange={elegir} />Cambiar</label>
        {valor ? <button type="button" className="ei-enlace" disabled={bloqueado} onClick={() => cambiar("")}>Quitar</button> : null}
      </div>
    </Opcion>
  );
}

export default function EstilosImpresion({ apiFetch, soloLectura = false, notify }) {
  const [guardado, setGuardado] = useState(null), [borrador, setBorrador] = useState({}), [error, setError] = useState("");
  const [parte, setParte] = useState("general"), [guardando, setGuardando] = useState(false), [logoOriginal, setLogoOriginal] = useState("");
  const { salir, ocupado } = useSalida(notify);

  const cargar = () => {
    setError("");
    apiFetch("/impresion/ajustes").then(async (respuesta) => {
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) throw new Error(cuerpo.message);
      setGuardado(cuerpo.ajustes); setBorrador(cuerpo.ajustes);
    }).catch((fallo) => setError(fallo.message || "No se pudieron leer los ajustes de impresión."));
  };
  useEffect(() => { cargar(); import("../../assets/logo-impresion.png").then((m) => setLogoOriginal(m.default)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const clave = AREAS[parte] ? parte : "administracion";
  const listo = useMemo(() => limpiar(borrador), [borrador]);
  const cambiado = guardado && JSON.stringify(listo) !== JSON.stringify(limpiar(guardado));
  const area = areaCon(clave, listo, LETRAS), muestra = useMemo(() => hojaDeMuestra(clave), [clave]);
  const firma = { ...FIRMA, ...borrador.firma }, sinFirma = Object.values(firma).some((valor) => valor.trim().length < 3);
  const general = (cambio) => setBorrador((actual) => ({ ...actual, ...cambio }));
  const propio = (cambio) => setBorrador((actual) => ({ ...actual, areas: { ...actual.areas, [clave]: { ...actual.areas?.[clave], ...cambio } } }));
  const color = borrador.areas?.[clave]?.acento || AREAS[clave].acento;
  // Solo devuelve al original la parte que se está viendo.
  const conCambios = parte === "general" ? GENERALES.some((campo) => listo[campo]) : Boolean(listo.areas?.[parte]);
  const original = () => (parte === "general" ? general(Object.fromEntries(GENERALES.map((campo) => [campo, ""]))) : general({ areas: { ...borrador.areas, [parte]: {} } }));

  const guardar = async () => {
    setGuardando(true);
    try {
      const respuesta = await apiFetch("/impresion/ajustes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...listo, firma: listo.firma || null }) });
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) throw new Error(cuerpo.message || "No se pudieron guardar los cambios.");
      setGuardado(cuerpo.ajustes); setBorrador(cuerpo.ajustes); fijarAjustes(cuerpo.ajustes);
      notify?.("Cambios guardados. Las hojas nuevas ya salen así.");
    } catch (fallo) { notify?.(fallo.message); } finally { setGuardando(false); }
  };

  if (error) return <main className="ei"><p className="ei-aviso" role="alert">{error}<button type="button" className="ei-boton" onClick={cargar}>Volver a intentarlo</button></p></main>;
  if (!guardado) return <main className="ei"><p className="ei-aviso">Cargando…</p></main>;

  const ir = (id, nombre, acento) => <button key={id} type="button" aria-current={id === parte ? "true" : undefined} onClick={() => setParte(id)}>{acento ? <i style={{ background: acento }} /> : null}{nombre}</button>;
  const estado = soloLectura ? "Estás probando otro perfil: solo puedes mirar." : sinFirma ? "Falta el nombre o el cargo de quien firma." : cambiado ? "Hay cambios sin guardar." : "";
  const titulo = parte === "general" ? "Todas las hojas" : parte === "firma" ? "Quién firma las constancias" : AREAS[parte].nombre;
  return (
    <main className="ei">
      <header className="ei-cabeza">
        <h1>Impresión</h1>
        <p role="status">{estado}</p>
        <button type="button" className="ei-boton is-principal" disabled={soloLectura || !cambiado || sinFirma || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Guardar cambios"}</button>
      </header>
      <div className="ei-mesa">
        <nav className="ei-partes" aria-label="Qué se cambia">
          {ir("general", "Todas las hojas")}
          <span>Departamentos</span>
          {Object.values(AREAS).map(({ clave: id, nombre }) => ir(id, nombre, areaCon(id, listo, LETRAS).acento))}
          <span>Constancias</span>
          {ir("firma", "Quién firma")}
        </nav>

        <section className="ei-opciones" aria-labelledby="ei-titulo">
          <h2 id="ei-titulo">{titulo}</h2>
          {parte === "general" ? <>
            <Imagen titulo="Logo" ayuda="Va arriba de cada hoja." valor={borrador.logo} original={logoOriginal} cambiar={(logo) => general({ logo })} avisar={notify} bloqueado={soloLectura} />
            <Imagen titulo="Fondo" ayuda="La imagen tenue detrás del texto. Si no pones una, se usa el logo." valor={borrador.fondo} original={borrador.logo || logoOriginal} cambiar={(fondo) => general({ fondo })} avisar={notify} bloqueado={soloLectura} />
            <Opcion titulo="Papel de siempre"><select value={borrador.papel || "carta"} disabled={soloLectura} onChange={(e) => general({ papel: e.target.value })}>{Object.entries(PAPELES).map(([id, { nombre, medida }]) => <option key={id} value={id}>{nombre} ({medida})</option>)}</select></Opcion>
            <Opcion titulo="Sello «Confidencial»" ayuda="Comercialización nunca lo lleva: sus hojas se entregan al abonado."><select value={borrador.confidencial === "todas" ? "todas" : ""} disabled={soloLectura} onChange={(e) => general({ confidencial: e.target.value })}><option value="">Solo donde hace falta</option><option value="todas">En todas las hojas</option></select></Opcion>
          </> : parte === "firma" ? <>
            <Opcion titulo="Nombre"><input type="text" value={firma.nombre} maxLength={60} autoComplete="off" disabled={soloLectura} onChange={(e) => general({ firma: { ...firma, nombre: e.target.value } })} /></Opcion>
            <Opcion titulo="Cargo" ayuda="Si reimprimes una constancia vieja, sale quien firma hoy."><input type="text" value={firma.cargo} maxLength={60} autoComplete="off" disabled={soloLectura} onChange={(e) => general({ firma: { ...firma, cargo: e.target.value } })} /></Opcion>
          </> : <>
            <Opcion titulo="Color" ayuda={legible(color) !== color ? "Se oscurece un poco para que se lea en papel." : ""}><input type="color" value={color} disabled={soloLectura} onChange={(e) => propio({ acento: e.target.value })} /></Opcion>
            <Opcion titulo="Letra de los títulos"><select value={area.titulos} disabled={soloLectura} onChange={(e) => propio({ titulos: e.target.value })}>{Object.entries(LETRAS).map(([id, { nombre }]) => <option key={id} value={id}>{nombre}</option>)}</select></Opcion>
            <Opcion titulo="Letra del texto"><select value={area.letra} disabled={soloLectura} onChange={(e) => propio({ letra: e.target.value })}>{Object.entries(LETRAS).filter(([, { texto }]) => texto).map(([id, { nombre }]) => <option key={id} value={id}>{nombre}</option>)}</select></Opcion>
            <fieldset className="ei-opcion ei-dibujos" disabled={soloLectura}><legend className="ei-rotulo">Dibujo</legend>
              {Object.entries(DIBUJOS).map(([id, nombre]) => <label key={id}><input type="radio" name="ei-dibujo" checked={area.dibujo === id} onChange={() => propio({ dibujo: id })} />
                <span className="ei-dibujo" dangerouslySetInnerHTML={{ __html: dibujoSvg(id, area.acento) }} />{nombre}</label>)}
            </fieldset>
            <Opcion titulo="Fondo detrás del texto"><select value={area.marca ? "si" : "no"} disabled={soloLectura} onChange={(e) => propio({ marca: e.target.value === "si" })}><option value="no">Sin fondo</option><option value="si">Con fondo</option></select></Opcion>
            {area.marca ? <Opcion titulo="Fuerza del fondo"><input type="range" min="0.03" max="0.2" step="0.01" value={area.fuerza || 0.06} disabled={soloLectura} onChange={(e) => propio({ fuerza: Number(e.target.value) })} /></Opcion> : null}
          </>}
          {parte !== "firma" && conCambios && !soloLectura ? <button type="button" className="ei-enlace" onClick={original}>Volver al diseño original</button> : null}
        </section>

        <section className="ei-vista" aria-label="Así queda la hoja">
          <header><h2>Así queda</h2>{parte === "firma" ? null : <button type="button" className="ei-enlace" disabled={Boolean(ocupado) || cambiado} title={cambiado ? "Guarda los cambios para ver la hoja en papel" : ""} onClick={() => salir("imprimir", () => muestra)}><Icon name="print" />Ver en papel</button>}</header>
          {parte === "firma"
            ? <div className="cst ei-constancia"><HojaConstancia firma={firma} datos={{ clave: "99-01-02", nombre: "María de Ejemplo", barrio: "Barrio de ejemplo", tipo: "PERMISO", fecha: hoyHonduras() }} /></div>
            : <div className="ei-papel"><HojaEnPantalla encajar key={clave} doc={muestra} ajustes={listo} /></div>}
        </section>
      </div>
    </main>
  );
}
