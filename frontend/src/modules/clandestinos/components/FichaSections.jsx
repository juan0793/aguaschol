import { Icon } from "../../../components/Icon";
import { usePrivateFileUrl } from "../../../utils/privateFiles";
import { conValorGuardado, nombreEtapa } from "../etapas";

const Field = ({ label, children, wide = false }) => <label className={wide ? "cl-field is-wide" : "cl-field"}><span>{label}</span>{children}</label>;
// La foto vive en el backend y pide sesion: se descarga con el token y se muestra como blob.
const EvidencePhoto = ({ path, apiFetch }) => {
  const { url, failed } = usePrivateFileUrl(path, apiFetch);
  if (url) return <img src={url} alt="Evidencia principal del inmueble" />;
  return <><Icon name="activity" /><p>{failed ? "No se pudo cargar la fotografía." : "Cargando fotografía…"}</p></>;
};
// Lo que cabe en cada columna de la base: el campo no deja escribir de más (antes el
// servidor rechazaba la ficha entera con un error de "Data too long").
export const LIMITES_FICHA = { clave_catastral: 30, abonado: 180, nombre_catastral: 180, inquilino: 180, identidad: 80, telefono: 80, barrio_colonia: 180, actividad: 500, codigo_sector: 80, firmante_aviso: 180, cargo_firmante: 180, levantamiento_datos: 180 };
const Text = ({ name, value, onChange, ...props }) => <input name={name} value={value ?? ""} onChange={onChange} maxLength={LIMITES_FICHA[name]} {...props} />;
// Cuenta los caracteres solo cuando ya falta poco para el límite.
const SITUACIONES = ["Habitado", "Deshabitado", "En construcción"];
const USOS_SUELO = ["Residencial", "Comercial", "Mixto", "Industrial"];
const opciones = (lista, valor) => conValorGuardado(lista, valor).map((item) => <option key={item}>{item}</option>);
const Restan = ({ value = "", max }) => (String(value).length > max * 0.8 ? <small className="cl-field-count" aria-live="polite">{max - String(value).length} caracteres disponibles</small> : null);

export function IngresoBreve({form,onChange,onValidatePadron}) {
  const buscar=e=>{
    if(e.key==="Enter"){e.preventDefault();onValidatePadron();}
  };
  return <div className="cl-ingreso">
    <div className="cl-fields">
      <Field label="Clave catastral"><Text autoFocus required name="clave_catastral" value={form.clave_catastral} onChange={onChange} onKeyDown={buscar} placeholder="10-20-03-04"/></Field>
      <Field label="Abonado"><Text name="abonado" inputMode="numeric" value={form.abonado} onChange={onChange} onKeyDown={buscar} placeholder="Opcional"/></Field>
      <button className="cl-secondary is-wide" type="button" onClick={onValidatePadron}><Icon name="search"/>Buscar en padrones · Enter</button>
      <Field wide label="Nombre catastral"><Text name="nombre_catastral" value={form.nombre_catastral} onChange={onChange}/></Field>
      <Field wide label="Barrio / colonia"><Text name="barrio_colonia" value={form.barrio_colonia} onChange={onChange}/></Field>
      <Field wide label="Técnico"><Text name="levantamiento_datos" value={form.levantamiento_datos} onChange={onChange}/></Field>
    </div>
    <div className="cl-ingreso-servicios">
      {[["conexion_agua","Agua"],["conexion_alcantarillado","Alcantarillado"],["recoleccion_desechos","Aseo"]].map(([name,label])=>
        <Field key={name} label={label}><select name={name} value={form[name] || "Por verificar"} onChange={onChange}><option>Por verificar</option><option value="Si">Sí</option><option>No</option></select></Field>)}
    </div>
    <Field wide label="Comentario para ficha"><textarea name="comentarios" rows="2" value={form.comentarios||""} onChange={onChange}/></Field>
  </div>;
}

