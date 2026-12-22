import { useState } from "react";
import { Icon } from "../../../components/Icon";
import { formatDateTime } from "../utils/inspeccionesFormatters";
import { GEOLOCATION_FALLBACK_OPTIONS, GEOLOCATION_OPTIONS, getCurrentPosition, isLocalSecureHost } from "../../../utils/geolocation";
import { ayudaGpsInspeccion, coordenadasDeTexto } from "../utils/inspeccionGps";

const TIPOS_PUNTO = [
  ["inicio", "Inicio / punto de inspección"],
  ["observado", "Punto observado"],
  ["derivacion", "Derivación o conexión adicional"],
  ["cierre", "Punto de cierre"]
];

// En iPhone la lectura de alta precisión falla seguido bajo techo (código 2) o tarda
// más de la cuenta (código 3); entonces se pide una lectura normal, que iOS sí entrega.
const leerUbicacion = async () => {
  try {
    return await getCurrentPosition(GEOLOCATION_OPTIONS);
  } catch (error) {
    if (error?.code !== 2 && error?.code !== 3) throw error;
    return getCurrentPosition(GEOLOCATION_FALLBACK_OPTIONS);
  }
};

export default function InspeccionGpsPanel({ api, inspeccionId, puntos = [], readOnly, onRegistered, notify }) {
  const [tipoPunto, setTipoPunto] = useState(TIPOS_PUNTO[0][0]);
  const [descripcion, setDescripcion] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [ayuda, setAyuda] = useState("");
  const [manual, setManual] = useState(false);
  const [coordenadas, setCoordenadas] = useState("");

  const registrar = async ({ latitude, longitude, accuracy }) => {
    await api.addGps(inspeccionId, { latitude, longitude, accuracy_meters: accuracy, tipo_punto: tipoPunto, descripcion });
    setDescripcion("");
    setCoordenadas("");
    setAyuda("");
    setManual(false);
    notify("Punto GPS registrado.");
    onRegistered();
  };

  const marcarPunto = async () => {
    if (!navigator.geolocation || (!window.isSecureContext && !isLocalSecureHost())) {
      setAyuda(ayudaGpsInspeccion(null, { disponible: false }));
      setManual(true);
      return;
    }
    setCapturing(true);
    setAyuda("");
    let position;
    try {
      position = await leerUbicacion();
    } catch (error) {
      setAyuda(ayudaGpsInspeccion(error));
      setManual(true);
      setCapturing(false);
      return;
    }
    try {
      await registrar({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy });
    } catch (error) {
      notify(error.message);
    } finally {
      setCapturing(false);
    }
  };

  const guardarManual = async () => {
    const punto = coordenadasDeTexto(coordenadas);
    if (!punto) {
      notify("Escribe latitud y longitud separadas por coma, por ejemplo 13.3012, -87.1934.");
      return;
    }
    setCapturing(true);
    try {
      await registrar({ ...punto, accuracy: null });
    } catch (error) {
      notify(error.message);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="insd-gps">
      {puntos.length ? (
        <ul>
          {puntos.map((punto) => (
            <li key={punto.id}>
              <b>{TIPOS_PUNTO.find(([key]) => key === punto.tipo_punto)?.[1] || punto.tipo_punto}</b>
              <span>{punto.usuario_nombre || "—"} · {formatDateTime(punto.created_at)} · {punto.accuracy_meters ? `±${Math.round(punto.accuracy_meters)} m` : "escrito a mano"}</span>
              {punto.descripcion ? <span>{punto.descripcion}</span> : null}
            </li>
          ))}
        </ul>
      ) : readOnly ? <p className="insd-vacio">Sin puntos GPS registrados.</p> : null}
      {!readOnly ? (
        <>
          <button type="button" className="insd-marcar" onClick={marcarPunto} disabled={capturing}>
            <Icon name="map" />
            {capturing ? "Buscando tu ubicación…" : puntos.length ? "Marcar otro punto" : "Marcar dónde estoy"}
          </button>
          {ayuda ? <p className="ins-gps-ayuda" role="alert">{ayuda}</p> : null}
          {manual ? (
            <div className="insd-fila">
              <input
                inputMode="decimal"
                autoComplete="off"
                aria-label="Coordenadas del punto (latitud, longitud)"
                placeholder="13.3012, -87.1934"
                value={coordenadas}
                onChange={(event) => setCoordenadas(event.target.value)}
              />
              <button type="button" className="cl-secondary" onClick={guardarManual} disabled={capturing || !coordenadas.trim()}>Guardar</button>
            </div>
          ) : null}
          <details className="insd-gps-mas">
            <summary>Elegir tipo de punto o agregar una nota</summary>
            <div>
              <select aria-label="Tipo de punto" value={tipoPunto} onChange={(event) => setTipoPunto(event.target.value)}>
                {TIPOS_PUNTO.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
              <input aria-label="Nota del punto" placeholder="Nota (opcional)" value={descripcion} onChange={(event) => setDescripcion(event.target.value)} />
            </div>
          </details>
        </>
      ) : null}
    </div>
  );
}
