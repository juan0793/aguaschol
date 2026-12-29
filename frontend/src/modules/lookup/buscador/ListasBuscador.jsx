import { Check, Plus } from "lucide-react";
import { cuantos, datoFila, datoLote, idDe, nombreDe, nombreHallado } from "./buscadorDatos";

// Un renglón se abre al tocarlo; el signo de la derecha lo pone en la hoja o lo quita.
function Renglon({ id, titulo, nombre, dato, tono, marca, abrir, sobre, hoja }) {
  return (
    <li className={marca === id ? "is-marca" : undefined} data-marca={marca === id || undefined}>
      <button type="button" className="bq-renglon" onClick={abrir} onMouseEnter={sobre}><strong>{titulo}</strong><span>{nombre}</span><em className={tono ? `is-${tono}` : undefined}>{dato}</em></button>
      {hoja ? <button type="button" className="bq-mas" aria-pressed={hoja.esta} aria-label={`${hoja.esta ? "Quitar de la hoja" : "Agregar a la hoja"} ${titulo}`} title={hoja.esta ? "Quitar de la hoja" : "Agregar a la hoja"} onClick={hoja.alternar}>{hoja.esta ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}</button> : null}
    </li>
  );
}
const Cabeza = ({ titulo, frase, nota, children }) => <div className="bq-cabeza is-lista"><h2>{titulo}</h2>{frase ? <p>{frase}</p> : null}{nota ? <p className="bq-suave">{nota}</p> : null}{children ? <div className="bq-acciones">{children}</div> : null}</div>;

const sinAguas = (sin, total) => (!sin ? "Todos sus lotes tienen cuenta en Aguas." : `${sin} de ${cuantos(total, "lote está", "lotes están")} en la Alcaldía y no en Aguas.`);
const filaDeHoja = (fila, hoja) => ({ esta: hoja.tiene(fila), alternar: () => hoja.alternar(fila) });
const Filas = ({ filas, marca, marcar, elegir, hoja, conClave = true, buscado = "" }) => filas.map((f) => {
  const dato = datoFila(f), id = idDe(f);
  return <Renglon key={id} id={id} marca={marca} titulo={conClave ? f.clave || "Sin clave" : f.aguas ? `Abonado ${f.aguas.abonado}` : f.clave} nombre={buscado ? nombreHallado(f, buscado) : nombreDe(f)} dato={dato.texto} tono={dato.tono} abrir={() => elegir(f)} sobre={() => marcar(id)} hoja={filaDeHoja(f, hoja)} />;
});

export function ListaBarrio({ codigo, resumen, filas, ubicado, escribir, precargar, elegir, marca, marcar, hoja }) {
  return (
    <>
      <Cabeza titulo={resumen?.nombre || `Barrio ${codigo}`} frase={resumen ? sinAguas(resumen.sin, resumen.lotes) : "Ninguno de los dos padrones tiene este código de barrio."} nota={resumen && !ubicado ? "Este barrio todavía no está dibujado en el plano." : ""} />
      <ul className="bq-lista">
        {filas.length ? <Filas filas={filas} marca={marca} marcar={marcar} elegir={elegir} hoja={hoja} conClave={false} /> : null}
        {(resumen?.manzanas || []).map(([mz, lotes, sin]) => (
          <Renglon key={mz} id={`${codigo}-${mz}`} marca={marca} titulo={`Manzana ${mz}`} nombre={cuantos(lotes, "lote", "lotes")} dato={sin ? `${sin} sin cuenta` : "Todos con cuenta"} tono={sin ? "ocre" : "verde"} abrir={() => escribir(`${codigo}-${mz}`)} sobre={() => { marcar(`${codigo}-${mz}`); precargar(`${codigo}-${mz}`); }} />
        ))}
      </ul>
    </>
  );
}

export function ListaManzana({ manzana, lotes, ubicada, escribir, marca, marcar, hoja }) {
  const sin = lotes.filter((l) => l.sin), filasSin = sin.flatMap((l) => l.filas);
  return (
    <>
      <Cabeza titulo={`Manzana ${manzana.mz}, ${manzana.nombre || `barrio ${manzana.barrio}`}`} frase={sinAguas(sin.length, lotes.length)} nota={ubicada ? "" : "Esta manzana no está ubicada en el plano: se dibuja aparte."}>
        {manzana.filas.length <= 150 ? <button type="button" className="bq-boton is-borde" onClick={() => hoja.sumar(manzana.filas)}>{manzana.filas.length === 1 ? "Agregar a la hoja" : `Agregar las ${manzana.filas.length} a la hoja`}</button> : null}
        {sin.length && sin.length < lotes.length ? <button type="button" className="bq-boton is-ocre" onClick={() => hoja.sumar(filasSin)}>{sin.length === 1 ? "Solo el que no tiene cuenta" : `Solo los ${sin.length} sin cuenta`}</button> : null}
      </Cabeza>
      <ul className="bq-lista">
        {lotes.map((l) => {
          const dato = datoLote(l), esta = l.filas.every(hoja.tiene);
          return <Renglon key={l.base} id={l.base} marca={marca} titulo={`Lote ${l.lote}`} nombre={l.filas.length > 1 ? cuantos(l.filas.length, "registro", "registros") : nombreDe(l.filas[0])} dato={dato.texto} tono={dato.tono} abrir={() => escribir(l.base)} sobre={() => marcar(l.base)} hoja={{ esta, alternar: () => (esta ? hoja.quitar(l.filas) : hoja.sumar(l.filas)) }} />;
        })}
      </ul>
    </>
  );
}

export function ListaLote({ base, filas, elegir, marca, marcar, hoja }) {
  return (
    <>
      <Cabeza titulo={`Lote ${base}`} frase={`Tiene ${cuantos(filas.length, "registro", "registros")}. Elige cuál ver.`}>
        <button type="button" className="bq-boton is-borde" onClick={() => hoja.sumar(filas)}>{`Agregar los ${filas.length} a la hoja`}</button>
      </Cabeza>
      <ul className="bq-lista"><Filas filas={filas} marca={marca} marcar={marcar} elegir={elegir} hoja={hoja} /></ul>
    </>
  );
}

export function ListaCoincidencias({ datos, escribir, elegir, marca, marcar, hoja }) {
  const { filas, barrios = [], hayMas } = datos;
  return (
    <>
      <Cabeza titulo={filas.length ? `${hayMas ? "Más de " : ""}${cuantos(filas.length, "coincidencia", "coincidencias")}` : cuantos(barrios.length, "barrio", "barrios")} frase={hayMas ? "Se ven las primeras 50. Escribe otro nombre o apellido para acercarte." : ""} />
      <ul className="bq-lista">
        {barrios.map((b) => <Renglon key={b.codigo} id={b.codigo} marca={marca} titulo={`Barrio ${b.codigo}`} nombre={b.nombre} dato="Ver manzanas" abrir={() => escribir(b.codigo)} sobre={() => marcar(b.codigo)} />)}
        <Filas filas={filas} buscado={datos.texto} marca={marca} marcar={marcar} elegir={elegir} hoja={hoja} />
      </ul>
    </>
  );
}
