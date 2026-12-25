// Diseño impreso por departamento: la hoja se reconoce por su color, su dibujo, la letra de los
// títulos y la pestaña del borde, que cada uno lleva a distinta altura (también en blanco y negro).
//   acento    color de títulos, líneas, dibujo y pestaña
//   dibujo    clave de dibujos.js, o "ninguno"
//   titulos   letra de los títulos y las cifras; `letra`, la de las tablas (ver letras.js)
//   cifras    "frase" en una línea, "grandes" para contar, "principal" una muy grande y el resto en frase
//   marca     logo grande y tenue de fondo
//   texto     tamaño de la letra de las tablas (puntos); `aire`, espacio arriba y abajo de cada renglón (mm)
//   pestana   altura de la pestaña (0 arriba, 1 abajo)
export const AREAS = {
  administracion: { clave: "administracion", nombre: "Administración", acento: "#1f63b5", dibujo: "puente", titulos: "figtree", letra: "source", cifras: "frase", marca: false, texto: 8.8, aire: 1.45, pestana: 0.06 },
  comercializacion: { clave: "comercializacion", nombre: "Comercialización", acento: "#0b8577", dibujo: "olas", titulos: "nunito", letra: "source", cifras: "frase", marca: true, texto: 9.2, aire: 1.6, pestana: 0.24 },
  reclamos: { clave: "reclamos", nombre: "Reclamos", acento: "#c24f10", dibujo: "gota", titulos: "barlowSemi", letra: "source", cifras: "grandes", marca: true, texto: 9.2, aire: 1.6, pestana: 0.42 },
  gerencia: { clave: "gerencia", nombre: "Gerencia", acento: "#54409c", dibujo: "tanques", titulos: "serif", letra: "source", cifras: "principal", marca: false, texto: 9.2, aire: 1.6, pestana: 0.6 },
  // La hoja que se lleva a la calle: letra más grande y espacio para escribir encima.
  campo: { clave: "campo", nombre: "Trabajo de campo", acento: "#3f7a35", dibujo: "terreno", titulos: "barlow", letra: "source", cifras: "frase", marca: false, texto: 10.2, aire: 2, pestana: 0.78, punteada: true }
};

const POR_ROL = {
  admin: "administracion", comercializacion: "comercializacion", reclamos: "reclamos", gerente: "gerencia",
  operator: "campo", validadora_campo: "campo", transport: "campo"
};
// Administración entra a todos los menús: sus hojas salen con el estilo del departamento al que
// pertenecen. Los demás perfiles siempre imprimen con el suyo.
const POR_HOJA = [
  [/^(entregas-reclamos|reclamos)/, "reclamos"],
  [/^(estado-cuenta|lote-avisos)/, "comercializacion"],
  [/^(gerencia|manager)/, "gerencia"],
  [/^(entregas-(barrios|prioridad|reparto)|puntos-gps|field|campo|deuda-gps|inspecciones?|mapas-tecnico|banco-campo)/, "campo"]
];

// Hojas con datos de abonados o del trabajo en la calle: llevan el sello "Confidencial".
export const esConfidencial = (reportType = "") => /^(consulta-padron|ficha-abonado|puntos-gps|field-report)/.test(reportType);

export const claveDeRol = (rol) => POR_ROL[rol] || "administracion";
// Documentos que Comercialización firma: salen con su estilo, los imprima quien los imprima.
const DE_COMERCIALIZACION = /^(aviso|constancia)/;
export const claveDeHoja = (reportType = "", rol = "admin") => {
  if (DE_COMERCIALIZACION.test(reportType)) return "comercializacion";
  const propia = claveDeRol(rol);
  return propia === "administracion" ? POR_HOJA.find(([patron]) => patron.test(reportType))?.[1] || propia : propia;
};
export const areaDeRol = (rol) => AREAS[claveDeRol(rol)];

export const rgb = (color) => (Array.isArray(color) ? color : [1, 3, 5].map((i) => parseInt(String(color).slice(i, i + 2), 16)));
export const hex = (color) => `#${color.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
// El color mezclado con blanco: `parte` 1 es el color pleno.
export const aclarar = (color, parte) => rgb(color).map((n) => Math.round(255 - (255 - n) * parte));
const luz = (color) => rgb(color).map((n) => { const v = n / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((suma, v, i) => suma + v * [0.2126, 0.7152, 0.0722][i], 0);
// Un color muy claro no se lee sobre papel: se oscurece hasta que contraste con el blanco.
export const legible = (color) => {
  if (!/^#[0-9a-f]{6}$/i.test(String(color))) return null;
  let actual = rgb(color);
  while (1.05 / (luz(actual) + 0.05) < 4.5) actual = actual.map((n) => n * 0.94);
  return hex(actual);
};
