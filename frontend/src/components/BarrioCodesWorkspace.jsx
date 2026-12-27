import { useMemo, useState } from "react";
import { Icon } from "./Icon";
import { useSalida } from "../modules/impresion/useSalida";

const emptyBarrioForm = {
  codigo: "",
  barrio: "",
  activo: true
};

const BarrioCodesWorkspace = ({
  barrios,
  form,
  loading,
  saving,
  onFormChange,
  onSubmit,
  onEdit,
  onDelete,
  onReset,
  onPrepareAdd
}) => {
  const { salir, ocupado } = useSalida();
  const [search, setSearch] = useState("");
  const activeTotal = barrios.filter((item) => item.activo !== false).length;
  const inactiveTotal = Math.max(0, barrios.length - activeTotal);
  const searchedCode = search.replace(/\D/g, "");
  const normalizedSearchedCode = searchedCode
    ? searchedCode.length <= 2
      ? searchedCode.padStart(2, "0")
      : searchedCode
    : "";
  const searchedCodeExists = normalizedSearchedCode
    ? barrios.some((item) => item.codigo === normalizedSearchedCode)
    : false;
  const visibleBarrios = useMemo(() => {
    const query = search.trim().toLowerCase();
    const safeBarrios = Array.isArray(barrios) ? barrios : [];
    const sortedBarrios = [...safeBarrios].sort((left, right) => {
      const leftNumber = Number(left.codigo);
      const rightNumber = Number(right.codigo);
      if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber;
      return String(left.codigo || "").localeCompare(String(right.codigo || ""));
    });
    if (!query) return sortedBarrios;
    return sortedBarrios.filter((item) =>
      [item.codigo, item.barrio].some((value) => String(value || "").toLowerCase().includes(query))
    );
  }, [barrios, search]);
  const isEditing = barrios.some((item) => item.codigo === form.codigo);
  const printSummary = () => salir("imprimir", async () => {
    const { hojaCodigosBarrio } = await import("./barrioCodesHoja");
    return hojaCodigosBarrio({ barrios: visibleBarrios, activos: activeTotal, inactivos: inactiveTotal, busqueda: search });
  });

  return (
    <section className="preview-panel barrio-codes-workspace">
      <header className="barrio-codes-head">
        <div>
          <h2><Icon name="map" className="title-icon" />Códigos de barrios</h2>
          <p>El primer bloque de la clave catastral completa el barrio en fichas, avisos y reportes.</p>
        </div>
        <button type="button" className="button-secondary barrio-code-small-button" onClick={printSummary} disabled={Boolean(ocupado) || !visibleBarrios.length}>
          <Icon name="print" />
          Imprimir resumen
        </button>
      </header>

      <form className="barrio-code-form" onSubmit={onSubmit}>
        <label>
          <span>Código</span>
          <input
            name="codigo"
            value={form.codigo}
            onChange={onFormChange}
            placeholder="Ej. 04, 91, 117"
            inputMode="numeric"
            required
          />
        </label>
        <label>
          <span>Barrio o colonia</span>
          <input
            name="barrio"
            value={form.barrio}
            onChange={onFormChange}
            required
          />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            name="activo"
            checked={Boolean(form.activo)}
            onChange={onFormChange}
          />
          <span>Activo para autollenado</span>
        </label>
        <div className="map-form-actions">
          <button type="submit" disabled={saving}>
            <Icon name="success" />
            {saving ? "Guardando..." : isEditing ? "Actualizar código" : "Agregar código"}
          </button>
          {form.codigo || form.barrio ? (
            <button type="button" className="button-secondary" onClick={onReset}>
              Cancelar
            </button>
          ) : null}
        </div>
      </form>

      <div className="barrio-code-list-tools">
        <label className="compact-search">
          <span>Buscar</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Código o barrio" />
        </label>
        <p aria-live="polite">
          {loading ? "" : search.trim()
            ? `${visibleBarrios.length} de ${barrios.length} códigos`
            : `${activeTotal} activos${inactiveTotal ? ` y ${inactiveTotal} ${inactiveTotal === 1 ? "inactivo" : "inactivos"}` : ""}`}
        </p>
      </div>

      <div className="barrio-code-table-wrap">
        <table className="barrio-code-admin-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Barrio o colonia</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="4">Cargando códigos...</td>
              </tr>
            ) : visibleBarrios.length ? (
              visibleBarrios.map((item) => (
                <tr className={form.codigo === item.codigo ? "is-selected" : ""} key={item.codigo}>
                  <td><span className="barrio-code-number">{item.codigo}</span></td>
                  <td><strong>{item.barrio}</strong></td>
                  <td>
                    {item.activo ? "Activo" : <span className="barrio-code-status">Inactivo</span>}
                  </td>
                  <td>
                    <div className="barrio-code-row-actions">
                      <button type="button" className="barrio-code-small-button is-secondary" onClick={() => onEdit(item)}>
                        Editar
                      </button>
                      <button
                        type="button"
                        className="barrio-code-small-button is-danger"
                        onClick={() => onDelete(item.codigo)}
                        disabled={saving}
                      >
                        Quitar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="4">
                  <div className="barrio-code-empty">
                    <span>{search.trim() ? "No hay códigos con esa búsqueda." : "Todavía no hay códigos. Agrega el primero arriba."}</span>
                    {normalizedSearchedCode && !searchedCodeExists ? (
                      <button type="button" className="barrio-code-small-button" onClick={() => onPrepareAdd(normalizedSearchedCode)}>
                        <Icon name="plus" />
                        Agregar código {normalizedSearchedCode}
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export { emptyBarrioForm };
export default BarrioCodesWorkspace;
