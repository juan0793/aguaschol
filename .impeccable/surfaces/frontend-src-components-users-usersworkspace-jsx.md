---
version: 1
slug: "frontend-src-components-users-usersworkspace-jsx"
primary_target: "frontend/src/components/users/UsersWorkspace.jsx"
related_targets: ["frontend/src/components/users/usuarios.css"]
---

# Usuarios y accesos

Mode: Operate. Audience: administración, en escritorio y de día. Job: encontrar a una persona, ver y cambiar su acceso, dar de alta a otra, y vigilar quién usa el bot de Telegram.
Constraints: conserva toda función previa (perfil, nombre, contraseña temporal, accesos adicionales, eliminar, autorizar/revocar/eliminar chats, consultas por día). Letra y azules de DESIGN.md. Código-led: no hay generación de imágenes.
User answers (2026-12-11): "Lista y ficha al lado"; "Sobrio con más profundidad". The user called the old screen cramped, flat, unordered and too long.

## Direction contract

THESIS: una bandeja con la lista del equipo y una hoja levantada encima, la ficha de la persona elegida. Refuses the stacked-cards admin page (hero, KPI tiles, form, detail, panel) it replaces.
OWN-WORLD: bandeja azul grisácea `#e9eff6`; hoja blanca con sombra suave con desplazamiento; banda azul profundo `#0b3f73` que identifica a la persona; la misma banda marca la fila elegida. Plus Jakarta Sans, tinta `#16283b`, azul `#1465d9` solo para acciones, ocre para lo pendiente, rojo solo para eliminar.
STORY: quién está, quién es esta persona, qué puede hacer; y en Telegram, quién consulta y cuánto.
FIRST VIEWPORT: todo cabe sin desplazar la página. Arriba, título de 24px, una frase con las cifras y la acción primaria a la derecha; pestañas Usuarios / Telegram. Debajo, la bandeja llena el alto: 340px de lista agrupada en línea / sin conexión y la hoja con banda de ~112px, datos de la cuenta a la izquierda y accesos y contraseña a la derecha. Signature: la marca azul profundo se desliza de una fila a otra y la hoja cambia con un fundido corto; el alta ocurre en la misma hoja y la banda escribe el nombre mientras se teclea.
FORM: lista y ficha al lado, elegida por el usuario entre tres estructuras; sin tirada (la estructura quedó fijada por el usuario en la pregunta previa). Seed key: none (user-pinned).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
