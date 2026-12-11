---
version: 1
slug: "frontend-src-modules-midia-midiaworkspace-jsx"
primary_target: "frontend/src/modules/midia/MiDiaWorkspace.jsx"
related_targets: ["frontend/src/modules/midia/miDia.css", "frontend/src/modules/midia/BandaAgua.jsx", "frontend/src/modules/reclamos/ReclamosCampo.jsx", "frontend/src/modules/reclamos/reclamosCampo.css"]
---

# Mi día (portada del técnico) y Reclamos en campo

Mode: Operate. Audience: técnicos y validadoras de campo, sobre todo en el teléfono, al sol y con una mano; también en la oficina. Job: saber qué tienen pendiente hoy y entrar a resolverlo en un toque.
Constraints: conserva todo lo que Reclamos ya hacía (responder, borrador, juntar e imprimir, buscar, ver los del equipo). La vista de la oficina no cambia. Letra y azules de DESIGN.md. Code-led: no hay generación de imágenes.
User answers (2026-12-11): al entrar, "Su día completo"; carácter "Vivo, con motivo de agua". The user called the old screen boring and hard to use.

## Direction contract

THESIS: una hoja del día cuya banda es el depósito del técnico: el agua sube con cada reclamo respondido, y debajo está, en orden fijo, lo que falta. Refuses the grid of identical KPI cards with icons.
OWN-WORLD: banda azul profundo `#0a3157` con agua `#1a68ad` y una regla limnimétrica (la de medir el nivel de un tanque) en el borde derecho; hoja blanca unida a la banda, filetes `#dfe5ec`, tinta `#16283b`, azul `#1465d9` para acciones, rojo y ocre solo para la espera.
STORY: quién soy y cómo voy; por dónde empiezo; qué más me toca; qué hago mañana.
FIRST VIEWPORT: banda de ~230px con el saludo, una frase que dice por dónde empezar y su botón; la regla marca "6 de 9". Debajo, las áreas pendientes como renglones: cifra grande, qué es y sus tres casos que más esperan, cada uno se abre de un toque. Las áreas sin pendientes se recogen en una línea al final. Signature: el nivel del agua, que sube al volver de responder.
FORM: hoja única con banda, elegida por la respuesta del usuario; sin tirada. Seed key: none (user-pinned).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
