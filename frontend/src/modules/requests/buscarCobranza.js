export const texto = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();

// Las ediciones reemplazan la fila. Su texto se libera junto con ella al cambiar de lote.
export function crearBuscador(incluirNotas = false) {
  const indice = new WeakMap();
  return (fila, consulta) => {
    if (!consulta) return true;
    if (!indice.has(fila)) {
      const campos = [fila.nombre, fila.id, fila.clave, fila.barrio];
      if (incluirNotas) campos.push(fila.motivo, fila.nota);
      indice.set(fila, texto(campos.join(" ")));
    }
    return indice.get(fila).includes(consulta);
  };
}
