---
version: 1
slug: "s-clandestinos-components-fichasinbox-jsx-b0d3bb01"
primary_target: "frontend/src/modules/clandestinos/components/FichasInbox.jsx"
related_targets: ["frontend/src/modules/clandestinos/components/RitmoTrabajo.jsx","frontend/src/modules/clandestinos/styles/fichasBandeja.css"]
---

# Bandeja de Fichas (Clandestinos)

Scope: pestaña "Fichas" del módulo Clandestinos (`FichasInbox`, `RitmoTrabajo`). Mode: Operate.

Audience / task: personal de oficina, en escritorio, a diario. Tarea principal confirmada por el usuario (2026-11-27): preparar lotes de avisos (revisar plazos, marcar fichas, darles plazo, imprimir avisos y fichas técnicas). Panorama (ritmo, servicios) compacto y siempre visible. Filas compactas de dos líneas.

Constraints: todas las opciones y flujos actuales se quedan (búsqueda, barrio, etapas, guía, nueva ficha, ritmo con granularidad y barrios que filtran, aviso de plazos con filtro, servicios, seleccionar todas, comparar con Alcaldía, imprimir resumen, avisos y fichas técnicas, barra flotante, agrupación por periodo, paginación). Mundo heredado: lenguaje plano de análisis (`is-flat`) de DESIGN.md.

## Direction contract

THESIS: la bandeja es una mesa de despacho de avisos: lo que hay que mandar y cuándo vence manda; la estadística acompaña en una banda baja. Rechaza el apilado de secciones de igual peso que empuja la lista bajo el pliegue.

OWN-WORLD: blanco plano, filetes de 1px #dfe5ec, tinta #16283b, azul de medida #1465d9, tonos de etapa de `etapas.js`, rojo #b8323e solo vencido, ocre #986211 por vencer. Plus Jakarta Sans, cifras tabulares, sin pastillas de color de fondo en la lista.

STORY: el usuario ve en qué etapa está el trabajo, cuántas fichas vencen, las marca y lanza el lote sin desplazarse.

FIRST VIEWPORT: encabezado con título, alcance y buscador + barrio en una fila; franja de etapas con barra proporcional; panorama bajo de ~165px (ritmo | totales y barrios | servicios en barra apilada); barra de lote sin caja (seleccionar todas, aviso de plazos como línea-filtro, acciones en una fila); en la app a 1550 × 860 la cabecera de la lista queda a ~610px. Enmienda 2026-11-27 tras la revisión final: "antes de la mitad" no cabe con el panorama siempre visible, que el usuario eligió; se acortó de 238 a ~165px.

FORM: extensión de una superficie en un mundo establecido; sin ronda de conceptos (pedido preciso confirmado con preguntas). Seed: none.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
