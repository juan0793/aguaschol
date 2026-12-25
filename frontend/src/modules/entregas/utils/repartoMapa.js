// Lee los contornos "M x,y L x,y … Z" del mapa del reparto.
export const puntosDePath = (d = "") => d.split("Z").filter((anillo) => anillo.trim()).map((anillo) => anillo.replace("M", "").split("L").map((par) => par.trim().split(/[\s,]+/).map(Number)));

// Centro aproximado del primer anillo (fórmula del área).
export const centroDePath = (d) => {
  const [anillo] = puntosDePath(d);
  let area = 0, cx = 0, cy = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const f = anillo[j][0] * anillo[i][1] - anillo[i][0] * anillo[j][1];
    area += f; cx += (anillo[j][0] + anillo[i][0]) * f; cy += (anillo[j][1] + anillo[i][1]) * f;
  }
  return area ? [cx / (3 * area), cy / (3 * area)] : anillo[0];
};
