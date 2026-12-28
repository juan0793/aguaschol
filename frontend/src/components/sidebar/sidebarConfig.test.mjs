import assert from "node:assert/strict";
import { buildSidebarSections, getPathForWorkspaceView, getWorkspaceViewFromPath } from "./sidebarConfig.js";

const items = [
  { key: "records", label: "Registros" },
  { key: "requests", label: "Informes" },
  { key: "mapReports", label: "Reportes" },
  { key: "map", label: "Mapa" },
  { key: "users", label: "Usuarios" },
  { key: "notes", label: "Notas" }
];
const sections = buildSidebarSections(items, { key: "dashboard", label: "Tablero" });
const flattened = sections.flatMap((section) => section.items);

assert.deepEqual(sections.map((section) => section.key), ["dashboard", "operacion", "gestion", "territorio", "sistema"]);
assert.deepEqual(flattened.map((item) => item.key), ["dashboard", "notes", "records", "requests", "map", "mapReports", "users"]);
assert.deepEqual(sections[0].items.map((item) => item.key), ["dashboard", "notes"]);
assert.equal(flattened.find((item) => item.key === "records").label, "Fichas clandestinas");
assert.equal(flattened.find((item) => item.key === "notes").label, "Apuntes");
assert.equal(new Set(flattened.map((item) => item.key)).size, flattened.length);
const operacion = (keys) => buildSidebarSections(keys.map((key) => ({ key, label: key }))).find((section) => section.key === "operacion").items;
assert.deepEqual(operacion(["servicios", "reclamos", "lookup"]).map((item) => [item.key, item.label, item.subgrupo, item.corto]), [
  ["reclamos", "Reclamos de entrega", "Reclamos", "Entrega"],
  ["servicios", "Reclamos de servicio", "Reclamos", "Servicio"],
  ["lookup", "lookup", undefined, undefined]
]);
assert.equal(operacion(["reclamos", "lookup"])[0].subgrupo, undefined);
assert.equal(getWorkspaceViewFromPath("/usuarios"), "users");
assert.equal(getWorkspaceViewFromPath("/USUARIOS/"), "users");
assert.equal(getWorkspaceViewFromPath("/desconocido"), null);
assert.equal(getPathForWorkspaceView("dashboard"), "/dashboard");
assert.equal(getPathForWorkspaceView("records"), "/clandestinos");
assert.equal(getPathForWorkspaceView("executiveReport"), "/operaciones");
assert.equal(getPathForWorkspaceView("fallas"), "/fallas-equipo");
assert.equal(getPathForWorkspaceView("vistaSinRuta"), "/");
for (const view of ["dashboard", "profile", "inspecciones", "users", "notes", "records"]) {
  assert.equal(getWorkspaceViewFromPath(getPathForWorkspaceView(view)), view);
}
