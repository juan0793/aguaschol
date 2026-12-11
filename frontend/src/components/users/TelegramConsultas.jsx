import { useEffect, useState } from "react";
import { FalloDeCarga } from "./piezas";
import { momentoCorto } from "./usuariosDatos";
import "./telegramConsultas.css";

const PERIODOS = [7, 14, 30];
const plural = (cantidad, uno, varios) => `${cantidad.toLocaleString("es-HN")} ${cantidad === 1 ? uno : varios}`;
const fecha = (dia, opciones) => new Intl.DateTimeFormat("es-HN", { ...opciones, timeZone: "UTC" }).format(new Date(`${dia}T00:00:00Z`));
const diaSemana = (dia) => fecha(dia, { weekday: "short" }).replace(".", "");
const diaMes = (dia) => `${Number(dia.slice(8))}/${Number(dia.slice(5, 7))}`;
const diaLargo = (dia) => fecha(dia, { weekday: "long", day: "numeric", month: "long" });

/** Consultas al bot por persona y por día. `recarga` cambia cuando se toca "Actualizar"; `persona` es el chat elegido: va primero. */
export default function TelegramConsultas({ apiFetch, recarga = 0, persona: elegida }) {
  const [periodo, setPeriodo] = useState(7);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [reintento, setReintento] = useState(0);

  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const respuesta = await apiFetch(`/users/telegram-chats/consultas?dias=${periodo}`);
        const cuerpo = await respuesta.json();
        if (!respuesta.ok) throw new Error(cuerpo.message || "No se pudieron cargar las consultas.");
        if (vigente) {
          setDatos(cuerpo);
          setError("");
        }
      } catch (fallo) {
        if (vigente) setError(fallo.message);
      }
    })();
    return () => { vigente = false; };
    // apiFetch cambia en cada redibujo de la app: no debe volver a consultar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, recarga, reintento]);

  const listo = Array.isArray(datos?.personas);
  const personas = listo ? datos.personas : [];
  const maximo = Math.max(1, ...personas.flatMap((persona) => persona.por_dia));
  const totalHoy = listo ? datos.por_dia[datos.por_dia.length - 1] : 0;
  const activosHoy = personas.filter((persona) => persona.hoy > 0).length;
  const suya = personas.find((persona) => String(persona.persona_id) === elegida?.id);
  // Al cambiar de periodo, la tabla anterior queda atenuada hasta que llegue la nueva (también si la consulta falla).
  const cambiando = listo && datos.dias.length !== periodo;
  const sinConteo = (dia) => !datos.inicio || dia < datos.inicio;

  return (
    <section className="tg-consultas" aria-labelledby="tg-consultas-titulo">
      {listo && elegida ? (
        <p className="tg-consultas-suyas">
          {elegida.grupo ? "En un grupo, cada consulta se cuenta a nombre de quien escribe."
            : suya?.total ? <><strong>{plural(suya.hoy, "consulta", "consultas")} hoy</strong>{`${suya.total.toLocaleString("es-HN")} en ${datos.dias.length} días`}</>
              : <strong>Sin consultas en {datos.dias.length} días</strong>}
        </p>
      ) : null}
      <div className="tg-consultas-head">
        <div>
          <h3 id="tg-consultas-titulo">Consultas de todo el equipo</h3>
          {listo ? (
            <p>
              Hoy: <strong>{plural(totalHoy, "consulta", "consultas")}</strong>
              {totalHoy ? ` de ${plural(activosHoy, "persona", "personas")}` : ""}
            </p>
          ) : null}
        </div>
        <div className="tg-consultas-periodo" role="group" aria-label="Periodo">
          {PERIODOS.map((dias) => (
            <button key={dias} type="button" aria-pressed={periodo === dias} onClick={() => setPeriodo(dias)}>{dias} días</button>
          ))}
        </div>
      </div>

      {error ? <FalloDeCarga titulo="No se pudieron cargar las consultas" detalle={error} conDatos={listo} onReintentar={() => setReintento((n) => n + 1)} /> : null}
      {!listo && !error ? <p className="tg-consultas-aviso">Cargando consultas…</p> : null}

      {listo && personas.length ? (
        <div className={`tg-consultas-marco${cambiando ? " is-cambiando" : ""}${datos.dias.length > 7 ? " is-ancha" : ""}`} aria-busy={cambiando && !error} tabIndex={0} role="region" aria-label="Consultas por persona y día">
          <table>
            <thead>
              <tr>
                <th scope="col" className="is-persona">Persona</th>
                <th scope="col" className="is-total">Total</th>
                {[...datos.dias].reverse().map((dia) => (
                  <th key={dia} scope="col" className={dia === datos.hoy ? "is-hoy" : undefined} title={diaLargo(dia)}>
                    <span>{dia === datos.hoy ? "hoy" : diaSemana(dia)}</span>{diaMes(dia)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {personas.map((persona) => (
                <tr key={persona.persona_id} className={String(persona.persona_id) === elegida?.id ? "is-elegida" : undefined}>
                  <th scope="row" className="is-persona">
                    <span title={persona.nombre}>{persona.nombre}</span>
                    <small>{persona.ultima_at ? `Última: ${momentoCorto(persona.ultima_at)}` : "Sin consultas en el periodo"}</small>
                  </th>
                  <td className="is-total">{persona.total}</td>
                  {datos.dias.map((dia, indice) => ({ dia, cantidad: persona.por_dia[indice] })).reverse().map(({ dia, cantidad }) => (
                    <td
                      key={dia}
                      className={cantidad ? "is-activo" : "is-cero"}
                      style={cantidad ? { "--fuerza": `${Math.round(10 + (cantidad / maximo) * 34)}%` } : undefined}
                      title={sinConteo(dia) ? `${diaLargo(dia)}: todavía no se contaba` : `${persona.nombre}, ${diaLargo(dia)}: ${plural(cantidad, "consulta", "consultas")}`}
                    >
                      {sinConteo(dia) ? "–" : cantidad}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="is-persona">Total</th>
                <td className="is-total">{datos.total}</td>
                {datos.dias.map((dia, indice) => ({ dia, cantidad: datos.por_dia[indice] })).reverse().map(({ dia, cantidad }) => (
                  <td key={dia}>{sinConteo(dia) ? "–" : cantidad}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : null}

      {listo ? (
        <p className="tg-consultas-nota">
          {datos.inicio
            ? `Se cuenta desde el ${fecha(datos.inicio, { day: "numeric", month: "long", year: "numeric" })}. `
            : "El conteo empieza con la próxima consulta al bot. "}
          Cada abonado o clave que escriben es una consulta; lo que buscaron no se guarda.
        </p>
      ) : null}
    </section>
  );
}
