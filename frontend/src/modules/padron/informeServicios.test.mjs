import test from "node:test";
import assert from "node:assert/strict";
import { createPadronDataActions } from "./createPadronDataActions.js";

const navegar = { silent: true, reutilizar: true };
function preparar() {
  const resultados = [];
  const informeServicios = {};
  let llamadas = 0;
  const crear = () => createPadronDataActions({
    informeServicios, isAuthenticated: true, isAdmin: true, workspaceView: "requests",
    apiFetch: async url => {
      const data = url === "/claves/meta" ? { meta: { updated_at: "nuevo" } } :
        { source: { updated_at: String(++llamadas) } };
      return { ok: true, json: async () => data };
    },
    setPadronServiceReport: data => resultados.push(data.source.updated_at),
    setLoadingPadronServiceReport() {}, setPadronRequestLoadError() {},
    setPadronMeta() {}, setPadronImportSummary() {}, showAlert() {}
  });
  return { crear, resultados, informeServicios, total: () => llamadas };
}

test("alternar pantallas comparte la solicitud y respeta vencimiento y actualización manual", async () => {
  const { crear, total, informeServicios } = preparar();
  await Promise.all([crear().loadPadronServiceReport(navegar), crear().loadPadronServiceReport(navegar)]);
  await crear().loadPadronServiceReport(navegar);
  assert.equal(total(), 1);
  await crear().loadPadronServiceReport();
  assert.equal(total(), 2);
  informeServicios.vence = 0;
  await crear().loadPadronServiceReport(navegar);
  assert.equal(total(), 3);
});

test("una actualización sustituye la respuesta pendiente y el cambio de corte invalida el informe", async () => {
  const { crear, resultados, total } = preparar();
  await Promise.all([crear().loadPadronServiceReport(navegar), crear().loadPadronServiceReport()]);
  assert.deepEqual(resultados, ["2"]);
  await crear().loadPadronMeta({ silent: true });
  assert.equal(total(), 3);
});
