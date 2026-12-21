import { useEffect, useRef, useState } from "react";
import { Printer, Download, MessageCircle, X, ChevronRight } from "lucide-react";
import { dia, fechaVigente, analizar } from "../cartera";
import { L, cuentas } from "./cobranzaPiezas";

export default function FichaResumen({ seleccion, datos, cerrar }) {
  const modal = useRef(null);
  const [cuenta, elegir] = useState(seleccion.cuenta);
  const [ocupado, esperar] = useState(false);
  const [mensaje, avisar] = useState("");
  const grupo = seleccion.grupo;
  const fecha = dia(fechaVigente(datos), true);
  useEffect(() => {
    const dialogo = modal.current;
    dialogo.showModal();
    return () => dialogo.close();
  }, []);

  const resumen = cuenta ? null : analizar(grupo, null);
  const titulo = cuenta ? "Ficha de cobranza" : "Cobranza por barrio";
  const nombre = cuenta ? cuenta.nombre || "Sin titular" : seleccion.nombre;
  const identificacion = cuenta ? [
    ["Abonado", cuenta.id || "Sin dato"], ["Clave catastral", cuenta.clave || "Sin dato"],
    ["Barrio", cuenta.barrio || "Sin dato"]
  ] : [["Cuentas", String(grupo.length)]];
  const saldos = [
    ["Capital", L(cuenta ? cuenta.capital : resumen.completo ? resumen.capital : null)],
    ["Intereses", L(cuenta ? cuenta.intereses : resumen.completo ? resumen.intereses : null)],
    ["Saldo actual", L(cuenta ? cuenta.saldo : resumen.total)]
  ];
  const cambios = cuenta?.abono > 0 ? [
    ["Saldo anterior · "+dia(cuenta.origen), L(cuenta.antes)],
    ["Abono estimado", L(cuenta.abono)]
  ] : [];
  async function salida(modo) {
    esperar(true);
    avisar("");
    try {
      const { fichaCobranza } = await import("../informeCobranza");
      const resultado = await fichaCobranza({ titulo, nombre, fecha:fechaVigente(datos), identificacion, saldos, cambios }, modo);
      if (resultado === "adjuntar") avisar("Se descargó la ficha. Adjuntala en WhatsApp.");
    } catch (error) { avisar(error.message); }
    finally { esperar(false); }
  }
  return <dialog className="cz-ficha" ref={modal} aria-labelledby="cz-titulo" onCancel={cerrar}
    onClick={e=>{if(e.target===modal.current) cerrar();}}>
    <article>
      <header><div><h2 id="cz-titulo">{titulo}</h2>Corte del {fecha}</div>
        <button type="button" aria-label="Cerrar ficha" onClick={cerrar}><X size={20}/></button>
      </header>
      <main>
        {grupo && cuenta && <button type="button" onClick={()=>{elegir(null);avisar("");}}>← Volver al barrio</button>}
        <small>{cuenta ? "Titular registrado" : "Barrio"}</small>
        <h3>{nombre}</h3>
        <dl>{[...identificacion,...cambios,...saldos].map(([campo,valor])=>
          <div key={campo}><dt>{campo}</dt><dd>{valor}</dd></div>)}</dl>
        {cambios.length>0 && <small>Una baja de saldo también puede ser un ajuste.</small>}
        {!cuenta && <><small>{cuentas(grupo.length)} desde L 1,000 · Elegí una cuenta</small>
          <div className="cz-vecinos">{grupo.map(f=><button type="button" key={f.indice} onClick={()=>{elegir(f);avisar("");}}>
            <span>{f.id} · {f.nombre}</span><b>{L(f.saldo)}</b><ChevronRight size={16}/>
          </button>)}</div></>}
      </main>
      <footer>{[["imprimir","Imprimir",Printer],["whatsapp","WhatsApp",MessageCircle],["pdf","PDF",Download]].map(([modo,label,Icono])=>
        <button type="button" key={modo} title={label} aria-label={label} disabled={ocupado} onClick={()=>salida(modo)}><Icono size={16} aria-hidden="true"/></button>)}
        {mensaje && <span role="status">{mensaje}</span>}
      </footer>
    </article>
  </dialog>;
}
