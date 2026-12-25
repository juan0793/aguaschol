// Letras que se pueden elegir para las hojas. Cada archivo se baja solo si una hoja lo usa.
// `titulo` es el peso que llevan los títulos y las cifras; `texto`, los tres pesos de las tablas.
import sourceRegular from "../../assets/fonts/SourceSans3-Regular.ttf";
import sourceSemi from "../../assets/fonts/SourceSans3-SemiBold.ttf";
import sourceBold from "../../assets/fonts/SourceSans3-Bold.ttf";
import jakartaRegular from "../../assets/fonts/PlusJakartaSans-Regular.ttf";
import jakartaSemi from "../../assets/fonts/PlusJakartaSans-SemiBold.ttf";
import jakartaBold from "../../assets/fonts/PlusJakartaSans-Bold.ttf";
import figtree from "../../assets/fonts/Figtree-Bold.ttf";
import nunito from "../../assets/fonts/Nunito-ExtraBold.ttf";
import barlowSemi from "../../assets/fonts/BarlowSemiCondensed-Bold.ttf";
import barlow from "../../assets/fonts/BarlowCondensed-Bold.ttf";
import serif from "../../assets/fonts/SourceSerif4-SemiBold.ttf";

export const LETRAS = {
  source: { nombre: "Source Sans", titulo: sourceBold, texto: [sourceRegular, sourceSemi, sourceBold] },
  jakarta: { nombre: "Plus Jakarta", titulo: jakartaBold, texto: [jakartaRegular, jakartaSemi, jakartaBold] },
  figtree: { nombre: "Figtree", titulo: figtree },
  nunito: { nombre: "Nunito", titulo: nunito },
  barlowSemi: { nombre: "Barlow", titulo: barlowSemi },
  barlow: { nombre: "Barlow angosta", titulo: barlow },
  serif: { nombre: "Source Serif", titulo: serif }
};
