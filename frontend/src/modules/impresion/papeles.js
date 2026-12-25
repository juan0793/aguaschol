// Tamaños de papel que se pueden elegir, en milímetros (vertical).
export const PAPELES = {
  carta: { nombre: "Carta", medida: "8.5 × 11 pulg.", mm: [215.9, 279.4] },
  oficio: { nombre: "Oficio", medida: "8.5 × 13 pulg.", mm: [215.9, 330.2] },
  legal: { nombre: "Legal", medida: "8.5 × 14 pulg.", mm: [215.9, 355.6] },
  a4: { nombre: "A4", medida: "210 × 297 mm", mm: [210, 297] }
};
export const papelValido = (clave) => (PAPELES[clave] ? clave : "carta");
export const medidas = (clave, orientacion = "portrait") => {
  const [ancho, alto] = PAPELES[papelValido(clave)].mm;
  return orientacion === "landscape" ? [alto, ancho] : [ancho, alto];
};
