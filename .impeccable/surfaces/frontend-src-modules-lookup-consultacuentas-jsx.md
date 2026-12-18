---
version: 1
slug: "frontend-src-modules-lookup-consultacuentas-jsx"
primary_target: "frontend/src/modules/lookup/ConsultaCuentas.jsx"
related_targets: ["frontend/src/modules/lookup/BuscarCuenta.jsx"]
---

# Buscar clave (marco de consulta)

Scope: la búsqueda de cuentas del marco de consulta (`ConsultaCuentas` → `BuscarCuenta.jsx`). Mode: Operate.

Audiencia y tarea: Comercialización y el supervisor de entregas (perfil Reclamos), en escritorio y en el teléfono, muchas veces al día. Escriben una clave, un abonado o un nombre y necesitan, en ese orden: cuánto debe la cuenta en Aguas, si la factura del ciclo ya se entregó y qué dice la Alcaldía. Después imprimen, guardan PDF, mandan por WhatsApp o abren una inspección.

Decisiones del usuario (2026-12-18): el saldo de Aguas va primero y en grande; la factura cuenta por ciclo de entregas (desde el último corte); Alcaldía va debajo, compacta. La pantalla tiene que ser rapidísima.

## Direction contract

THESIS: una sola hoja de cuenta que se lee de arriba abajo en un vistazo: quién, cuánto debe, si se le entregó la factura. Rechaza las dos columnas de igual peso (Aguas | Alcaldía) con encabezados de color que obligaban a comparar.

OWN-WORLD: el del marco de consulta: Geist, tinta #102f4d, fondo #f6f9fc, hoja blanca con filete #dce6ee y radio 14, azul #115db3 para la acción y el capital, ocre #c07c13 para intereses. Estados de la factura en fondos tenues (verde, rojo, azul, gris) con su icono; sin sombras fuertes ni encabezados pintados.

STORY: escribe y el resultado aparece sin parpadeo (lo anterior se atenúa, no se borra); ve el titular, el saldo y la factura; actúa con los botones de la misma hoja.

FIRST VIEWPORT: buscador ancho arriba con "Buscar clave" a la izquierda. Debajo, la hoja: titular (26 px) con abonado y clave copiables y acciones a la derecha; a la izquierda el saldo, "L" y centavos más chicos que el entero (64 px), la barra capital/intereses y su desglose; a la derecha el bloque de la factura del ciclo. Pie con servicios activos y fecha del padrón. Alcaldía, una franja debajo. Con varias coincidencias, una lista a la izquierda que se recorre con ↑ ↓ desde el buscador.

FORM: hoja de cuenta (extensión del marco existente, sin ronda de conceptos; estructura fijada por las respuestas del usuario). Exento del sorteo por alcance: es una extensión del marco de consulta ya establecido y el usuario fijó la estructura en sus respuestas del 2026-12-18 (1: saldo de Aguas primero y en grande; 2: factura por ciclo de entregas; 3: Alcaldía debajo, compacta). Seed: ninguno.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
