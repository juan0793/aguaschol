import { useSalida } from "../../impresion/useSalida";
import { groupSobrantesByLote } from "../selectors/entregasSelectors";

// El listado pagina de a 100. Un rango largo puede tener mas sobrantes que eso,
// asi que el acta pide pagina por pagina hasta completar el total que reporta
// el backend. El tope evita que un filtro demasiado amplio dispare cientos de
// llamadas: si se alcanza, se avisa en vez de imprimir un acta incompleta en
// silencio.
const POR_PAGINA = 100;
const MAXIMO_PAGINAS = 20;

const cargarSobrantes = async (api, filtros) => {
  const base = { ...filtros, solo_lotes_cerrados: "1", limit: POR_PAGINA };
  const filas = [];
  let pagina = 1;
  let total = 0;
  do {
    const data = await api.noEntregadas({ ...base, page: pagina });
    const items = Array.isArray(data?.items) ? data.items : [];
    total = Number(data?.total ?? items.length);
    filas.push(...items);
    if (!items.length) break;
    pagina += 1;
  } while (filas.length < total && pagina <= MAXIMO_PAGINAS);
  return { filas, total, completo: filas.length >= total };
};

// Un acta con todas las personas que quedaron sin su documento en los lotes ya
// cerrados del rango que se esta mirando, agrupada por recorrido.
export default function ActaSobrantesConsolidada({ api, filtros = {}, motivos = [], notify }) {
  const { salir, ocupado } = useSalida(notify);

  const imprimir = () => salir("imprimir", async () => {
    const [{ filas, total, completo }, { hojaSobrantesConsolidada }] = await Promise.all([cargarSobrantes(api, {
      fecha_desde: filtros.fecha_desde || "",
      fecha_hasta: filtros.fecha_hasta || "",
      barrio_codigo: filtros.barrio_codigo || "",
      responsable_id: filtros.responsable_id || "",
      tipo_documento: filtros.tipo_documento || ""
    }), import("../hojas/actas")]);
    if (!filas.length) {
      notify?.("Los lotes cerrados de este rango no dejaron documentos sobrantes.");
      return null;
    }
    if (!completo) {
      notify?.(`El rango tiene ${total} sobrantes y el acta solo alcanza a traer ${filas.length}. Acota las fechas para imprimirlos todos.`);
      return null;
    }
    return hojaSobrantesConsolidada({ grupos: groupSobrantesByLote(filas), rango: { fecha_desde: filtros.fecha_desde || "", fecha_hasta: filtros.fecha_hasta || "" }, motivos });
  });

  return (
    <button type="button" className="cl-secondary" onClick={imprimir} disabled={Boolean(ocupado)}>
      {ocupado ? "Armando acta…" : "Imprimir acta de sobrantes"}
    </button>
  );
}
