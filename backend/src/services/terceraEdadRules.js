// Lista de abonados de tercera edad que administración sube en Padrón (el Excel que sale del
// SIACH). De cada fila solo se toma el número de abonado: ni identidad ni teléfono.
import XLSX from "xlsx";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const plano = (valor) => String(valor ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const FILAS_DE_TITULO = 15;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export const llaveAbonado = (valor) => String(valor ?? "").trim().replace(/^0+(?=\d)/, "");

// "… al 4 de diciembre de 2026 …" → "2026-12-04"
export const fechaDeLista = (texto) => {
  const [, dia, mes, anio] = /(\d{1,2}) de ([a-z]+) (?:de|del) (\d{4})/.exec(plano(texto)) || [];
  const numero = MESES.indexOf(mes === "setiembre" ? "septiembre" : mes) + 1;
  return numero && dia >= 1 && dia <= 31 ? `${anio}-${String(numero).padStart(2, "0")}-${dia.padStart(2, "0")}` : null;
};

export const leerListaTerceraEdad = (buffer, archivo = "") => {
  let libro;
  try { libro = XLSX.read(buffer, { type: "buffer" }); } catch { throw fail("No se pudo abrir el archivo. Usa un Excel .xls o .xlsx."); }
  for (const nombre of libro.SheetNames) {
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[nombre], { header: 1, defval: null });
    const encabezado = filas.slice(0, FILAS_DE_TITULO).findIndex((fila) => fila.some((celda) => plano(celda) === "abonado"));
    if (encabezado < 0) continue;
    const titulos = filas.slice(0, encabezado).flat().filter(Boolean).join(" · ");
    // El padrón completo también trae la columna "abonado": sin esta revisión marcaría a todos.
    if (!/tercera ?edad/.test(plano(`${archivo} ${nombre} ${titulos}`).replace(/[-_]/g, " "))) continue;
    const columna = filas[encabezado].findIndex((celda) => plano(celda) === "abonado");
    const abonados = new Set();
    let sin_numero = 0;
    for (const fila of filas.slice(encabezado + 1)) {
      if (!fila.some((celda) => plano(celda))) continue;
      // La fila final trae el conteo justo en la columna del abonado: no es un abonado.
      if (fila.some((celda) => /^total\b/.test(plano(celda)))) continue;
      const llave = llaveAbonado(fila[columna]);
      if (/^[1-9]\d{0,9}$/.test(llave)) abonados.add(llave); else sin_numero += 1;
    }
    if (!abonados.size) throw fail("La lista no trae ningún número de abonado.");
    return { abonados: [...abonados], corte: fechaDeLista(titulos), sin_numero };
  }
  throw fail("Este Excel no parece la lista de tercera edad. Debe decir \"tercera edad\" en el título y traer una columna \"Abonado\".");
};

// Qué cambia al reemplazar la lista vigente, para revisarlo antes de guardar.
export const compararLista = (nuevos, vigentes, padron) => {
  const lista = new Set(nuevos);
  const fuera = nuevos.filter((abonado) => !padron.has(abonado));
  return {
    total: nuevos.length,
    entran: nuevos.filter((abonado) => !vigentes.has(abonado)).length,
    salen: [...vigentes].filter((abonado) => !lista.has(abonado)).length,
    sin_padron: fuera.length,
    ejemplos_sin_padron: fuera.slice(0, 5)
  };
};