export default function FichaSections({ form, onChange, onValidatePadron, history = [], canEditInternal = false, apiFetch }) {
  return <div className="cl-sections">
    <details open><summary><span><Icon name="users" />Abonado</span><small>Identificación y contacto</small></summary><div className="cl-fields">
      <Field label="Clave catastral"><Text required name="clave_catastral" value={form.clave_catastral} onChange={onChange} /></Field>
      <Field label="Abonado"><Text name="abonado" value={form.abonado} onChange={onChange} /></Field>
      <Field label="Nombre catastral"><Text name="nombre_catastral" value={form.nombre_catastral} onChange={onChange} /></Field>
      <Field label="Inquilino"><Text name="inquilino" value={form.inquilino} onChange={onChange} /></Field>
      <Field label="Identidad"><Text name="identidad" value={form.identidad} onChange={onChange} /></Field>
      <Field label="Teléfono"><Text name="telefono" value={form.telefono} onChange={onChange} /></Field>
      <button type="button" className="cl-secondary is-wide" onClick={onValidatePadron}><Icon name="search" />Validar padrones</button>
      {form.comentarios?.includes("Alcaldia") ? <div className="cl-padron-result is-wide"><strong>{form.comentarios}</strong><span>Alcaldia: {form.clave_alcaldia ? "Si aparece" : "No aparece"}</span><span>Aguas: {form.estado_padron === "varios_padrones" ? "Si aparece" : "No aparece"}</span></div> : null}
    </div></details>
    <details open><summary><span><Icon name="home" />Inmueble y ubicación</span><small>Características observadas</small></summary><div className="cl-fields">
      <Field label="Barrio / colonia" wide><Text name="barrio_colonia" value={form.barrio_colonia} onChange={onChange} /></Field>
      <Field label="Situación"><select name="situacion_inmueble" value={form.situacion_inmueble || ""} onChange={onChange}><option value="">Por verificar</option>{opciones(SITUACIONES, form.situacion_inmueble)}</select></Field>
      <Field label="Uso del suelo"><select name="uso_suelo" value={form.uso_suelo || ""} onChange={onChange}><option value="">Por verificar</option>{opciones(USOS_SUELO, form.uso_suelo)}</select></Field>
      <Field label="Actividad / descripción de la vivienda" wide><textarea name="actividad" value={form.actividad || ""} onChange={onChange} rows="2" maxLength={LIMITES_FICHA.actividad} placeholder="Ej. casa de dos plantas con local comercial al frente" /><Restan value={form.actividad} max={LIMITES_FICHA.actividad} /></Field>
      <Field label="Código sector"><Text name="codigo_sector" value={form.codigo_sector} onChange={onChange} /></Field>
    </div></details>
    <details open><summary><span><Icon name="water" />Servicios</span><small>Conexiones detectadas</small></summary><div className="cl-service-grid">
      {[["conexion_agua","Agua potable","water"],["conexion_alcantarillado","Alcantarillado","sewer"],["recoleccion_desechos","Tren de aseo","waste"]].map(([name,label,icon]) => <label key={name}><Icon name={icon} /><span>{label}</span><select name={name} value={form[name] || "Por verificar"} onChange={onChange}><option>Por verificar</option><option value="Si">Sí</option><option>No</option></select></label>)}
    </div></details>
    <details><summary><span><Icon name="warning" />Investigación y avisos</span><small>Solo lo necesario para el expediente</small></summary><div className="cl-fields">
      <Field label="Acción / inspección" wide><textarea name="accion_inspeccion" value={form.accion_inspeccion || ""} onChange={onChange} rows="4" /></Field>
      <Field label="Comentario para ficha" wide><textarea name="comentarios" value={form.comentarios || ""} onChange={onChange} rows="3" /></Field>
      <Field label="Fecha de aviso"><Text type="date" name="fecha_aviso" value={(form.fecha_aviso || "").slice(0,10)} onChange={onChange} /></Field>
      <Field label="Firmante"><Text name="firmante_aviso" value={form.firmante_aviso} onChange={onChange} /></Field>
      <Field label="Cargo"><Text name="cargo_firmante" value={form.cargo_firmante} onChange={onChange} /></Field>
      <Field label="Técnico"><Text name="levantamiento_datos" value={form.levantamiento_datos} onChange={onChange} /></Field>
      {canEditInternal ? <Field label="Observaciones internas (no se imprimen)" wide><textarea name="observaciones_internas" value={form.observaciones_internas || ""} onChange={onChange} rows="4" /></Field> : null}
    </div></details>
    {/* Solo se muestra la evidencia que ya existía; desde aquí no se suben imágenes. */}
    {form.foto_path ? <details><summary><span><Icon name="activity" />Evidencias</span><small>Fotografía principal</small></summary><div className="cl-evidence-placeholder"><EvidencePhoto path={form.foto_path} apiFetch={apiFetch} /></div></details> : null}
    <details><summary><span><Icon name="history" />Historial</span><small>{history.length} {history.length === 1 ? "movimiento" : "movimientos"}</small></summary><ol className="cl-history">{history.length ? history.map((item) => <li key={item.id}><i /><div><strong>{nombreEtapa(item.estado_nuevo)}</strong><span>{item.motivo || "Cambio de estado"}</span><small>{item.actor_name || "Sistema"} · {new Date(item.created_at).toLocaleString("es-HN")}</small></div></li>) : <li className="is-empty">Todavía no hay cambios de estado.</li>}</ol></details>
  </div>;
}
