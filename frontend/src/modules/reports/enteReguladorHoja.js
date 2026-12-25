// Resumen de trabajo realizado, para el ente regulador.
import { celda, num, plural } from "../impresion/documento";

const lista = (valores, tope, union) => (valores.length > tope ? `${valores.slice(0, tope).join(union)} y ${valores.length - tope} más` : valores.join(union));

export const hojaEnteRegulador = ({ subtitulo, jornadas, total, zonas, tiempo, tecnicos, responsable, ultimo, observaciones, mapa, puntos, usuarios, archivo }) => ({
  titulo: "Resumen de trabajo realizado",
  detalle: subtitulo,
  archivo,
  orientacion: "landscape",
  reportType: "ente-regulador",
  cifras: [[total, "Puntos GPS"], [jornadas.length, jornadas.length === 1 ? "Jornada" : "Jornadas"], [zonas, zonas === 1 ? "Barrio" : "Barrios"], [tiempo, "Horas de campo estimadas"]],
  secciones: [
    { columnas: 3, datos: [["Técnicos", tecnicos], ["Responsable de los datos", responsable], ["Último punto registrado", ultimo || "Sin puntos registrados"]] },
    mapa && { titulo: "Zona trabajada", imagen: { ...mapa, maximo: 92 } },
    {
      titulo: "Jornadas de trabajo", vacio: "Sin jornadas",
      columnas: [{ titulo: "Jornada", fuerte: true }, num("Puntos"), { titulo: "Tiempo" }, { titulo: "Barrios" }, { titulo: "Equipo" }, { titulo: "Tipos de punto" }, { titulo: "Claves y referencias" }],
      filas: jornadas.map((j) => [
        j.nombre, j.puntos, j.tiempo, lista(j.zones, 4, ", ") || "—", lista(j.creators, 3, ", ") || tecnicos, Object.entries(j.types).map(([tipo, n]) => `${tipo}: ${n}`).join(", ") || "—",
        celda(lista(j.claves, 5, ", ") || "—", { detalle: lista(j.references, 3, " · ") })
      ])
    },
    {
      titulo: "Muestra de puntos", detalle: `${plural(puntos.length, "punto", "puntos")} de ${total}; el sistema conserva todos`, vacio: "Sin puntos",
      columnas: [{ titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Jornada" }, { titulo: "Barrio" }, { titulo: "Tipo" }, { titulo: "Coordenadas", alinear: "mono" }, { titulo: "Referencia" }],
      filas: puntos.map((p, i) => [i + 1, p.clave, p.jornada, p.zona, p.tipo, p.coordenada, p.referencia])
    },
    {
      titulo: "Usuarios de la aplicación", vacio: "Sin usuarios",
      columnas: [{ titulo: "Nombre", fuerte: true }, { titulo: "Perfil" }, { titulo: "Cuenta", alinear: "suave" }, { titulo: "Último ingreso" }, num("Eventos")],
      filas: usuarios.map((u) => [u.name, u.role, u.username, u.latest, u.events])
    },
    observaciones && { titulo: "Observaciones", texto: observaciones }
  ],
  nota: "Las horas de campo se estiman con la hora del primer y del último punto de cada jornada."
});
