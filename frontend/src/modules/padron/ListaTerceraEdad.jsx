import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { formatDateTime } from "../../utils/datesAndBusiness";

const numero = (valor) => Number(valor || 0).toLocaleString("es-HN");
const fecha = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "long", year: "numeric" }) : "Sin fecha");

// Abonados de tercera edad (Excel del SIACH). Al elegir el archivo se ve qué cambia; nada se
// guarda hasta "Reemplazar lista". Comercialización ve el sello en Buscar clave.
export default function ListaTerceraEdad({ apiFetch }) {
  const [lista, mostrar] = useState(null);
  const [archivo, elegir] = useState(null);
  const [cambios, revisar] = useState(null);
  const [ocupado, ocupar] = useState("");
  const [mensaje, avisar] = useState(null);
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;

  const consultar = async (opciones) => {
    const respuesta = await pedir.current("/claves/tercera-edad", opciones);
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos.message || "No se pudo completar. Intenta de nuevo.");
    return datos;
  };
  useEffect(() => {
    let vigente = true;
    consultar().then((datos) => vigente && mostrar(datos)).catch((error) => vigente && avisar({ error: true, texto: error.message }));
    return () => { vigente = false; };
  }, []);

  const enviar = async (file, aplicar) => {
    ocupar(aplicar ? "guardar" : "revisar");
    avisar(null);
    try {
      const cuerpo = new FormData();
      if (aplicar) cuerpo.append("aplicar", "1");
      cuerpo.append("lista", file);
      const datos = await consultar({ method: "POST", body: cuerpo });
      if (!aplicar) { elegir(file); revisar(datos.cambios); return; }
      mostrar(datos.lista);
      elegir(null);
      revisar(null);
      avisar({ texto: `Lista guardada: ${numero(datos.lista.total)} abonados con sello en Buscar clave.` });
    } catch (error) {
      if (!aplicar) { elegir(null); revisar(null); }
      avisar({ error: true, texto: error.message });
    } finally { ocupar(""); }
  };

  const anterior = cambios?.corte && cambios.corte_vigente && cambios.corte < cambios.corte_vigente;
  return (
    <section className="lookup-card padron-master-console" aria-labelledby="padron-tercera-edad">
      <header className="padron-cabeza">
        <div>
          <h2 id="padron-tercera-edad"><Icon name="users" className="title-icon" />Abonados de tercera edad</h2>
          <p>Comercialización ve el sello «Tercera edad» en Buscar clave.</p>
        </div>
      </header>

      {lista?.total ? (
        <div className="padron-datos">
          <dl>
            <div><dt>Abonados en la lista</dt><dd>{numero(lista.total)}</dd></div>
            <div><dt>Lista del SIACH al</dt><dd>{fecha(lista.corte)}</dd></div>
            <div><dt>Cargada</dt><dd>{formatDateTime(lista.actualizado)}{lista.por ? ` · ${lista.por}` : ""}</dd></div>
          </dl>
        </div>
      ) : lista ? <p className="helper-text">Todavía no hay una lista cargada.</p> : null}

      <div className="padron-carga">
        <label className="padron-upload-drop">
          <Icon name="records" />
          <strong>{ocupado === "revisar" ? "Revisando el Excel..." : archivo ? archivo.name : "Seleccionar archivo Excel"}</strong>
          <input type="file" accept=".xls,.xlsx" disabled={Boolean(ocupado)}
            onChange={(event) => { const [file] = event.target.files; event.target.value = ""; if (file) enviar(file, false); }} />
        </label>
        {cambios ? (
          <div className="padron-datos" role="status">
            <dl>
              <div><dt>Abonados en el Excel</dt><dd>{numero(cambios.total)}</dd></div>
              <div><dt>Entran</dt><dd>{numero(cambios.entran)}</dd></div>
              <div><dt>Salen</dt><dd>{numero(cambios.salen)}</dd></div>
              <div><dt>Fecha de la lista</dt><dd>{fecha(cambios.corte)}</dd></div>
            </dl>
            {anterior ? <p className="padron-aviso-lista">Este Excel es más viejo que la lista cargada, que es del {fecha(cambios.corte_vigente)}.</p> : null}
            {cambios.sin_padron ? <p className="padron-aviso-lista">{numero(cambios.sin_padron)} no {cambios.sin_padron === 1 ? "está" : "están"} en el padrón activo: {cambios.ejemplos_sin_padron.join(", ")}{cambios.sin_padron > cambios.ejemplos_sin_padron.length ? "…" : ""}</p> : null}
            {cambios.sin_numero ? <p className="padron-aviso-lista">{numero(cambios.sin_numero)} {cambios.sin_numero === 1 ? "fila no trae" : "filas no traen"} un número de abonado válido y no se {cambios.sin_numero === 1 ? "guardará" : "guardarán"}.</p> : null}
          </div>
        ) : <p className="helper-text">Verás qué cambia antes de guardar. Solo se guardan el número de abonado y la fecha de la lista.</p>}
        {cambios ? (
          <div className="padron-acciones">
            <button type="button" disabled={Boolean(ocupado)} onClick={() => enviar(archivo, true)}><Icon name="refresh" />{ocupado === "guardar" ? "Guardando..." : lista?.total ? "Reemplazar lista" : "Guardar lista"}</button>
            <button type="button" className="button-secondary" disabled={Boolean(ocupado)} onClick={() => { elegir(null); revisar(null); }}>Cancelar</button>
          </div>
        ) : null}
        {mensaje ? <p className={mensaje.error ? "padron-aviso-lista is-error" : "helper-text"} role={mensaje.error ? "alert" : "status"}>{mensaje.texto}</p> : null}
      </div>
    </section>
  );
}
