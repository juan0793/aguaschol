// El texto de la constancia, igual para la vista previa, la impresión y el PDF.
// Para cambiar lo que dice la hoja o el teléfono, se cambia solo aquí. Quién firma lo pone
// administración en Sistema › Impresión; FIRMA vale mientras no lo cambien.
export const MEMBRETE = {
  empresa: "AGUAS DE CHOLUTECA S.A DE C.V",
  lineas: ["Ave. La Rosa, Bº El Centro, Edif. Antigua Cooperativa La Guadalupe,", "Choluteca, Honduras, Tel. 2782-50-75; 2780-50-79, Fax 2780-39-85"]
};
export const FIRMA = { nombre: "Ing. Alejandra Aguilar", cargo: "ENCARGADO DE FACTURACION" };

const VIGENCIA = "ESTA CONSTANCIA TIENE VIGENCIA DE 6 MESES.";
const SIN_SALDO = "NO TIENE SALDO PENDIENTE YA QUE NO CUENTA CON LOS SERVICIOS QUE PRESTA LA EMPRESA AGUAS DE CHOLUTECA.";
const paraTramite = (tramite) => `ESTA CONSTANCIA ES SOLAMENTE PARA TRÁMITES DE ${tramite}, EN ALCALDÍA MUNICIPAL, TIENE VIGENCIA DE 6 MESES.`;
export const TIPOS = [
  { codigo: "PERMISO", etiqueta: "Permiso de construcción", consta: SIN_SALDO, nota: paraTramite("PERMISO DE CONSTRUCCIÓN") },
  { codigo: "DOMINIO_PLENO", etiqueta: "Dominio pleno", consta: SIN_SALDO, nota: paraTramite("DOMINIO PLENO") },
  { codigo: "SIN_AGUA", etiqueta: "No posee agua", consta: "NO POSEE EL SERVICIO DE AGUA POTABLE QUE PRESTA LA EMPRESA AGUAS DE CHOLUTECA.", nota: VIGENCIA },
  { codigo: "CON_AGUA", etiqueta: "Sí posee agua", consta: "SÍ POSEE EL SERVICIO DE AGUA POTABLE QUE PRESTA LA EMPRESA AGUAS DE CHOLUTECA.", nota: VIGENCIA }
];
export const tipoDe = (codigo) => TIPOS.find((tipo) => tipo.codigo === codigo) || TIPOS[0];

const MESES = ["ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO", "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE"];
export const fechaEnLetras = (fecha) => {
  const [anio, mes, dia] = String(fecha).split("-").map(Number);
  return `${dia === 1 ? "AL PRIMER DÍA" : `A LOS ${dia} DÍAS`} DEL MES DE ${MESES[mes - 1] || "…"} ${anio || ""}`.trim();
};

const mayusculas = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim().toLocaleUpperCase("es");

// Párrafos de trozos { t, b }: b va en negrita. Entre trozos siempre hay un espacio.
export function parrafosDe({ clave, nombre, barrio, tipo, fecha }) {
  const { consta, nota } = tipoDe(tipo);
  const zona = mayusculas(barrio) || "…";
  return [
    [
      { t: `POR ESTE MEDIO SE HACE CONSTAR QUE LA CLAVE CATASTRAL ${mayusculas(clave) || "…"} A NOMBRE DE` },
      { t: mayusculas(nombre) || "…", b: true },
      { t: `${/^(BARRIO|BO\.)\s/.test(zona) ? "DEL" : "DE"} ${zona} ACTUALMENTE` },
      { t: consta, b: true }
    ],
    [{ t: `NOTA: ${nota}` }],
    [{ t: `PARA LOS FINES QUE AL INTERESADO LE CONVENGA SE LE EXTIENDE LA PRESENTE ${fechaEnLetras(fecha)}.` }]
  ];
}

// ¿Ya se escribió la clave entera? Un número de abonado no cuenta como clave.
export const claveCompleta = (texto) => /^\s*(\d{1,3}(\D+\d{1,3}){2,3}|(\d{2}){3,4}|[a-z]{2}[\s.-]+\d{2,3}[\s.-]+\d{2,3}([\s.-]+[a-z\d]{1,3})?)\s*$/i.test(texto);
// Los números de abonado llevan hasta cinco cifras; con seis ya es una clave seguida ("051305").
export const esAbonado = (texto) => /^\s*\d{1,5}\s*$/.test(texto);
export const tieneAgua = (cuenta) => cuenta.servicios.includes("agua");
// ¿El padrón desmiente la hoja? La misma regla que `desmentida` en el servidor.
export const desmentida = (tipo, { abonados = [], cuentas = [], lote }) => tipo === "CON_AGUA" ? Boolean(lote) || !abonados.some(tieneAgua) : cuentas.length > 0;
// Primero el que se buscó, luego los que tienen servicios o saldo, y entre ellos el que más debe.
// Para la de sí posee agua, antes van los que la tienen.
export const ordenarAbonados = (abonados = [], buscado = "", conAgua = false) => [...abonados].sort((a, b) =>
  (b.abonado === buscado) - (a.abonado === buscado) || (conAgua ? tieneAgua(b) - tieneAgua(a) : 0) || b.impide - a.impide || Number(b.total || 0) - Number(a.total || 0));
export const hoyHonduras = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const fechaCorta = (fecha) => String(fecha).split("-").reverse().join("/");
