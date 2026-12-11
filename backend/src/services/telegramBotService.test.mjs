import assert from "node:assert/strict";
import test from "node:test";
import {
  describeTelegramError,
  findPadronForTelegram,
  formatInmuebleForTelegram,
  formatPadronForTelegram,
  splitTelegramMessage
} from "./telegramBotService.js";

test("formatea la ficha y divide mensajes sin perder contenido", () => {
  const text = formatInmuebleForTelegram({ clave_catastral: "10-22-23", abonado: "456" });
  const chunks = splitTelegramMessage(text, 120);
  assert.match(text, /Clave catastral: 10-22-23/);
  assert.match(text, /Abonado: 456/);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(""), text);
  assert.ok(chunks.every((chunk) => chunk.length <= 120));
});

test("el error del bot dice el motivo de la red", () => {
  const error = new TypeError("fetch failed", { cause: Object.assign(new Error(""), { code: "ETIMEDOUT" }) });
  assert.equal(describeTelegramError(error), "fetch failed (ETIMEDOUT)");
  assert.equal(describeTelegramError(new Error("Bad Gateway")), "Bad Gateway");
});

test("consulta el padrón de prueba por abonado o clave", async () => {
  const byAbonado = await findPadronForTelegram("90123");
  const byClave = await findPadronForTelegram("91-02-03");
  assert.equal(byAbonado[0].clave_catastral, "91-24-06-02");
  assert.ok(byClave.some((record) => record.abonado === "93421"));
  assert.match(formatPadronForTelegram(byAbonado[0]), /TOTAL:.*1[,.]430/);
});

test("encuentra la clave reportada y usa su base si el sufijo no coincide", async () => {
  const exact = await findPadronForTelegram("95-54-09-01");
  const byBase = await findPadronForTelegram("95-54-09-99");
  assert.equal(exact[0]?.abonado, "92123");
  assert.equal(byBase[0]?.clave_catastral, "95-54-09-01");
});

test("calcula el total desde capital e intereses y ordena la informacion", () => {
  const text = formatPadronForTelegram({ abonado: "1234", valor: 1000, intereses: 125.5, total: 9999 });
  assert.match(text, /Capital:.*1[,.]000/);
  assert.match(text, /Intereses:.*125[,.]50/);
  assert.match(text, /TOTAL:.*1[,.]125[,.]50/);
  assert.ok(text.indexOf("SALDO") < text.indexOf("SERVICIOS"));
});
