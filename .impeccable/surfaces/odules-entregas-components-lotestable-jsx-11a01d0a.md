---
version: 1
slug: "odules-entregas-components-lotestable-jsx-11a01d0a"
primary_target: "frontend/src/modules/entregas/components/LotesTable.jsx"
related_targets: ["frontend/src/modules/entregas/pages/EntregasPage.jsx"]
---

# Anteriores · Control de entregas

Modo: Operate. Quien lo usa: la oficina en escritorio (revisa días pasados, busca un lote, imprime el acta de sobrantes) y, a veces, desde el teléfono.

Decisiones del usuario (2026-12-11): la pantalla debe filtrar por día, perder las transiciones toscas (al filtrar se vaciaba, las cifras saltaban a "…", el panel de filtros aparecía de golpe) y llevar una gráfica. Gráfica elegida: facturas por día (entregadas azul, no entregadas ocre encima, abiertas rayadas), y tocar un día filtra la lista a ese día.

## Direction contract

THESIS: Anteriores es el libro de turnos pasados de la misma sala de control que Hoy: una regla de días arriba y, debajo, los lotes agrupados por día. Rechaza el apilado de cifras en caja, botones de rango sueltos, filtros que aparecen de golpe y una tabla que se vacía en cada consulta.

OWN-WORLD: el mismo mundo de Hoy (Plus Jakarta Sans, azul `#1465d9`, azul profundo `#0b3f73`, ocre `#9a5b00`/`#c98a1c` solo para no entregadas, rayado gris para lotes abiertos, filetes `#dfe5ec`, hoja blanca de radio 14 px, cifras tabulares). Sin tarjetas dentro de la hoja.

STORY: Se elige el rango (control segmentado con indicador que se desliza). La gráfica muestra cada día del rango como una columna; tocar una columna (o elegir un día) filtra la lista a ese día y lo nombra en un chip que se quita. Las cifras del encabezado cuentan hasta su nuevo valor. La lista agrupa por día, con su encabezado (fecha, lotes, efectividad) y cada lote en un renglón; mientras carga se queda lo anterior atenuado y una línea fina recorre el borde de la hoja.

FIRST VIEWPORT: Escritorio: título "Lotes anteriores" con el rango en palabras y "Imprimir acta de sobrantes" a la derecha; control de rango; franja de cuatro cifras planas (entregadas de asignadas, no entregadas, efectividad, por cerrar); la gráfica de días a todo el ancho; barra de búsqueda/estado/más filtros; la lista por días. Teléfono: la gráfica se desliza con los días más recientes a la vista, las cifras en dos por dos y cada lote como tarjeta de dos líneas.

FORM: Regla de días y libro por día. Un solo momento de movimiento: las columnas crecen desde la base al cambiar el rango; el resto son transiciones de estado cortas.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
