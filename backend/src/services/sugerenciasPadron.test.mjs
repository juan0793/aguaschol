import test from "node:test";
import assert from "node:assert/strict";
import { sugerenciasPadron } from "./claveLookupService.js";

const filas = Array.from({length: 9}, (_, i) => ({ abonado: "001" + i, nombre: "Ana Pérez", barrio_colonia: "Cabañas", total: 123 }));
filas.push({ abonado: "001", clave_catastral: "01-02-03-04", nombre: "Ana María" });
test("las sugerencias priorizan números exactos y admiten claves sin guiones", () => {
  const { cuentas } = sugerenciasPadron("001", false, filas);
  assert.equal(cuentas.length, 6);
  assert.equal(cuentas[0].abonado, "001");
  assert.equal(sugerenciasPadron("01020304", false, filas).cuentas[0].abonado, "001");
  assert.equal(sugerenciasPadron("01-02-03-04", false, filas).cuentas[0].abonado, "001");
});
test("limita datos, ignora acentos y separa los permisos de barrio", () => {
  assert.deepEqual(sugerenciasPadron("cab", false, filas).barrios, []);
  assert.deepEqual(sugerenciasPadron("cab", true, filas).barrios, ["Cabañas"]);
  const [c] = sugerenciasPadron("perez ana", false, filas).cuentas;
  assert.equal(c.nombre, "Ana Pérez");
  assert.equal(c.total, undefined);
  assert.equal(sugerenciasPadron("an", false, filas).cuentas.length, 0);
  assert.deepEqual(sugerenciasPadron("ana", false, [] ).cuentas, []);
});
