---
version: 1
slug: "odules-entregas-components-hoyjornada-jsx-55d055d1"
primary_target: "frontend/src/modules/entregas/components/HoyJornada.jsx"
related_targets: ["frontend/src/modules/entregas/pages/EntregasPage.jsx","frontend/src/modules/entregas/styles/hoy.css"]
---

# Hoy · Control de entregas

Modo: Operate. Quien lo usa: la oficina (escritorio, de día, revisa cómo va el equipo; a veces desde el teléfono) y el técnico (teléfono en la calle, cierra su lote).

Decisiones del usuario (2026-12-11): Hoy muestra solo la jornada de hoy. El avance del mes se queda en Resumen; el acumulado anterior, los rangos y los filtros van a Anteriores; la tabla de lotes deja Hoy. Pestañas: 5 de operación a la vista y "Gestión" en un menú. En el teléfono importan las dos cosas: el técnico cierra su lote y la oficina mira al equipo.

## Direction contract

THESIS: Hoy es el turno de una sala de control: un medidor del día y su libro de novedades. Rechaza el apilado de tarjetas de avance, acumulado, cifras, filtros y tabla que repetían lo mismo tres veces.

OWN-WORLD: Mundo de la app (Plus Jakarta Sans, azul `#1465d9`, azul profundo `#0b3f73`, ocre `#9a5b00` solo para no entregadas, rayado gris para en ruta). Una sola hoja blanca con filetes `#dfe5ec`, sin tarjetas dentro de tarjetas. Medidor de arco de un solo trazo con tres tramos. Bitácora en renglones con la hora en cifras tabulares a la izquierda y un punto en una línea vertical.

STORY: Al entrar se entiende cuánto va del día y qué falta (lo que sigue en ruta, con Cerrar lote a mano). Después se lee qué pasó y cuándo. Tocar a un técnico filtra la bitácora a él; tocar un renglón abre el lote.

FIRST VIEWPORT: Escritorio: hoja de dos columnas 5/7. Izquierda: fecha, medidor (porcentaje grande en el arco, "472 de 490 confirmadas"), y un renglón por técnico con nombre y cifra juntos y barra debajo. Derecha: "En ruta" (lotes abiertos con Cerrar lote) y la bitácora con hora. Teléfono: medidor compacto en horizontal, el lote propio por cerrar primero si es técnico, luego técnicos y bitácora.

FORM: Medidor y bitácora del día, posición 7 de la lista ordenada, elegida por el usuario. Seed key 6f033e6b.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
