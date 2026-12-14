import { useEffect, useRef } from "react";
import AbonadosBarrio from "../modules/requests/tabs/AbonadosBarrio";
import FichasConsulta from "../modules/requests/tabs/FichasConsulta";
import "../modules/requests/requests.css";

export default function DetalleBusqueda({ detalle, model, cerrar }) {
  const dialogo = useRef(null);
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    el.showModal();
    return () => el.close();
  }, []);
  if (detalle.documento) return <dialog className="pq-workspace bg-documento" ref={dialogo}
    aria-label={"Documento del abonado " + detalle.id} onCancel={cerrar}>
    <strong>Abonado {detalle.id}</strong>
    <FichasConsulta ids={[detalle.id]} documento apiFetch={model.apiFetch} cerrar={cerrar} />
  </dialog>;
  if (detalle.barrio) return <AbonadosBarrio barrio={detalle.barrio}
    model={{ apiFetch: model.apiFetch, serviceReport: model.padronServiceReport, notify: model.showAlert }}
    onClose={cerrar} />;
  return <div className="pq-workspace busqueda-detalle">
    <FichasConsulta ids={[detalle.id]} individual apiFetch={model.apiFetch} cerrar={cerrar} />
  </div>;
}
