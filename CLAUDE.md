## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Nota para Claude: QA de Control de entregas (2026-10-08)

- Los formularios de lote y cierre conservan borradores por usuario y registro en `sessionStorage`; si falla el envío, se recuperan dentro de la misma pestaña. `sessionStorage` se borra al cerrar la pestaña y no sincroniza entre dispositivos. El cierre avisa por filas nuevas, sobrantes, observación y texto pegado.
- El reintento es manual a propósito: las escrituras de entregas todavía no tienen clave de idempotencia y una interrupción de red o un error 5xx puede ocultar un guardado exitoso. Antes de volver a enviar, revisa el lote; el cierre exige reabrir la captura y vuelve a pedir confirmación de duplicados.
- El avance no presenta el estado vacío junto a un error; el encabezado ya no informa "Todo guardado" para Entregas. En móvil, la pestaña de pendientes usa "Pend." con nombre accesible completo y la barra respeta el área segura.
- Se ajustaron etiquetas y plurales en el cierre, el corte del ciclo y el reparto. Verificado: `npm run test:entregas` (35 aprobadas) y `npm run build` (correcto; Vite conserva el aviso de chunks grandes).
- Actualizado el 2026-10-08: la integración de backend se ejecutó contra MySQL local y pasó. Sigue pendiente una revisión en un dispositivo iOS real.

## Nota para Claude: continuación de QA de Puntos GPS (2026-10-08)

- Se completó el CSS faltante de Puntos GPS y se verificó el visor en Chrome móvil a 390 × 844. La banda de coordenadas queda bajo la barra de la app; atribución y escala del mapa quedan encima de la hoja inferior.
- La cola combina IndexedDB con el respaldo local aunque IndexedDB vuelva a estar disponible, prefiere la copia más reciente y no confirma un punto ni sus cambios si no se pudieron guardar localmente. El indicador distingue puntos por enviar, rechazados y falta de señal.
- Al fallar sin red la edición de un punto ya enviado, conserva el borrador en `sessionStorage`, por usuario y punto. Para recuperarlo en la misma pestaña, vuelve a abrir ese punto y reintenta con conexión; no se envía automáticamente.
- Se corrigieron plurales, acentos y mensajes del mapa sin señal. Si no se baja ningún cuadro del mapa, la zona no aparece como guardada. El selector de tipo ahora responde a flechas y los botones de deshacer/detalles y la manija móvil tienen mayor área táctil.
- Verificado: 11 pruebas dirigidas de cola, recuperación, mosaicos y zonas offline; `npm run build` y `git diff --check` correctos. La compilación mantiene el aviso existente de chunks mayores a 500 kB.
- Revisión real en iOS sigue pendiente porque el entorno de trabajo es Linux. En la captura web, los mosaicos y algunas llamadas API no cargaron (`Failed to fetch`); la verificación visual confirma la composición, no la disponibilidad de los servicios de mapa.

## Nota para Claude: PWA de Control Aguas (2026-10-10)

- Se agregó `frontend/public/manifest.webmanifest`, iconos 192×192, 512×512 y Apple touch, y `frontend/public/sw.js`. `frontend/src/main.jsx` registra el service worker en producción.
- El service worker precarga el shell y las dependencias estáticas iniciales, y guarda recursos de `/assets/` y `/icons/`. Excluye `/api` y `/uploads` para no persistir respuestas ni fotos privadas.
- `frontend/server.js` sirve el MIME de `webmanifest` y usa `no-cache` para el HTML, manifiesto y service worker. Solo `/assets/` (con hash) es `immutable`; iconos y demás archivos de `public/` usan `max-age=86400`.
- La app se renombró de "App Clandestinos" a "Control Aguas", el mismo nombre del login. Las cachés usan el prefijo `controlaguas-`. El service worker pide los iconos primero a la red y limita `controlaguas-assets-v1` a 160 entradas, borrando las más antiguas.
- Verificado en Chrome con `node frontend/server.js` (`frontend-prod` en `.claude/launch.json`): el service worker queda activo y controla la página, el shell precarga 14 recursos y los encabezados de caché son correctos.
- Verificado: `node --check public/sw.js`, parseo del manifiesto y `npm run build` correctos. Vite aún informa bundles mayores de 500 kB. No se ejecutó la suite de tests.
- Alcance offline: carga el shell de la app; búsquedas, registros y fotos requieren conexión. La instalación se ofrece desde el menú del navegador al publicar por HTTPS.
- Graphify code-only actualizado: 4,870 nodos y 12,373 relaciones. No se analizaron 10 archivos SQL porque falta `tree_sitter_sql`; refrescar nombres de comunidades con IA requiere una clave de proveedor.

## Nota para Claude: verificación sin conexión (2026-10-15)

- `sw.js` (cachés v5) precarga también los módulos de `import()` dinámico (Reclamos, Inspecciones, Entregas, Fichas, mapa), salvo lo pesado de oficina (`NO_PRECARGAR`: PDF, Planos, MapLibre). Se repite cuando llega un `index.html` nuevo y borra lo de versiones viejas: cada despliegue cambia los hash sin cambiar `sw.js`.
- `lazyWithRetry` devuelve el aviso "Esta pantalla no se pudo abrir" en vez de dejar la app en blanco cuando un módulo no se puede bajar.
- "Guardar zona" se cancelaba sola: el efecto de `OfflineZonesPanel` dependía de `onClose` (nuevo en cada render). Arreglado.
- Verificado en local con `frontend-prod` apagando servidores: el técnico entra sin red, el mapa usa la zona guardada (y amplía el detalle), Reclamos abre y dice "Sin conexión", un punto marcado sin red se envía solo al volver la conexión. Las sesiones de administrador y de prueba de perfil siguen exigiendo validar en línea (se quedan en "Validando sesión…" sin red).

## Nota para Claude: informe de campo de varias jornadas (2026-10-16)

- "Generar documento" de Reportes de levantamiento tiene el paso "Jornadas" para Técnico con coordenadas y Censo: se marcan varias, los barrios se suman entre días y la salida pasa a PDF (Imprimir y Vista previa quedan solo para una jornada). El Resumen ligero sigue siendo de una jornada.
- El PDF de técnico y censo sale de `modules/reports/fieldReportPdf.js` (una o varias jornadas): encabezado con la(s) jornada(s), resumen por tipo y por jornada, cada día en su propia hoja, filas que no se parten, "Página X de Y" y nombre de archivo con la fecha de la jornada. Sin columna "Marca" ni recuadro "Mapa no disponible".
- Los datos de otras jornadas se arman con `utils/mapReportBuilder.js` (el mismo que usa `useMapReportData`) y `loadReportJornadas` en `createMapReportPrinters.js` (puntos por `/map-points?date=` y contexto por `/map-points/context`). Textos de fechas y unión de barrios en `utils/informeJornadas.js` (con pruebas).
- Verificado en local con 24 puntos de prueba en tres jornadas: técnico de 3 jornadas (7 hojas), censo de varias jornadas y técnico de una jornada. La impresión HTML de una jornada no cambió.
- Mapa: la captura `captureReportMapImage` nunca funcionó en la pantalla actual (`reportMapCaptureRef` no está conectada a ningún elemento). Ahora `utils/reportMapImage.js` dibuja el mapa: encuadra los puntos, usa los mosaicos de `/api/map-tiles` con la caché de Puntos GPS y pinta cada punto con la figura de su tipo (o el color del día). Va en el técnico y en el censo (general en la hoja 1 y uno por día; en el censo, vertical, debajo del resumen y a todo el ancho), en la impresión HTML de una jornada de ambos y en el Ente regulador. Un mapa adjunto en Configurar tiene prioridad.

## Nota para Claude: velocidad del informe de varias jornadas (2026-10-19)

- La lentitud venía de `/map-points/context`: consultaba Nominatim punto por punto (hasta 120, en serie y sin caché duradera), y el diálogo "Generar documento" repetía la carga de todas las jornadas en cada casilla marcada y otra vez al descargar.
- `mapPointContextService.js` ahora guarda cada respuesta en la tabla `map_point_contexts` (celda de ~11 m, 4 decimales), usa una sola cola a 1 consulta/s (política de Nominatim), espera como máximo 6 s y omite lo que falte (el barrio sale de la clave); la cola sigue llenando la caché en segundo plano. Al crear un punto se deja su consulta en cola.
- En el frontend, los puntos por jornada se conservan 2 minutos y solo se piden contextos desconocidos; la descarga reusa las jornadas que el diálogo ya cargó; mapas, padrón y módulos de PDF se preparan a la vez, y el botón muestra el paso en curso.
- Verificado: 4 pruebas nuevas del servicio, `npm test` del backend (295), `npm run build`, y medición contra MySQL local con puntos sintéticos (en frío 6 s y el resto en segundo plano; con caché, instantáneo). No se probó el diálogo con sesión iniciada.

## Nota para Claude: mapa de cada barrio con folios (2026-10-19)

- El PDF de técnico y censo (una o varias jornadas) numera cada punto con un folio único del informe (`foliosDelInforme` en `modules/reports/utils/etiquetasMapa.js`: jornada → barrio → punto). La columna "#" muestra ese folio.
- Con la casilla "Mapa de cada barrio" (activada por defecto en "Generar documento"), cada barrio abre con su mapa ampliado: cada punto es una etiqueta con su folio, del color de su tipo; si dos se enciman, `ubicarEtiquetas` corre la etiqueta y la une al sitio exacto con una línea. Al lado (técnico) o debajo (censo) va un resumen: rango de folios, puntos, claves, cajas, precisión y puntos por tipo.
- `dibujarMapaPuntos` acepta `etiquetaDe` y en ese modo acerca hasta zoom 20, ampliando mosaicos de zoom 18. Los mapas de barrio se dibujan de cuatro en cuatro.
- Verificado con una página de prueba temporal (puntos sintéticos en Choluteca, 3 barrios en 2 jornadas, técnico y censo, 7 hojas cada uno) renderizada con PyMuPDF; pruebas de `etiquetasMapa` y `npm run build`. No se probó con sesión iniciada ni con datos reales; la impresión HTML de una jornada no lleva estos mapas.
- 2026-10-19, con datos reales (14–16 oct, 508 puntos): el informe daba 401 "barrios" y 412 hojas. El código 113 (Residencial Montelimar 1 y 2 en el padrón) no está en el catálogo de barrios, los técnicos escriben claves como "113-112-06" (manzana de 3 cifras, no está en el padrón) y los puntos sin clave tomaban su descripción como barrio. Ahora `getMapReportBarrioCode` toma el código también de esas claves, un código fuera del catálogo agrupa como "113 - Sin nombre en el catálogo", y `zonasDePuntos` (mapReportBuilder) une cada punto sin clave al barrio del punto con clave más cercano (≤ 250 m). Resultado: 5 zonas y 42 hojas. `extractClaveFromText` no se tocó (lo usa la búsqueda de deuda).
- Barrios grandes: `dividirEnHojas` parte el barrio en hojas del mapa a zoom 19 (norte→sur, oeste→este); dentro de cada hoja el orden es por clave. Los folios siguen ese orden, cada hoja tiene su mapa y la tabla lleva el subtítulo "Hoja k de N · folios a al b".
- Falta registrar el código 113 en el catálogo de barrios para que salga con nombre.

## Nota para Claude: informe de campo por láminas (2026-10-19)

- El PDF de técnico y censo se ordena por zona, no por día: `unirBarrios` junta un barrio trabajado en varias jornadas (el día queda en `__dia`) y `armarLaminas` lo parte en láminas L1, L2… (`dividirEnHojas` a 1800 × 800 px y zoom 19; una hoja con menos de 12 puntos se une a la vecina si caben a un zoom menos). Folios: barrio → lámina → clave.
- Hoja 1: datos, puntos por tipo y por jornada, índice de láminas y el mapa general con un recuadro por lámina (`marcos` en `dibujarMapaPuntos`). En vertical (censo) el mapa va antes de las tablas.
- Cada lámina: rótulo, tipos presentes, mapa a todo el ancho (se achica hasta el 70 % si así cabe) y su tabla de una línea por punto: # · Clave · Tipo (punto de color) · Descripción (sin la clave del inicio; con "Ref.:" si hay) · Coordenadas · ± m · Fecha (censo: clave/abonado y nombre en padrón). Ya no hay portada por día ni "Referencia cercana" por fila (va una vez en el encabezado del barrio).
- "Imprimir" de técnico y censo usa el mismo PDF: se carga en un iframe oculto y llama a `print()`; si falla, se descarga. Las versiones HTML de impresión de esos dos se quitaron.
- Con los 508 puntos reales del 14 al 16 de octubre: técnico 49 → 28 hojas, censo 22. No se vio el diálogo de impresión del sistema (el panel del navegador no lo muestra).

## Nota para Claude: pantalla Pozos (2026-10-20)

- Menú "Pozos" en Territorio, solo administración y Gerencia (`/pozos`, vista `pozos`, `modules/pozos/`). Es solo consulta y usa la bandeja plana del sistema (`cl-module is-flat`, como Fichas):
  - búsqueda (acepta "032"), Colonia y Lista/Mapa;
  - pestañas Todos / En uso / Con calidad medida / Fuera del valor guía / Por revisar;
  - franja de métricas de las mediciones;
  - tabla indexada de 20 filas con orden por columna;
  - ficha en `cl-drawer` (`PozoDetalle.jsx`, con mapa Leaflet y flechas ← →).
- Detalles del diseño en DESIGN.md, sección "Pozos".
- Datos:
  - el archivo es `backend/data/pozos-choluteca.json`, generado del shapefile "Pozos Choluteca Part1" con `backend/scripts/convertir_pozos_shp.py` (Python de QGIS);
  - un 0 en una medición se guarda como null;
  - `GET /api/pozos` (`pozosRoutes.js`, `pozosService.js`) usa `requireRoles("admin","gerente")` y está en la lista cerrada de `managerAccess.js`;
  - el servicio vuelve a leer el JSON cuando cambia su fecha de modificación y devuelve `actualizado`.
- Actualización sin F5: la pantalla consulta cada 60 s y al volver a la pestaña, en silencio. Solo reemplaza los datos si cambió `actualizado`.
- 65 pozos reales: Pchol.-032 trae la Y con un dígito de más (no va al mapa) y 18 códigos se repiten en pozos distintos.
- Verificado:
  - pruebas de `pozosService` (3) y `pozosFiltros` (10);
  - `npm test` del backend (298);
  - `npm run build`;
  - `frontend/qa-pozos.html` (datos de prueba) capturado a 1440 y 390 px;
  - revisión del agente de diseño de impeccable: en la segunda ronda, 6 de 8 arreglos resueltos; los 2 parciales (TDS en el teléfono y el registro en DESIGN.md) se corrigieron después, sin tercera revisión.
- No se probó con sesión iniciada.

## Nota para Claude: saldo de sobrantes y avisos al técnico (2026-10-21)

- Administración y Gerencia ven el saldo del padrón de cada documento no entregado: total, capital (`valor`) y mora (`intereses`). Se busca primero por número de abonado y, si no aparece, por clave (una clave base solo cuenta si apunta a un único inmueble). Reglas puras en `services/entregasSaldoRules.js` (con pruebas); el índice se rehace al cambiar `getMasterVersion()`. El técnico y el operador nunca reciben montos.
- Dónde se ve: detalle del lote (tarjeta "Saldo de lo no entregado" con total, capital, mora, pendiente de entregar y documentos sin padrón; monto por fila), columna "Saldo no entregado" en Lotes/Anteriores, columna "Saldo" en la bandeja de No entregadas y bloque de saldo en el detalle del documento. Los cancelados no suman.
- Avisos: `POST /api/entregas/no-entregadas/:id/avisos` (admin y gerente; nunca en modo de prueba de rol). Plantillas en `PLANTILLAS_AVISO`, nota opcional (obligatoria en "Otro"); el texto no lleva montos. Va a la campana del usuario del responsable del lote y queda en `entrega_documento_avisos` (se borra con su documento o lote). Al tocarlo se abre `#entregas/pendientes?documento=ID`. Es la única escritura permitida a Gerencia (`MANAGER_WRITES` en `managerAccess.js`).
- Parpadeo: `NoEntregadaDetalle` recargaba el documento en cada redibujo de la página (su carga dependía de `onClose`, nuevo en cada render) y cada foco de la ventana traía una configuración nueva que redibujaba todo. Medido: 3 regresos de foco causaban 25 recargas y 17 destellos de "Cargando seguimiento…"; ahora 0. La configuración refrescada se conserva si no cambió y personal/resumen solo se cargan la primera vez.
- Verificado: `npm test` del backend (305), `npm run test:entregas` contra MariaDB temporal en 3317 (incluye saldo, permisos y aviso), `npm run build`, y en el navegador con datos de prueba: admin y gerente ven montos, gerente envía el aviso, el técnico lo recibe y abre el documento sin ver montos; revisado a 800 y 390 px. No se probó con datos reales ni en iOS.

## Nota para Claude: Pozos con Resumen y Análisis (2026-10-21)

- A partir de un mockup de ChatGPT, solo con datos reales (el usuario eligió ese alcance): sin "Nuevo pozo", "Editar", fotos, historial ni fecha por pozo, porque el JSON del shapefile no los tiene.
- "Ver como" pasa a Resumen · Lista · Mapa · Análisis (Resumen al entrar). Filtros nuevos Calidad y "Le falta"; columna Calidad en la lista; mapa pintado por calidad; ficha con escala del valor guía y "Falta levantar"; "Exportar CSV" de los pozos filtrados. La franja de promedios se movió a Análisis.
- Gráficos en `modules/pozos/PozosGraficos.jsx` (HTML/SVG, sin librería). Cálculos en `pozosFiltros.js` (`calidadDe`, `DATOS`, `histograma`, `hallazgos`, `pozosCsv`…), con pruebas (14). Detalle visual en DESIGN.md, sección Pozos.
- Verificado con `frontend/qa-pozos.html` (datos de prueba) a 1180, 800 y 390 px, detector de impeccable sin hallazgos y `npm run build`. No se probó con sesión iniciada ni con los 65 pozos reales; no hubo revisión del agente de diseño.
- Despliegue: el 2026-10-21 Railway no desplegó `eb09488` ni `42a12e2` (GitHub solo registra despliegues de Vercel para esos commits); www.controlaguas.com seguía con el bundle anterior. Hay que lanzarlo a mano en Railway o revisar su integración con GitHub.
- Informes de Pozos (mismo día): "Descargar" reúne Inventario, Fichas técnicas, Calidad del agua y Plan de levantamiento en PDF, más el CSV; la ficha de un pozo también sale desde su cajón. Se arman en `pozosPdf.js` (jsPDF + autotable, pruebas en `pozosPdf.test.mjs`, `npm run test:pozos` 16) y `informesPozos.js` dibuja los mapas con `dibujarMapaPuntos` (ahora acepta `colorDe` también para las etiquetas). Revisados con los 65 pozos reales generados en Node (sin mapas) y en `qa-pozos.html` interceptando la descarga (con mapa, sin mosaicos). Con los datos reales: inventario 4 hojas, calidad 2, levantamiento 13 (una por colonia). No se probó con sesión ni con los mosaicos reales.
- Bug del mapa encima de la ficha (mismo día): al abrir un pozo desde la vista Mapa, los puntos, el zoom y Satélite/Calles del mapa de fondo se pintaban sobre el cajón (capa 100), porque Leaflet usa capas 400–1000 sin contenedor que las encierre. `.pz-mapa` ahora lleva `isolation: isolate`; verificado en `qa-pozos.html` (0 de 41 marcas del fondo por encima de la ficha).

## Nota para Claude: lectura química de los pozos (2026-10-21)

- Investigado por un agente de ciencia (norma leída del PDF de FAOLEX, OMS 4.ª ed., USGS) y comprobado con los datos: Acuerdo 084/1995, cuadro 3, recomienda pH 6.5–8.5, temperatura 18–30 °C, conductividad 400 µS/cm y cloro residual libre 0.5–1.0 mg/L (máximo 5); TDS máximo 1000 mg/L. pH, temperatura y conductividad son valores recomendados, no máximos. Salinidad y oxígeno disuelto no están regulados.
- El TDS y la salinidad los calcula el equipo a partir de la conductividad (TDS = SPC × 0.65; compensación 1.91 %/°C, los valores por defecto de YSI). La conductividad "a/b" trae la de 25 °C (SPC) y la de la muestra, en cualquier orden; `conductividadDe` toma como SPC el número que cuadra con el TDS. Cuadra en 27 de 31 pozos; Pchol.-007, -031, -033 y -034 quedan como dato por revisar.
- `modules/pozos/pozosQuimica.js` (pruebas en `pozosQuimica.test.mjs`; `npm run test:pozos` 20): `PARAMETROS` y `lecturaDe` (veredicto, regla y significado), `revisionesDelDato` (conductividad o salinidad que no cuadran, pH < 5.5 o > 9, temperatura > 35 °C, OD > 110 %), `especiacionCarbonato` y `curvaCarbonato` (pKa de Plummer y Busenberg, 6.35/10.33 a 25 °C y 6.32/10.27 a 33 °C). Con los datos reales, 12 pozos tienen algún aviso.
- `PozoQuimica.jsx` es el panel. La ficha PDF muestra la conductividad como "N µS/cm" (la de 25 °C).
- No se muestran iones, metales, bacterias, dureza ni índice de Langelier porque no se midieron. El pie del panel lo dice. El cloro de 0.02–0.1 mg/L en agua cruda se lee como "no detectado" (límite del método DPD).
- Verificado en `qa-pozos.html` a 800 y 390 px (datos de prueba), detector de impeccable sin hallazgos y `npm run build`. No se probó con sesión iniciada.

## Nota para Claude: Inspecciones, clave visible y aviso de repetidas (2026-10-22)

- La bandeja "Requieren acción" (`InspeccionesResumen.jsx`) muestra la clave catastral (mono, en negrita) con el número de inspección, el número de abonado junto al nombre (en su propia línea en pantallas angostas) y "motivo · barrio". El backend la arma en `getResumenInspecciones` y envía `clave_catastral`, `inspeccion_general`, `abonado_numero`, `barrio_snapshot` y `repeticion`.
- Una clave puede tener varias cuentas. `services/inspeccionesRepeticion.js` (`repeticionesDe`, `mismaCuenta`; 6 pruebas) devuelve `repetidas` (abiertas de la misma cuenta, o cuando alguna es general de la clave), `otras_cuentas` (abiertas de otras cuentas: solo referencia) y `ultima_finalizada` (de la misma cuenta). Una clave sin dígitos distintos de cero ("00-00-00-00") no cuenta.
- Por defecto la bandeja agrupa por clave ("Agrupar por clave" / "Solo por antigüedad", guardado por navegador en `localStorage`): una clave con varias inspecciones abiertas tiene un encabezado con barrio, "N abiertas · una sola cuenta / N cuentas" y "Posible inspección repetida" en ocre si corresponde; sus filas van sangradas con una guía de 1 px (en el teléfono, una tarjeta con las suyas dentro). Los grupos siguen el orden de su inspección más antigua. Arriba se cuentan las posibles repetidas. La columna Técnico pasó a 184 px para que el nombre no se corte.
- Avisos por fila: "Repite a INS-… (misma cuenta / una general de la clave)" en ocre; "Otra cuenta en esta clave" en azul claro solo en la vista sin agrupar; "Inspeccionada antes" en gris.
- Nueva inspección: al encontrar la clave consulta `/inspecciones?clave=` (filtro parcial, se queda con las exactas) y avisa según la cuenta elegida: "Esta cuenta ya tiene una inspección abierta…" (ocre) u "Otras cuentas de esta clave tienen N abiertas (no es la misma visita)" (azul claro). No bloquea la creación.
- Banco de prueba: `frontend/qa-inspecciones.html` (`src/qa/inspeccionesPreview.jsx`, datos ficticios con claves 99-…). Verificado a 1180 y 390 px; `npm test` del backend y `npm run build`. No se probó con sesión iniciada.
- El detector de impeccable marca una franja lateral de 4 px en `.ins-drawer .ins-identity::before` (inspecciones.css): ya existía y no se tocó.

## Nota para Claude: Reclamos sin huecos y Resumen de Pozos compacto (2026-10-22)

- Reclamos (`reclamos.css`): la grilla pasa a "buscar equipo" / "lista equipo"; "Por técnico" es lateral y fija (`position: sticky`, alto máximo de la ventana con su propio desplazamiento). Antes la lista esperaba a que terminara "Por técnico" y quedaba un hueco grande bajo el buscador. Bajo 1080 px vuelve a una columna con el equipo al final. Banco nuevo: `frontend/qa-reclamos.html` (`src/qa/reclamosPreview.jsx`, datos ficticios).
- Pozos, vista Resumen: franja compacta de cuatro paneles (`pz-tablero is-compacto`; "Uso y calidad" con `FranjaCalidad`) y la tabla de la Lista debajo, en la misma vista. Los filtros de los paneles filtran la tabla sin cambiar de vista. Teléfono: paneles deslizables con `scroll-snap`. Barras, franjas e histogramas crecen al entrar y transicionan al filtrar; el largo de barras y columnas es `transform: scale(var(--escala))` (no `width`/`height`) para no recalcular la página, y la animación de entrada usa `backwards` para que después actúe la transición.
- Verificado en los bancos a 1600, 1440 y 390 px: en Reclamos la lista empieza 16 px bajo el buscador; en Pozos los paneles miden 295 px y la tabla muestra 6 pozos sin bajar (1600 × 1000). `npm run build` correcto. No se probó con sesión iniciada.

## Nota para Claude: impresión de Reclamos en blanco (2026-10-22)

- Causa: `clandestinos.css` imprimía con `body * { visibility: hidden }` sin condición y esa hoja queda cargada al abrir Fichas, Pozos o Reportes; después, la ficha de Reclamos (portal `.rc-imp-portal`) salía invisible y la hoja en blanco.
- Arreglo en el origen: la regla ahora es `body:where(:has(.cl-print-preview)) *`, solo con la vista previa de fichas abierta; `:where()` conserva la prioridad original para que `.cl-print-preview` siga ganando. Además, `reclamosImpresion.css` devuelve la visibilidad a su portal (como el acta de Entregas).
- Verificado en `qa-reclamos.html` cargando `clandestinos.css` y aplicando todas las reglas `@media print` como hoja normal: ficha de Reclamos visible (antes `hidden`); con la vista previa de fichas, la vista previa visible y el resto oculto, como antes. No se vio el diálogo de impresión real.

## Nota para Claude: abonados de un barrio con doble clic (2026-10-27)

- En Consultas del padrón, "Todos los servicios" y "Por servicio": doble clic (o Enter con la fila enfocada) en un barrio abre `tabs/AbonadosBarrio.jsx`, un panel lateral con todos sus abonados (`/claves/services/barrio-accounts`, el mismo de la pestaña Barrios). Busca por nombre, abonado o clave sin importar acentos; desde "Por servicio" también filtra "Con <servicio>". Imprimir y Guardar PDF salen con lo filtrado (`imprimirAbonadosBarrios`). La casilla de selección no abre el panel.
- El panel se monta con `createPortal` dentro de un `div.pq-workspace` para heredar los estilos del módulo (`.pq-abo-*` en `requests.css`).
- Lentitud (mismo día): el panel tardaba ~7.5 s en producción con 6 consultas del mismo barrio, aunque el servidor responde en 0.2–0.7 s. La carga dependía de `model`, que la app arma de nuevo en cada redibujo, y cada redibujo cancelaba la consulta en curso. Ahora usa `apiFetch` por `useRef` y guarda lo leído de la versión vigente del padrón (`leerGuardado`/`guardarLeido`, por fecha `source.updated_at` y barrio): una sola consulta, y reabrir es inmediato. Si cambia la fecha se descarta todo; sin fecha no se guarda. Cada respuesta queda marcada con su llave (versión y barrio) y una que llega tarde se descarta, sin mostrarse ni guardarse; además el panel se monta con `key={barrio}`.
- Saldo: en el padrón `total` = `tarifa` (campo `valor`, capital) + `intereses` (comprobado en 2,751 cuentas reales de 3 barrios). El panel lo muestra como desglose ("L 187.00 capital + L 72.25 intereses") y el pie "saldo L X (L a capital + L b intereses)"; nunca se suman otra vez. Un interés negativo (saldo a favor, 15 de 1,237 en Cabañas) se escribe "− L 0.40 intereses", no "+ -L". La impresión y el PDF del panel llevan Capital, Intereses y Saldo total (`conDesglose` en `imprimirAbonadosBarrios`); la pestaña Barrios sigue solo con Saldo.
- Estado de cuenta y pantalla trabada (mismo día): con el panel abierto, la vista previa de impresión quedaba sin responder. El efecto que pone `inert` el fondo dependía de `onClose` (nuevo en cada redibujo de la app): en cada redibujo volvía a recorrer `<body>` y dejaba inerte la vista previa recién abierta, y además movía el foco. Ahora corre una sola vez (`onClose` por ref) y Escape solo cierra el panel si es la capa de arriba. El banco tiene `window.__redibujar()` para reproducirlo. La ficha de un abonado pasó a `requests/estadoCuenta/`: `estadoCuentaDatos.js` (datos comunes, 2 pruebas), `EstadoCuentaImpresion.jsx` + `estadoCuenta.css` (portal fuera de pantalla, `body.pq-ec-imprimiendo` y `window.print()`, como Reclamos) y `estadoCuentaPdf.js` (jsPDF, mismo diseño). Se quitó `imprimirAbonado` de `padronInformes.js`.
- Rediseño (mismo día, tras crítica de impeccable 21/40, ver `.impeccable/critique/`): saldo del barrio arriba con barra capital/intereses, orden por mayor saldo, filtro Con deuda / Al día / A favor, columnas fijas de 48 px, servicios como iconos en posición fija, filas-botón con flechas y ficha en la fila con "Imprimir estado de cuenta" (`imprimirAbonado` en `padronInformes.js`), PDF y copiar clave. La lista impresa lleva filtro y fila de totales. Fondo `inert` mientras el panel está abierto; filas con `content-visibility: auto`. La lista se dibuja por tandas (`TANDA` = 120, de 240 en 240 al bajar, con `IntersectionObserver` y "Mostrar N más"): con todas las filas e iconos, Cabañas (1,460) armaba 64,293 nodos y tardaba 833 ms en dibujar desde la caché en producción. Totales, filtros e impresión usan la lista completa. En el banco, `window.__abonadosPorBarrio = 1500` simula un barrio grande. Reglas puras en `utils/abonadosBarrio.js` (4 pruebas): estado del saldo, búsqueda de clave sin guiones, orden y resumen. Detalle visual en DESIGN.md.
- Banco `tests/padron-servicios.jsx`: `window.__demoras`, `window.__registro` y `window.__actualizarPadron()` para probar carreras y cambio de padrón. Verificado ahí: 6 redibujos durante la carga → 1 consulta; reabrir → 0; padrón nuevo (cerrado o durante la carga) → solo la versión nueva; cambiar rápido de barrio (cerrar/abrir o Enter en otra fila) → nunca se mezclan.
- Verificado en `tests/padron-servicios.html` (datos ficticios) a 1008 y 375 px: abre, filtra, Escape y ✕ cierran y devuelven el foco a la fila, el PDF se genera; `npm run build` correcto. No se probó con sesión iniciada ni con el padrón real.

## Nota para Claude: pantalla Descartes de Entregas (2026-10-28)

- La pestaña "Descartes" (`#entregas/descartes`, administración y Gerencia) ya existía como vista; se rehízo como pantalla propia. En el teléfono queda en "Más" (la barra lleva 4 pestañas y "Más").
- `GET /api/entregas/descartes` ahora manda `items` (todo lo sin entregar del ciclo, del día más reciente al más viejo y los repetidos primero dentro de cada día) y `responsable_id`; `dia` y `repetidos` siguen igual. La pantalla filtra en el navegador; si un servidor viejo no manda `items`, usa `dia.items`.
- Filtros: búsqueda (abonado, clave con o sin guiones desde 6 cifras, nombre sin acentos), barrio, técnico, "Solo repetidos", "Todo el ciclo" o un día de la franja, e "Ir a un día" (fuera del ciclo cargado pide ese ciclo). La franja cuenta con todos los filtros menos el día. Cifras, "Por técnico" y "Por barrio" (columna lateral fija; tocar una fila filtra) y "Abonados repetidos en el ciclo" siguen a los filtros. La lista dibuja de 100 en 100.
- Reglas puras en `modules/entregas/utils/descartes.js` (7 pruebas, en `npm run test:entregas` del frontend).
- Imprimir: `print/DescartesPrint.jsx` en portal (`.ent-acta-portal` + `body.ent-imprimiendo-acta`, como el acta de sobrantes) con `window.print()`. PDF: `print/descartesPdf.js` (jsPDF + autotable). Ambos llevan los filtros en palabras, cinco cifras, totales por técnico y por barrio con fila Total, y la lista con fila Total. La columna que el filtro deja con un solo valor (fecha, barrio o técnico) no se repite.
- Banco: `frontend/qa-descartes.html` (monta toda la página de Entregas; `?documentos=1500`, `window.__registro`, `window.__redibujar()`). Verificado a 1440 y 390 px: una consulta por ciclo, redibujar no consulta, con 1,500 documentos cada filtro tarda ~45 ms; PDF generado en el banco (260 documentos, 13 hojas) y en Node (revisado con PyMuPDF). `npm test` del backend (314), `npm run test:entregas` del frontend (44) y `npm run build` correctos.
- No se corrió la integración del backend (`npm run test:entregas` de la raíz necesita la MariaDB temporal del 3317; además no cubre descartes). No se vio el diálogo de impresión real ni se probó con sesión iniciada o datos reales.
- Rediseño del mismo día con impeccable (crítica 24/40 en `.impeccable/critique/`, revisión de diseño y detector en paralelo; el usuario eligió corregir los 5 problemas, el modo por abonado en la lista y "repetido" en rojo sin fondo):
  - Título "Descartes" sin etiqueta encima (h2; los totales son h3). El ciclo va en una línea, sin filete lateral; si "Ir a un día" lleva a otro ciclo, la línea queda en ocre con "Volver al ciclo actual", "Limpiar" también vuelve y la pantalla dice "Cargando el ciclo…" en vez de mezclar datos.
  - Tres cifras planas: Sin entregar (con técnicos y barrios), Repetidos en rojo (% y abonados) y Sin responsable en ocre. `totalesDescartes` ya no cuenta "Sin responsable" como técnico (`tecnicos`, `sin_responsable`); el impreso y el PDF usan las mismas cifras.
  - Lista propia (`.ent-desc-tabla`, no `.ent-operational-table`): una línea por documento de 49 px, el encabezado fijo bajo los filtros (su alto se mide con ResizeObserver en `--desc-filtros-alto`), el antecedente en una insignia roja `.ent-repetido-tag` (detalle en `title`) y el día como "mar 27/10" (`diaCorto`).
  - "Ver: Documentos / Abonados repetidos" reemplaza la tabla de abajo: agrupa lo filtrado (día incluido) con `abonadosRepetidos`. En ese modo, Imprimir y PDF llevan los documentos repetidos y lo declaran.
  - Teléfono: cada documento en cuatro líneas (119 px, antes 316) con una celda `.ent-desc-c-meta` que solo se ve ahí; los totales van al final.
  - Verificado en `qa-descartes.html` a 1440 y 390 px: sin desborde, sin doble desplazamiento del lateral a 900 px de alto, detector sin hallazgos, `npm run test:entregas` (46) y `npm run build`. No hubo segunda revisión del agente de diseño.
- Páginas (2026-10-28, a pedido del usuario: "la pantalla se alarga demasiado"): la lista (documentos o abonados) va por páginas con "Filas por página" 10/25/50/100 (25 por defecto, guardado en `localStorage` como `controlaguas.descartes.filasPorPagina`) y un índice abajo: rango, flechas y números con "…" (`paginar` e `indicePaginas` en `utils/descartes.js`; dos páginas a cada lado en escritorio y una en el teléfono, para caber en una línea). Filtrar o cambiar de vista vuelve a la página 1; pasar de página desde abajo sube la lista a su inicio (en un efecto, no con `requestAnimationFrame`, que no corre con el panel oculto). Con 1,500 documentos y 25 filas la página mide 1,948 px a 1440 px de ancho (antes unos 33,000). Impreso y PDF siguen llevando toda la lista filtrada. Verificado en `qa-descartes.html?documentos=1500` a 1440 y 390 px, `npm run test:entregas` (48), `npm run build` y detector sin hallazgos.

## Nota para Claude: exclusiones de entrega (2026-10-28)

- Pedido del usuario: "excluir códigos y abonados" cuya factura entrega otro departamento; si el técnico anota uno como sobrante, le sale el aviso. Decisiones del usuario: "código" es la clave catastral, el aviso no bloquea y solo administración edita la lista.
- Tabla `entrega_exclusiones` (tipo CLAVE/ABONADO, valor, `llave`, nota, quién y cuándo; única por tipo y llave) en `schema.sql` y `migrations/20261028_entrega_exclusiones.sql`; el inicializador la crea al arrancar. La llave es lo que se compara: las cifras de la clave ("25-11-08-03" = "25110803") o el abonado sin espacios ni ceros a la izquierda. Reglas en `services/entregasExclusionesRules.js` (4 pruebas) y la misma `llaveExclusion`/`exclusionDe` en `frontend/.../utils/cierreLoteUtils.js` (2 pruebas).
- API: `GET /api/entregas/exclusiones` (admin y gerente; en la lista de lectura de `managerAccess.js`), `POST` (admin; tipo, valores pegados uno por línea o separados por coma/espacio, nota opcional; responde agregadas, repetidas e inválidos) y `DELETE /:id` (admin). Altas y bajas van a la auditoría. `/entregas/config` manda `exclusiones` y `permissions.can_manage_exclusiones`.
- Pantalla "Exclusiones" (pestaña de gestión, `#entregas/exclusiones`, `components/ExclusionesEntrega.jsx`): Gerencia solo la ve. Al cambiar la lista, la página actualiza `config.exclusiones` sin recargar.
- Cierre (`CierreLoteDialog`): cada ficha de sobrante, nueva o guardada (también las del listado pegado), que coincida por abonado o clave muestra "Esta factura la entrega otro departamento de la empresa." con la nota, y arriba de la lista un conteo. No bloquea el cierre ni cambia lo que se guarda.
- Verificado: `npm test` del backend (318), `npm run test:entregas` del frontend (50), `npm run build`, detector sin hallazgos; en `qa-descartes.html#entregas/exclusiones` (alta en lote, repetidos, inválidos, quitar) y `qa-cierre.html` a 1440 y 390 px (aviso con abonado "020045" y clave sin guiones). No se probó contra MySQL ni con sesión iniciada; la integración del backend no cubre exclusiones.

## Nota para Claude: acta de sobrantes impresa con el cajón encima (2026-10-28)

- Síntoma (producción): "Imprimir sobrantes" desde el detalle del lote sacaba el cajón tal cual (lista con "Avisar al técnico" y barra de desplazamiento) en vez del acta.
- Causa: `loteSobrantesStyles.css` solo ocultaba `body > #root` al imprimir, pero `EntregasDrawer` es un diálogo de Radix que se monta en `<body>` (overlay y contenido fuera de `#root`). Además el cajón abierto bloquea el desplazamiento de `<body>`/`<html>`, lo que podía recortar el acta a una hoja.
- Arreglo: con `body.ent-imprimiendo-acta` se oculta todo hijo de `<body>` que no sea `.ent-acta-portal`, y `html`/`body` quedan con `overflow: visible` y alto automático. Vale para el acta del lote, el acta consolidada y la lista de Descartes, que usan el mismo portal.
- Verificado en `qa-descartes.html#entregas/lotes?lote=141` (lote ficticio con 18 sobrantes) aplicando las reglas `@media print` como hoja normal: antes quedaban visibles el overlay y el cajón; ahora solo el acta, y al cerrar el diálogo todo vuelve. No se vio el diálogo de impresión real.

## Nota para Claude: Exclusiones con padrón, entrega del ciclo e impresión (2026-10-29)

- Pedido del usuario: tras cargar abonados en Exclusiones, saber si algún técnico entregó alguno; la pantalla no mostraba mora ni se podía imprimir.
- Límite de los datos: una factura entregada no deja registro propio. `entrega_lotes` guarda cuántas se asignaron y `entrega_no_entregadas` solo las que sobraron. Por eso "Entregada por técnico" significa: el barrio (primer tramo de la clave) tuvo un lote cerrado en el ciclo y la cuenta no quedó de sobrante. La pantalla, el impreso y el PDF lo dicen.
- `GET /api/entregas/exclusiones` (y el POST/DELETE) ahora manda `{ exclusiones, resumen, ciclo }`: cada exclusión con `cuentas` del padrón en memoria (una clave puede tener varias), `saldo` (capital, mora, total; solo admin y gerente), `entrega` y `sin_entregar_antes`. Estados en `entregaDelCiclo` (`entregasExclusionesRules.js`): SOBRANTE, REENTREGADA, ENTREGADA, LOTE_ABIERTO, SIN_LOTE, SIN_BARRIO. El ciclo arranca el día después del último corte o, sin cortes, el día 1 del mes (como el avance). `/entregas/config` sigue mandando la lista sin detalle para el cierre.
- Un documento es de una exclusión por su propia llave; solo si el técnico lo anotó sin esa llave vale la otra del padrón (así el 2945 y el 22351, misma clave 03-21-01-03, no se mezclan).
- Pantalla (`ExclusionesEntrega.jsx`): cifras planas (entregadas, sin entregar, sin lote, saldo con capital + mora), búsqueda por nombre/abonado/clave/técnico y filtro por estado (`utils/exclusiones.js`, 2 pruebas). Imprimir (`print/ExclusionesPrint.jsx`, portal `.ent-acta-portal` como Descartes) y PDF (`print/exclusionesPdf.js`, horizontal con saldo) llevan lo filtrado.
- Verificado: `npm test` del backend (321), `npm run test:entregas` del frontend (52), `npm run build`; contra MySQL local con los 37 abonados de escuelas (37 en el padrón, L 1,387,838.59, 26 ms) y con lotes temporales (entregada, sobrante con abonado "04096" y re-entregada por clave; se borraron después); `qa-descartes.html?saldo=1#entregas/exclusiones` a 1440 y 390 px y PDF generado en el banco. No se probó con sesión iniciada ni contra la base de producción, ni se vio el diálogo de impresión real.

## Nota para Claude: banco de clandestinos, dictamen y descartes (2026-11-03)

- Síntoma: candidatos que tienen cuenta en Aguas salían como clandestinos, y claves ya descartadas volvían a "Por revisar".
- Causa 1: la migración de arranque de `db.js` pasaba a clandestino todo "sin determinar" con clave, en cada arranque. Eso borraba la "posible desmembración" (el propietario ya tiene cuenta en Aguas en la misma manzana): Verificar la corregía y el siguiente reinicio la deshacía. Ahora solo convierte el viejo "probable". Con la base local, 20 pendientes estaban así. Después de desplegar hay que dar Verificar una vez.
- Causa 2: un descarte se recordaba por `origen_ref` (id del punto), no por clave. La misma clave en otro punto de QField entraba como nueva. Ahora `planDuplicados` toma como principal un descarte manual (`estado = 'descartado'` y `duplicado_de` nulo): la copia pendiente queda descartada con "la clave ya se había descartado (candidato #N)". Si se devuelve, queda con `no_duplicado = 1` y no se vuelve a agrupar.
- `candidatoDesdeFila`: si falta la clave, toma una clave con guiones escrita en el campo del abonado ("89-13-13"); un número suelto sigue siendo abonado.
- Sin cambiar (decisión del 30/9): una clave de 4 bloques sin coincidencia exacta es clandestina aunque el lote tenga cuenta. En Aguas el 4.º bloque suele ser un código (01, 99, 03), no una unidad; caso dudoso: 14-04-08-41 con el lote como 14-04-08-83.
- Verificado: `npm test` del backend (324) y la consulta de agrupación contra MySQL local (solo lectura). No se probó contra producción.

## Nota para Claude: el operador confirma el hallazgo de la visita (2026-11-03)

- Síntoma: en la ficha, etapa Visita, "Confirmar hallazgo" quedaba apagado sin explicación para el operador; Visita → Confirmada era solo de administración.
- Decisión del usuario: el operador también confirma el hallazgo. Regularizar, cerrar, descartar y devolver una regularización a Confirmada siguen siendo de administración (`changeFichaState` en `clandestinosService.js`).
- `FichaDrawer.jsx`: el botón solo se apaga para regularizar o cerrar sin permiso, y entonces dice "Solo administración puede avanzar esta etapa."
- Verificado: `npm test` del backend (325, con una prueba nueva del flujo) y `npm run build`. No se probó con sesión iniciada.

## Nota para Claude: mapa del equipo con GPS en vivo (2026-11-03; quitado el 2026-12-20)

- Pedido del usuario: en Actividad del equipo, un mapa "más renderizado" (no el de levantamiento) con los clandestinos asignados a cada técnico como puntos iluminados y el GPS del teléfono de cada uno.
- Actividad del equipo tiene "Registro / Mapa" en el encabezado (se recuerda en `localStorage` como `controlaguas.actividad.vista`). El mapa es `modules/actividad/EquipoMapa.jsx` (MapLibre, cargado solo al abrir la vista) y sus reglas puras están en `equipoMapaDatos.js` (4 pruebas).
  - Fondo "Nocturno": las calles de OpenStreetMap del proxy `/api/map-tiles`, invertidas con `raster-brightness-min` > `raster-brightness-max`. CARTO `dark_all` ya pide clave y devuelve "API KEY REQUIRED". "Satélite" usa Esri, oscurecido.
  - Puntos: un pendiente asignado brilla con el color de su técnico y late. Un candidato revisado ese día es un anillo de color si pasó a ficha y gris si se descartó.
  - Técnico: marca con iniciales, onda, rótulo "hace N min · ±m", círculo de precisión y el recorrido del día.
  - Columna con los técnicos: tocar uno lo filtra y encuadra el mapa en él. La lista muestra cifras y un selector de día.
- GPS: `app/UbicacionCompartida.jsx`, en el encabezado, para `operator` y `validadora_campo` sin vista previa de rol. Solo funciona en teléfonos y tabletas (`pointer: coarse`), con la app abierta y visible.
  - Envía `POST /api/profile/ubicacion` cada 2 min si el técnico está quieto, o cada 30 s como máximo si avanzó 25 m. No manda lecturas con más de 200 m de error.
  - Muestra "Ubicación compartida" (en el teléfono, solo el punto) o "Ubicación sin permiso".
- Backend: `services/teamLocationService.js` (4 pruebas) y la tabla `tecnico_ubicaciones` (`schema.sql` y arranque de `db.js`).
  - Guarda una lectura cada 2 min o cada 15 m y purga lo que tenga más de 30 días.
  - Emite `team.location` a los administradores por el WebSocket de perfil (`team_location` en `profileWebSocket.js`).
  - `GET /api/admin/team-activity/mapa?fecha=&tz=` devuelve los técnicos con su última ubicación y el recorrido del día (400 puntos como máximo), junto con los candidatos con coordenadas pendientes asignados o revisados ese día. Gerencia lo puede leer (`managerAccess.js`).
- En vivo: la administración ve las lecturas al instante y recarga los candidatos 2 s después de una acción del banco. Como respaldo, la pantalla se refresca cada 5 min (Gerencia, que no tiene WebSocket, cada 2 min) y solo con la pestaña visible. "En línea" significa una señal en los últimos 4 min.
- Costo (pedido del usuario: que no suba la factura de Railway): son unos 30 envíos por hora por técnico quieto y 120 por hora caminando. Cada envío es una consulta de sesión y un INSERT de unos 300 bytes. El costo de CPU y de salida es despreciable. Lo más pesado es abrir el mapa: los mosaicos pasan por el proxy, pero el navegador los guarda un día.
- Verificado:
  - `npm test` del backend (329) y pruebas de `modules/actividad` (7).
  - `npm run build`.
  - Consultas contra MySQL local: 11 ms. La base local no tiene asignaciones, así que el mapa salió sin candidatos.
  - `frontend/tests/actividad-equipo.html` (datos ficticios del mapa) a 1440 px y 375 px.
- No se probó el GPS real en un teléfono ni con sesión iniciada.
- MapLibre fija `.maplibregl-map { position: relative }`. Por eso el contenedor usa `.em-lienzo > .em-mapa` para quedar absoluto; si no, el mapa queda con alto cero.

## Nota para Claude: el banco del técnico, solo lo suyo y en orden de recorrido (2026-11-03)

- Síntoma: un técnico dijo que su flujo cambió. Los operadores veían los candidatos de todo el equipo, y la lista salía ordenada por técnico y dictamen, así que un barrio quedaba partido.
- Decisión del usuario: solo administración ve todo el banco, lo verifica y lo reparte. Operadores y validadoras ven y trabajan solo lo que tienen asignado.
  - `bancoClandestinosService.js`: `canProcess` y `canAssign` quedan solo para admin. `canWork` acepta a cualquier técnico (`TECNICO_ROLES`) sobre lo suyo. `canFeed` (admin y operador) sigue permitiendo enviar claves desde el cruce con Alcaldía y consultar refs.
  - `soloLoSuyo(user)` aplica a todo rol que no sea admin ni gerente. `listBancoClandestinos(filters, user)` y `listadoBancoClandestinos` fuerzan `asignado = user.id` sin importar el filtro que llegue. También quedan dentro de lo suyo las cifras de estados, barrios y carga, y `sin_asignar` vale 0.
  - Gerencia sigue viendo todo. Las llamadas internas sin usuario (por ejemplo `managerReportService`) también.
  - En `/clandestinos/config`, `can_process_banco` y `can_assign_banco` quedan solo para admin.
- Orden: lo de un solo técnico (`asignado` = un id o "mine") sale con `ORDEN_TECNICO`: primero lo pendiente, luego por barrio y después por clave. Para la base en memoria se usa `ordenTecnico`.
- `BancoClandestinos.jsx`: el técnico ve su lista agrupada por barrio, con encabezados de barrio y número de candidatos. No ve "Carga del equipo", "Ver todos" ni el aviso "Ver mis asignaciones".
- `useBanco` lleva `fijo`: para operadores y validadoras el filtro siempre es "mine", aunque haya otro guardado en `sessionStorage`.
- Verificado:
  - `npm test` del backend (330), con dos pruebas nuevas: que cada técnico vea solo lo suyo y el orden de recorrido.
  - `npm run build`.
  - `frontend/tests/banco-tecnico.html` (vista del técnico con datos ficticios).
- No se probó con sesión iniciada.

## Nota para Claude: abonado anotado en campo y textos largos (2026-11-03)

- Síntoma 1: algunas claves asignadas solo dejaban "Descartar".
  - Causa: estaban como "registrado" porque el número del campo "abonado" de QField existía en Aguas. Los técnicos anotan ahí la cuenta vecina o la del lote original, por ejemplo "pegado con el código 4314" o "desmembramiento de la 4535". "Registrado" no deja enviar a ficha, y Verificar lo mandaba a descartados.
  - Ahora `dictaminarCandidato` da "registrado" por abonado solo si la clave de esa cuenta es la misma del punto. Si no, queda "sin_determinar" con el motivo "Cuenta anotada en campo: …" y la cuenta como pista.
  - En la fila se ve "Anotó abonado N" con el aviso. Antes salía "Lote sí".
  - Con la base local: 19 pendientes pasan de registrado a sin determinar. Otros 48 siguen registrados porque su clave está en Aguas.
  - Después de desplegar hay que dar Verificar una vez.
- Síntoma 2: "no pueden describir bien las viviendas porque les da un error".
  - Causa: MySQL rechazaba la ficha entera con "Data too long for column …", en inglés, porque "Actividad" era VARCHAR(120) y teléfono, identidad y código sector eran VARCHAR(40).
  - El arranque de `db.js` agranda esas columnas con `ensureVarcharLength`: actividad 500 y las otras tres 80. También quedó en `schema.sql`.
  - `FichaSections.jsx`: `LIMITES_FICHA` pone `maxLength` a cada campo. "Actividad / descripción de la vivienda" pasa a ser un área de texto con aviso de caracteres disponibles.
  - `errorHandler.js` responde `ER_DATA_TOO_LONG` con un 400 que dice en español qué campo acortar.
  - Importación de QField: un texto de más de 80 caracteres en "abonado" ya no se corta. Pasa entero al comentario de campo ("Anotado en abonado: …") y en abonado queda el número o la clave con que empieza.
- Verificado:
  - `npm test` del backend (331).
  - `npm run build`.
  - Simulación del dictamen nuevo sobre los pendientes de la base local (solo lectura).
- No se probó con sesión iniciada ni contra producción.

## Nota para Claude: "Negocios y categorías" en Consultas del padrón (2026-11-10)

- La pestaña "Abonados" de Consultas del padrón pasó a llamarse "Negocios y categorías" (`tabs/ListadoTab.jsx`). Las plantillas del backend (`PADRON_REQUEST_TEMPLATES`) llevan `group` (Comercios, Salud, Educación, Vivienda) y hay una nueva, "Tiendas y negocios". Un toque en una categoría genera el listado (`handlePadronRequestPickTemplate`).
- Rango de saldo (`tabs/RangoSaldo.jsx`, reglas en `utils/rangoSaldo.js`, 6 pruebas en `npm run test:requests`): deslizador de dos puntas con curva cúbica, casillas Desde/Hasta y atajos. La posición de cada punta se guarda aparte del monto y las flechas saltan al siguiente monto distinto (`posicionVecina`); sin eso el teclado no movía nada.
- Rango, búsqueda, orden ("Por clave" / "Mayor saldo") y título/descripción se aplican en el navegador a un solo objeto, que alimenta la tabla, la impresión y el PDF. El documento anota Saldo, Búsqueda y Orden.
- Rediseño tras crítica de impeccable (25/40, en `.impeccable/critique/`): sin etiquetas numeradas, formulario plano con filete, resumen en una frase en vez de fichas, rango como franja, índice de barrios solo desde 9 barrios, título y descripción junto a Imprimir. En el teléfono el resultado se lleva a la vista y la columna Saldo queda fija.
- Verificado en `frontend/qa-padron.html` (datos ficticios) a 1366 × 768 y 375 px: primera fila a 606 px (antes 836), teclado del deslizador, orden y "Quitar filtros". No se probó con sesión iniciada ni con el padrón real, ni se abrió la impresión o el PDF. No hubo segunda crítica.
- Telegram (mismo día): el bot corría en `production` y `development` con el mismo token ("Conflict: terminated by other getUpdates request"). Se dejó `TELEGRAM_BOT_TOKEN` vacío en `development`.

## Nota para Claude: saldo en el acta de sobrantes e impreso de barrios por técnico (2026-11-11)

- Pedido del usuario: "Imprimir sobrantes" no traía los totales de cada abonado; además, imprimir todos los barrios a los que se entrega factura con el técnico que le toca.
- Acta del lote (`print/LoteSobrantesPrint.jsx`): si llega saldo (`lote.saldo_sobrantes` o `saldo` en algún documento; solo admin y gerente), lleva una segunda fila de cifras (capital, mora, saldo), columnas Capital/Mora/Saldo por abonado ("Sin registro en el padrón" si no hay cuenta) y una fila de total al final (el `tfoot` va como `table-row-group` al imprimir para no repetirse en cada hoja). Estado y observación pasan a líneas pequeñas bajo motivo y abonado. Sin saldo, el acta queda como antes.
- Barrios de entrega (`print/BarriosEntregaPrint.jsx` + `barriosEntregaPrint.css`): botón "Imprimir barrios" en el pie del Avance del mes (`AvanceMes.jsx`, mismo portal y flujo de impresión que Descartes). Cifras, resumen por técnico y la tabla de barrios con técnico, estado, entregadas y casilla, agrupada por técnico. Con la lista abierta y un técnico elegido imprime solo los suyos. Al lado, "Guardar PDF" (`print/barriosEntregaPdf.js`, jsPDF + autotable como Exclusiones) arma lo mismo con el mismo filtro de técnico: cifras, resumen por técnico, tabla con fondo por estado y casilla dibujada, "Página X de Y". Verificado generando el PDF en Node con 76 barrios ficticios (3 hojas; uno de un técnico, 1 hoja) y revisado con PyMuPDF; no se probó con sesión iniciada ni con datos reales.
- `qa-avance-mes.html?lista=todos` ahora hace clic en el botón con `aria-expanded` (el primero del pie es Imprimir).
- Verificado: `npm run build`, `npm run test:entregas` (52) y las dos hojas vistas en `qa-descartes.html?saldo=1#entregas/lotes?lote=141` y `qa-avance-mes.html` con el estilo de impresión aplicado como hoja normal. No se vio el diálogo de impresión real ni datos de producción.

## Nota para Claude: contador de entregas en el Tablero (2026-11-13)

- Pedido del usuario: un contador de facturas entregadas con barra de avance en la columna derecha del Tablero, y que el tablero se vea más vivo, sin tocar el divisor de columnas (`dw-resize-handle`).
- `modules/dashboard/EntregasAvance.jsx` va primero en la columna derecha (administración, y Gerencia en "Cartera y padrón"): facturas entregadas del ciclo, "Hoy: N lotes abiertos · N entregadas", barra de barrios (entregados, en reparto con rayado en movimiento, pendientes), avance por técnico y enlace a Control de entregas. Reglas en `avanceEntregasResumen.js` (3 pruebas, en `npm run test:dashboard`). El archivo de reglas no puede llamarse `entregasAvance.js`: en Windows choca con el componente.
- Datos: `GET /api/entregas/avance-mes` (el mismo del Avance del mes), que ahora manda además `hoy` (lotes, abiertos, asignadas y entregadas de la jornada) y `documentos_asignados`. Si el servidor no manda `hoy`, el panel dice "sin lotes todavía" y no marca "En reparto". Si la primera consulta falla, el panel no aparece.
- Se consulta al entrar, cada 60 s con la pestaña visible y al volver a ella. "Facturas entregadas" es asignadas menos sobrantes de los lotes cerrados, como en Entregas; incluye los lotes repetidos que haya.
- Las cifras de "Atención requerida" y "Actividad del equipo" ahora cuentan y destellan su fila al cambiar (`LiveWhole` con `flash="li"`).
- Verificado en `tests/dashboard.html?charts` (datos ficticios; `window.__avanzarEntregas()` simula otra consulta) a 1440 y 375 px, `npm run test:dashboard` (18), `npm test` del backend (346) y `npm run build`. No se probó con sesión iniciada ni contra MySQL; la consulta nueva de `hoy` no tiene prueba propia.

## Nota para Claude: Reclamos del técnico y avisos con la app cerrada (2026-11-13)

- Rama `claude/reclamos-tecnico-push` (worktree `.claude/worktrees/reclamos-push`), sin push.
- Reclamos de entrega, vista del técnico (`.rc.is-campo` en `ReclamosWorkspace.jsx` y `reclamos.css`): resumen "N reclamos esperan respuesta · el más antiguo, hace…" bajo el título (también en el teléfono), una tarjeta por reclamo con el estado y la antigüedad arriba en palabras, el motivo y el detalle en un bloque gris, el responsable aparte, "Responder" a todo el ancho en el teléfono y el "+" con rótulo "Juntar para imprimir". El detalle escrito todo en mayúsculas se muestra en oraciones (`textoLegible` en `reclamosFormato.js`, `npm run test:reclamos`). La vista de la oficina no cambió (salvo el rótulo del "+", que en el teléfono sigue como icono). Detalle en DESIGN.md.
- Banco: `qa-reclamos.html?rol=tecnico` (técnico que responde), `?rol=vista` ("Ver como técnico", solo lectura) y `&vacio=1`. Verificado a 1440 y 375 px; responder y juntar funcionan en el banco; detector de impeccable sin hallazgos. La crítica de impeccable se hizo en un solo contexto (sin subagentes).
- Web Push: los avisos de la campana salen también como notificación del sistema. Se envían desde `emitProfileMessage` (`profileRealtimeService.js` → `pushService.avisarPorPush`), así que cubren todo lo que hoy llega a la campana con destinatario: aviso al técnico de Entregas, reclamo nuevo, recordatorios y apertura/cierre de lotes, asignaciones del banco, avisos de inspecciones, mensajes directos y menciones del chat. No salen el chat general, recibos ni borrados. Responder un reclamo no crea aviso hoy, así que tampoco push.
  - Reglas puras en `pushRules.js` (7 pruebas): título, enlace (`/entregas#entregas/pendientes?documento=`, `/entregas#entregas/lotes?lote=`, `/reclamos`, `/clandestinos#clandestinos/banco`, `/perfil`) y validación de la suscripción.
  - Tabla `push_subscriptions` (por usuario y dispositivo; `schema.sql`, `migrations/20261113_push_subscriptions.sql` y arranque de `db.js`). Se borra la fila cuando el servicio responde 404/410.
  - `GET /api/profile/push`, `POST` y `DELETE /api/profile/push/subscription`. Gerencia y la vista previa de rol no se suscriben.
  - Variables: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`npx web-push generate-vapid-keys`). Sin ellas, la app funciona igual y la campana no ofrece avisos. El 2026-11-13 se generaron y cargaron en Railway (servicio `aguaschol`, producción) sin redesplegar: entran con el próximo despliegue de `main`. No están en `development`. Si se cambian, las suscripciones existentes dejan de servir y cada dispositivo debe activar los avisos otra vez.
  - `sw.js`: `push` muestra la notificación salvo que la app esté enfocada y a la vista; `notificationclick` enfoca la app y le manda la dirección (`useAppShellEffects` abre la vista y el hash) o abre una ventana nueva. En la PWA instalada se abre dentro de la app.
  - Campana (`AvisosPush.jsx`, `utils/pushAvisos.js`): "Activar avisos" pide el permiso solo al tocarlo; "Avisos activos en este dispositivo · Desactivar"; aviso si el navegador los bloqueó; en iPhone sin instalar explica que hay que agregar la app a la pantalla de inicio (iOS 16.4+). Al cerrar sesión se borra la suscripción del dispositivo.
  - Costo en Railway: cada aviso es un POST de ~4 KB a FCM o Apple por dispositivo y una consulta pequeña; despreciable frente al WebSocket.
- Verificado: `npm test` del backend (353), `npm run test:reclamos` (2), `npm run build` (aviso de chunks grandes de siempre). En local con Chrome (backend 4010 con claves VAPID de prueba, `frontend/server.js` en 3010, MySQL local): un técnico de prueba activó los avisos, se cerró su pestaña, admin le mandó un mensaje y Chrome mostró la notificación (FCM la aceptó y `getNotifications()` la encontró). Después se borraron el usuario, el mensaje y la suscripción de prueba.
- No verificado: tocar la notificación (abrir/enfocar la app), la PWA instalada en Android, iPhone real, el borrado por 410 contra un servicio real y producción (las claves ya están, falta desplegar el código).

## Nota para Claude: carga por barrio y plan del día siguiente (2026-11-18)

- Rama `feat/carga-por-barrio`, unida a `main` y publicada el 2026-11-18.
- Pedido del usuario: ver cuánta carga de facturas tiene cada barrio (para saber si un técnico cubre varios por día) y, al cerrar un lote, preguntar qué barrio trabaja mañana para reflejarlo en la barra.
- Carga: `GET /entregas/avance-mes` manda en cada barrio `carga` (`armarCargaHistorica` en `entregasRules.js`: promedio de documentos asignados en los últimos 3 ciclos con entrega, leídos 120 días antes del ciclo vigente; los ciclos se separan por corte o por mes) y `ritmo_tecnicos` (`armarRitmoTecnicos`: documentos por jornada de lotes cerrados). Sin historial, la carga son las claves del padrón (`fuente: "padron"`, barra punteada con "~"). Facturas y notas de cobro cuentan juntas.
- Plan: tabla `entrega_plan_barrios` (`schema.sql`, `migrations/20261118_entrega_plan_barrios.sql`; una fila por día, responsable y barrio). `GET /entregas/plan?responsable_id=` (barrios del reparto con estado, carga, ritmo y lo anotado) y `POST /entregas/plan` (reemplaza lo del día; lista vacía borra). La oficina anota para cualquiera; el técnico para sí y para quien no tiene usuario (`respondePor`); Gerencia solo lee. La fecha por defecto es `proximaJornada` (el sábado salta al lunes); se aceptan hoy a 7 días. Va a la auditoría como `PLAN_BARRIOS`.
- `LoteCerradoAviso.jsx` pregunta "¿Qué barrio trabajas mañana?" si el responsable tiene barrios en el reparto (lo pendiente primero, en orden de ruta), suma la carga y dice si cabe otro barrio. Mientras pregunta no se cierra sola; tocar fuera con cambios sin guardar no la cierra. Si la consulta falla, el aviso queda como antes.
- `AvanceMes.jsx`: barra de carga por barrio, resumen por técnico (documentos que faltan, ritmo, jornadas) y lo anotado: tramo con borde ámbar, "Anotado para mañana" en la lista (después de lo abierto) y la línea "Anotado para mañana: …". Reglas en `utils/avanceMes.js` y `utils/planBarrios.js` (pruebas en `npm run test:entregas`).
- Verificado: `npm test` del backend (364), `npm run test:entregas` del frontend (57), `npm run build`; las consultas del plan y del avance contra MySQL local con datos temporales (guardar, leer, barrio ajeno 400, sin permiso 403, Gerencia 403, borrar; luego se borraron); páginas de prueba temporales a 1100 y 390 px. No se probó con sesión iniciada, con datos reales ni en un teléfono real.

## Nota para Claude: accesos por usuario, Barrios por prioridad y Resumen de la oficina (2026-11-18)

- Rama `feat/prioridad-barrios`, unida a `main` y publicada el 2026-11-18. Mockup previo en una Artifact (Design) "Resumen de Entregas · mockup".
- Accesos adicionales por usuario: abren a una persona una pantalla que su perfil no tiene, sin dársela a los demás de su perfil.
  - Tabla `app_user_accesos` (usuario, acceso, alcance, vence, quién lo dio; única por usuario y acceso) en `schema.sql` y `migrations/20261118_app_user_accesos.sql`.
  - Catálogo cerrado en `services/userAccesosRules.js` (`ACCESOS`, `normalizarAcceso`, `accesoVigente`; pruebas en `userAccesosRules.test.mjs`). Hoy hay uno: `entregas.prioridad`, para "Validación campo" y Transporte (los técnicos de Entregas; operadores, admin y Gerencia ya lo ven). Alcance "todos" o "propios"; `vence` opcional, de hoy a un año, vale hasta el final de ese día.
  - `services/userAccesosService.js`: `listarAccesosDe`, `guardarAcceso`, `quitarAcceso` (auditoría `ACCESO_OTORGADO` / `ACCESO_QUITADO`), `accesoDe(user, clave)` y `contarAccesosVigentes`. La vista previa de perfil nunca usa ni cambia accesos. Si al usuario le cambian el perfil a uno que no lo recibe, el acceso queda sin efecto.
  - API (solo admin, bajo `/api/users`): `GET /:id/accesos`, `PUT /:id/accesos/:clave` ({ alcance, vence }), `DELETE /:id/accesos/:clave`. `listUsers` manda `accesos` (vigentes) y la lista muestra "+N acceso".
  - Usuarios › Información del acceso: sección "Accesos adicionales" (`components/users/AccesosAdicionales.jsx`): interruptor, alcance, "Hasta" y "Sin fecha"; cada cambio se guarda al momento.
- Barrios por prioridad: `GET /api/entregas/prioridad?criterio=` (combinado, dias, mora, carga, ruta).
  - Lo ven admin, operador y Gerencia (en `managerAccess.js`); un técnico solo con el acceso, y con "propios" solo los barrios de su reparto. Sin acceso responde 403. La mora (intereses del padrón por barrio, `moraPorBarrio`) solo va a admin y Gerencia; sin ella, "mora" vuelve a "combinado".
  - Reglas en `services/entregasPrioridadRules.js` (pruebas en `entregasPrioridad.test.mjs`): entra lo que falta del ciclo (pendiente o lote abierto, del avance del mes); días sin entrega = desde el último lote cerrado del barrio. Alta: lote abierto, anotado para la próxima jornada, sin entregas registradas o 31+ días; Media: 27–30; Baja: el resto. Combinado: nivel, lote abierto, anotado, más días, más mora, ruta.
  - `/entregas/config` manda `can_view_prioridad`, `prioridad_alcance` y `prioridad_vence`.
  - Pestaña "Prioridad" (`components/PrioridadBarrios.jsx`): orden, técnico, agrupar por técnico, sin los de lote abierto, mostrar la mora; lista de una línea por barrio (tarjeta en el teléfono). Imprimir (`print/PrioridadPrint.jsx`, portal `.ent-acta-portal` con `hooks/useImprimirHoja.js`) y Guardar PDF (`print/prioridadPdf.js`) llevan lo filtrado. Reglas de pantalla en `utils/prioridadBarrios.js`.
- Resumen de la oficina (`can_view_all`): menú "Imprimir" (Barrios por prioridad, Barrios de entrega por técnico, Reporte semanal), el Avance del mes, "Prioridad de lo que falta" (los 6 primeros), "Requiere atención" con "Sin plan para la próxima jornada" y "El equipo hoy" (`components/ResumenOficina.jsx`, `utils/resumenEntregas.js`). El técnico ve el Resumen de antes. Estilos en `styles/resumenPrioridad.css`.
- Barra de pestañas de Entregas: con 10 pestañas (admin) ya no cabía junto a "Nuevo lote" y "Exclusiones" quedaba tapada. `EntregasPage` la mide (ResizeObserver, cada redibujo y `resize` de respaldo): `.is-compacto` quita iconos y relleno si no cabe; `.is-desbordado` desvanece el borde solo si aun así no cabe. En el banco: 1600 normal, 1366 y 1100 compacta, 900 compacta y deslizable.
- Comparación del Resumen (`getResumen`): un periodo de hasta una semana se compara con los mismos días de la semana anterior (antes, la semana de lunes a viernes se comparaba con miércoles–domingo) y, si va a medias, solo hasta el mismo día (`periodo_anterior.parcial`). Afecta también al reporte semanal.
- Verificado: `npm test` del backend (371), `npm run test:entregas` del frontend (62), `npm run build`; contra MySQL local con datos temporales (admin con mora, Gerencia, técnico sin acceso 403, con acceso sin montos, "propios", vencido, vista previa, quitar, auditoría; luego se borraron); `frontend/qa-prioridad.html` (`?rol=tecnico`, `&alcance=propios`, `&sin=1`) a 1440 y 390 px, la hoja impresa con las reglas `@media print` como hoja normal, PDF generado en Node y revisado con PyMuPDF; `tests/users.html` con la sección de accesos. No se probó con sesión iniciada, con datos reales, ni se vio el diálogo de impresión real.

## Nota para Claude: plan de la próxima jornada fuera del cierre (2026-11-18)

- Síntoma: Karen y Oscar cerraron los lotes #256 y #257 (3:20 y 3:24 p. m., ya con la pregunta del plan en producción); la app pidió sus barrios (`GET /entregas/plan`), pero ninguno guardó (`POST` no aparece en los registros de Railway). El botón azul decía "Ahora no", tocar fuera cerraba el aviso y no había otra forma de anotarlo.
- `components/PlanBarrios.jsx`: `usePlanBarrios` (carga, elección y guardado), `PlanManana` (la pregunta), `PlanBarriosDialog` (anotar sin cerrar lote) y `PlanMananaTarjeta` (Hoy). Estilos en `styles/planBarrios.css`.
- Aviso de cierre (`LoteCerradoAviso`): mientras pregunta, el principal es "Guardar plan" (apagado hasta marcar algo), "Ahora no, lo anoto después" es un enlace y tocar fuera no lo cierra; el foco va al primer barrio.
- Técnico: en Hoy, tarjeta "Todavía no anotas qué barrio trabajas mañana · Anotar plan" (o "Para mañana: … · Cambiar"), si tiene barrios pendientes en el reparto.
- Oficina (admin y operador; Gerencia no escribe): en "El equipo hoy" del Resumen, "Anotar plan" o el plan anotado abren el diálogo para ese técnico; la fila "Sin plan para la próxima jornada" de Requiere atención lleva a esa tarjeta. Al guardar se recargan el avance, la prioridad y la tarjeta de Hoy.
- Verificado en `qa-prioridad.html` (`?aviso=1` muestra solo el aviso de cierre; el banco responde `GET/POST /entregas/plan`): oficina anota y la fila cambia, técnico anota desde Hoy a 390 px, el aviso no se cierra al tocar fuera ni solo. `npm run test:entregas` (62) y `npm run build`. No se probó con sesión iniciada.


## Nota para Claude: cruce lote–clave del SIG (2026-11-26)

- Commit `350815d`, unido a `main` y desplegado el 2026-11-26. El cruce se corrió en producción ese día (consola del servicio `aguaschol`; ahí `npm` no está en el PATH: `export PATH=/mise/installs/node/22.23.5/bin:$PATH` y luego `cd backend && npm run gis:cruce:lote-clave`, 2.6 s).
- Medido en el PostGIS de producción (solo lectura): de 15,674 puntos de catastro, 3,801 caen dentro de un lote de QGIS (`ST_Covers`, ya lo hacía la importación); 3,173 más quedan a ≤ 3 m y 7,886 a ≤ 10 m, en la acera o la calle; unos 3,400 a más de 100 m (zonas sin lotes dibujados). Solo 3,254 de 15,303 lotes tenían clave. El número de lote del dibujo coincide con el de la clave solo en el 33 % de los puntos dentro (numeración de otra fuente), y la manzana del lote está vacía: no sirven para armar ni confirmar la clave. La importación ponía al lote la clave del primer punto aunque hubiera varias.
- Decisión del usuario: guardar el cruce aparte como "probable", sin tocar `gis_lotes` ni `gis_catastro_puntos`, y revisar una muestra en QGIS antes de usarlo para "lotes sin cuenta".
- `migrations/004_cruce_lote_clave.sql`: `gis_catastro_lote_cruce` (punto → lote, `fuente` dentro / cercano / dudoso, distancia y la del segundo lote) y `gis_lote_claves` (por lote: mejor fuente, clave más repetida de esa fuente, `varias`, todas las claves, puntos, distancia).
- Regla (`gis.cruce.js`; `clasificarPunto` y `resumirLote` la repiten en JS con pruebas en `gis.cruce.test.mjs`): fuera de lote, el lote más cercano a ≤ 10 m (`TOLERANCIA_M`); "cercano" si el segundo está ≥ 2 m más lejos (`MARGEN_M`), si no "dudoso" (suele ser el de enfrente). Dentro > cercano > dudoso.
- Recalcular: `npm run gis:cruce:lote-clave` (backend, con `GIS_DATABASE_URL`; crea las tablas si faltan, TRUNCATE e INSERT en una transacción). `-- --muestra archivo.geojson` deja la muestra. `gis:import:catastro` lo corre solo al final; si el cruce falla, la importación ya quedó guardada y lo avisa.
- API: `GET /api/gis/cruce/resumen` (Gerencia también) y `GET /api/gis/cruce/muestra.geojson?total=100` (permiso `export`): 100 líneas punto → lote en EPSG:4326 (40 cercanos, 40 dudosos, 20 dentro de control) con columna `revision` vacía. Sin las tablas, resumen dice `calculado: false` y la ficha usa la regla de antes.
- Ficha del lote (`getLoteDetail`): los puntos asignados incluyen los cercanos con su distancia; `clave_probable`; vínculo nuevo "probable" (cercano con cuenta en el padrón); "ambiguo" solo si hay varias claves base (dos cuentas -01/-02 de la misma clave ya no lo son). Análisis del SIG muestra las cifras y "Muestra para QGIS" (`components/CruceLoteClave.jsx`). La ficha del punto de catastro (`getCatastroDetail`) toma el lote del cruce si el punto no cae dentro ("04 · a 5 m").
- Probado en producción dentro de `BEGIN … ROLLBACK` (sin dejar tablas): 11,687 puntos asignados (3,801 dentro, 3,879 cercanos, 4,007 dudosos); 8,003 lotes con cuenta (3,254 dentro, 2,509 cercano, 2,240 solo dudoso) y 1,178 con varias claves. Verificado: `npm run test:gis` (backend), pruebas de `modules/sig/utils` y `npm run build`. Verificado en producción con sesión de admin: Análisis con las cifras y la ficha del lote 19620 ("717-04-83 · probable · punto a 5 m", vínculo probable, cuenta de la escuela del padrón).
- Pendiente: que el usuario revise la muestra en QGIS (columna `revision`); según eso, armar el mapa de lotes sin cuenta y con mora y decidir si los dudosos cuentan.
- Al escribir en la consola de Railway antes de que abriera, los atajos del lienzo crearon un servicio "function-bun" en borrador; se descartó sin desplegar. Antes de escribir en esa consola, confirmar el foco con un `echo`.

## Nota para Claude: inspecciones que no se cierran en iPhone y GPS (2026-11-27)

- Síntoma: técnicos (varios con iPhone) dejan inspecciones "En proceso" y el punto GPS no se marca.
- Logs HTTP de Railway (20–27 nov): el iPhone de Safari (iOS 18.7) guardó texto en las inspecciones 40, 41 y 44 sin errores, pero nunca llamó a `PATCH /finalizar` ni a `POST /gps`; los Android sí finalizaron. Desde el 1 de noviembre nadie registró un punto GPS de inspección, aunque el mapa de campo sí recibe puntos desde iPhone.
- Causas en el código:
  - `InspeccionGpsPanel` pedía una sola lectura de alta precisión (15 s) y mostraba el error crudo de iOS. Bajo techo, iOS falla con código 2/3, y con el permiso de Safari en "Nunca" falla con código 1.
  - "Finalizar inspección" estaba en la sección Estado, abajo del GPS y del seguimiento, y se apagaba con `saving` (que se activa ~800 ms después de cada tecla). Un toque durante el guardado no hacía nada. Si el guardado automático fallaba, `finalizar` abortaba.
- Arreglo:
  - GPS: reintenta con `GEOLOCATION_FALLBACK_OPTIONS` ante código 2/3, da instrucciones por navegador (`utils/inspeccionGps.js`: Safari o Chrome de iPhone, 3 pruebas) y abre "Latitud, longitud" para escribir o pegar coordenadas (se guardan con `accuracy_meters` nulo y la lista dice "escrito a mano"). Además avisa que el GPS no es obligatorio para finalizar.
  - Finalizar: va en el pie fijo del cajón (con el área segura) y ya no se apaga por `saving`. Primero intenta el guardado pendiente; si falla, manda `informacion_encontrada`/`observaciones` dentro de `finalizar` (el backend ya las acepta) y luego `autosave.clear()`. "Cerrar" tampoco se apaga por `saving`.
- Banco: `qa-cajon-preview.html?rol=tecnico` (responsable). `window.__fallarGuardado = true` simula el 409; `window.__gps` y `window.__finalizar` guardan lo enviado.
- Verificado: pruebas de `modules/inspecciones/utils` (10), `npm run build`, eslint del módulo, y en el banco a 390 × 844: alta precisión falla → lectura normal → permiso bloqueado → ayuda y coordenadas manuales guardadas; finalizar con guardado fallido envía el texto. No se probó en un iPhone real ni con sesión iniciada.

## Nota para Claude: bandeja de Fichas rediseñada (2026-11-27)

- Pedido del usuario: la pantalla de Fichas (Clandestinos) se veía "arcaica y tosca"; las opciones se quedan. Respuestas: la tarea principal es preparar lotes de avisos, panorama compacto y siempre visible, filas de dos líneas.
- `FichasInbox.jsx` y `RitmoTrabajo.jsx` reescritos con su propia hoja `styles/fichasBandeja.css` (todo bajo `.cl-module .fb`; ya no usa las reglas `.is-flat .cl-inbox` de `clandestinos.css`). Detalle visual en DESIGN.md (bandeja de Fichas). Dirección en `.impeccable/surfaces/s-clandestinos-components-fichasinbox-jsx-b0d3bb01.md`.
- `getRecordDeadlineMeta` (`utils/records.js`) ahora también devuelve `days` (hábiles que faltan; negativo si venció) y `deadlineDate`. `LoteAvisosDialog` devuelve el foco a `[data-lote-open]`.
- La etapa en la lista usa el mismo nombre que las pestañas ("Por visitar" en vez de "Pendiente").
- Los íconos (`Icon`) van envueltos en `span.app-icon`: en CSS se dimensiona `.app-icon`, no `svg`; y `button .app-icon` trae un margen global que en la bandeja se anula. Una regla dentro de `@container` no puede estilar al propio contenedor (`.fb`): su margen bajo la barra flotante va por `@media`.
- Bancos: `frontend/qa-fichas.html` (`?vencidas=1`, `?seleccion=N`, `?marco=1`, `?bajar=N`, `?vacio=1`) y `qa-fichas-movil.html` (marco de 375 px; Chrome sin ventana no baja de ~500 px). Capturas con Chrome sin ventana en `.impeccable/review/fichas-*.png`.
- Revisión final de impeccable en dos rondas (fix → fix); los pendientes de la segunda (filas del teléfono, barra flotante con "Comparar con Alcaldía", rótulos de Servicios a 1100, nombres de barrio, margen bajo la barra flotante) se corrigieron y se revisaron en capturas, sin tercera ronda del agente.
- Verificado: `npm run test:clandestinos` (11), `npm run build`, eslint y detector sin hallazgos. A 1550 × 860 en la app, la cabecera de la lista queda a ~610 px (antes ~900). No se probó con sesión iniciada ni con datos reales (la contraseña local no es la del ejemplo).

## Nota para Claude: Puntos GPS sin señal, marcar donde está el técnico (2026-12-01)

- Síntoma: en la colonia Marcelino Champagnat, sin red, los técnicos tenían problemas para marcar puntos en Puntos GPS.
- Causa probable (no se vio en un teléfono): "Marcar … aquí" usa la mira (centro del mapa), no la lectura del GPS. El GPS no se encendía solo; sin datos móviles tarda 1–2 min en ubicar, y sin zona guardada el mapa sale gris. El botón seguía activo: un toque antes del GPS dejaba el punto en el centro de Choluteca o en lo último que se miró, sin aviso y sin precisión.
- Arreglo (`FieldMapWorkspace.jsx`, `FieldMap.jsx`, `useGpsWatch.js`, `puntos-gps.css`):
  - En el teléfono (`pointer: coarse`) el GPS se enciende al abrir la pantalla.
  - `FieldMap` avisa `onBaseLayerChange` (algún mosaico dibujado en la última tanda) y `onUserAim` (arrastre `dragstart` o toque); su API suma `panTo`, y `flyTo`/`panTo` caen a `setView` si Leaflet lanza "Invalid LatLng".
  - Se marca solo si la mira está junto a la lectura del GPS (`nearFix`) o si el técnico la puso a mano con calles visibles. Si no, el botón dice "Esperando GPS…" (u otro motivo) y queda apagado.
  - La mira sigue al GPS salvo que el técnico la haya movido a mano con calles visibles; sin calles siempre sigue al GPS. Abrir un punto de la lista o tocar ubicación también cuenta (ubicación vuelve a seguir).
  - Aviso nuevo ante código 2/3 sin lectura previa ("Sin datos móviles el GPS tarda 1 o 2 minutos…"); sin calles y sin GPS: "El mapa de esta zona no está guardado…". En el teléfono el aviso va a la izquierda de los botones del mapa (antes tapaba "ubicación").
- Verificado en `qa-campo-preview.html` (sin backend: mapa gris) con GPS simulado en la página: espera, aviso, lectura → la mira va al GPS y marca ahí; con mosaicos simulados la mira puesta a mano no se mueve; sin mosaicos vuelve a seguir. Pruebas de `modules/campo` (15) y `npm run build`. No se probó en un teléfono real ni con sesión iniciada.
- Guía "Trabajar sin señal" (mismo día, pedido del usuario: un mini tutorial al abrir Puntos GPS por primera vez tras actualizar):
  - `GuiaSinSenal.jsx` + `guiaSinSenal.css`; textos y llave en `guiaSinSenalPasos.js` (3 pruebas en `guiaSinSenalPasos.test.mjs`). No se puede llamar `guiaSinSenal.js`: en Windows choca con el componente.
  - Cuatro pasos con una muestra de lo que se ve en pantalla: guardar la zona antes de salir, el GPS se enciende solo (1–2 min sin datos), marcar donde estás (el botón espera al GPS; sin calles la mira lo sigue) y "Por enviar" → "Todo enviado" (no cerrar sesión ni borrar datos del navegador antes). El último ofrece "Guardar la zona de este barrio ahora", que abre Zonas.
  - Sale una vez por celular (`pointer: coarse`), guardado en `localStorage` como `controlaguas.campo.guiaSinSenal.v2`; si cambia lo que explica, subir la versión de la llave. La v2 (mismo día) suma al paso 1 recorrer el barrio de cerca con señal: "Guardar zona" solo baja zoom 14–16 (política de OpenStreetMap) y, sin señal, a zoom 19 eso se ve borroso; lo mirado de cerca con señal queda guardado con detalle. Sin almacenamiento no sale (para no insistir en cada apertura). Mientras está abierta no se enciende el GPS, para que el permiso no salga encima. Se vuelve a abrir desde Capas → "Cómo trabajar sin señal".
  - En el teléfono sube desde abajo y va encima de la hoja (`z-index` 950 > `.pg-dock` 900).
  - Verificado en `qa-campo-preview.html` a 375 × 812: los cuatro pasos, Entendido guarda la llave y enciende el GPS, no vuelve a salir al recargar, se reabre desde Capas y "Guardar la zona…" abre Zonas; en escritorio no sale. Pruebas de `modules/campo` (18) y `npm run build`. No se probó en un teléfono real.

## Nota para Claude: pantalla en blanco sin señal tras una actualización (2026-12-01)

- Síntoma: después de la actualización de Puntos GPS, los técnicos sin red (colonia Marcelino Champagnat) veían la pantalla en blanco aunque reiniciaran el celular.
- Causas encontradas (reproducidas en local con `frontend/server.js`, un técnico de prueba y Chrome):
  - `frontend/server.js` respondía un archivo de `/assets/` que ya no existe (hash de otra versión) con `index.html` y 200; el service worker lo guardaba como si fuera el código y esa pantalla no abría más (se vio `FieldMap-….js` guardado como HTML). Ahora responde 404 para `/assets/`, `/icons/` y cualquier ruta con extensión.
  - `sw.js` ponía el `index.html` nuevo como copia antes de guardar sus archivos y dos guardados a la vez (dos despliegues seguidos) se borraban lo del otro. Ahora `precacheAndSwitch` guarda todo, verifica que esté y solo entonces cambia `/` y borra lo viejo; los guardados van en cola (`queuePrecache`). Si la descarga se corta, la copia anterior sigue completa.
  - Con poca señal (barras sin datos) la navegación esperaba a la red sin límite: con copia guardada, `fetchNavigation` espera 3.5 s (`NAVIGATION_TIMEOUT_MS`) o un 5xx y abre la copia; la red sigue en segundo plano.
  - La hoja de Google Fonts bloqueaba el primer dibujo: ahora carga con `media="print"` + `onload` (sin ella, letra del sistema).
  - "Validando sesión…" esperaba `/auth/me` sin límite: ahora 6 s (`SESSION_CHECK_TIMEOUT_MS` en `useAppShellEffects.js`) y un 5xx cuenta como sin red. Administración y la vista previa de rol siguen exigiendo validar en línea.
- Resguardos: `sw.js` nunca guarda HTML como archivo de `/assets/` (`isUsableAsset`) y al activarse borra los que ya estaban (`purgeHtmlAssets`). `index.html` trae una pantalla de arranque con estilos en línea que a los 12 s, o si falla un script, explica qué hacer con "Reintentar". `app/ErrorDeLaApp.jsx` envuelve la app: un error al dibujar muestra "Esta pantalla no se pudo abrir" con Recargar / Ir al inicio en vez de blanco.
- Verificado en local (Chrome, sesión de técnico de prueba, luego borrado con sus 2 puntos): servidor que acepta y nunca responde → la app abre en 3.5 s, entra a los 6 s y marca un punto "por enviar"; versión nueva con un archivo faltante → la copia sigue siendo la anterior completa y sin servidores abre Puntos GPS; la entrada envenenada se borró al activar. Pruebas de `modules/campo`, `node --check` de `sw.js` y `server.js` y `npm run build`. No se probó en un teléfono real.
- Para reparar un celular ya afectado basta abrir la app una vez con señal o Wi‑Fi: el service worker nuevo se instala, limpia lo roto y guarda la versión completa.

## Nota para Claude: listado de Inspecciones rediseñado, reabrir e impresión en lote (2026-12-01)

- La pestaña "Ver inspecciones" pasó a "Listado" (`InspeccionesTable.jsx`, clases `ins-list-*` propias; ya no usa `.cl-table` ni las reglas por posición `nth-child`). Arriba, pestañas por estado con conteo (Todas, Asignadas, En proceso, Seguimiento, Finalizadas); debajo, filtros en una línea (búsqueda, técnico, barrio, rango de fechas) y "Limpiar (N)" solo si hay filtros. Fila de dos líneas: número + motivo, clave (mono) + abonado · cuenta, barrio, técnico, estado, fecha + "Asignada/Cerrada hace N días", impresión. Columnas caen por container query (`ins-list`): impresión <1240, barrio <1060, flecha <900; <720 es tarjeta. Tamaño de página 10/25/50.
- Finalizadas: en esa pestaña se ordena por `fecha_finalizacion` (la más reciente primero) con `orden=finalizacion`. Una finalizada sin `informacion_encontrada` muestra "Sin hallazgos" en ocre. En el Resumen, la tarjeta Finalizadas es un botón ("Ver las últimas") que abre el Listado en Finalizadas.
- Backend: `listInspecciones` devuelve `conteos` por estado (mismos filtros menos el estado, más `TODAS`) y acepta `orden`; `sortInspecciones` exportado. `PATCH /inspecciones/:id/reabrir` (`reabrirInspeccion`, solo admin, motivo obligatorio): FINALIZADA → EN_PROCESO, borra `fecha_finalizacion` y `finalizada_por_usuario_id`, conserva lo escrito, deja historial ("Reabierta: …"), auditoría `inspeccion.reopened` y aviso al responsable. En el cajón, la sección "Reabrir inspección" va arriba, con motivos rápidos.
- Impresión en lote: casillas por fila (la selección se conserva entre páginas y filtros) → "Imprimir órdenes" / "Imprimir reportes" (`InspeccionesLotePrint.jsx`). Un documento por hoja (`break-before: page`), Carta/A4 y "Mapa y GPS"; los mapas se capturan uno por inspección con puntos. Registra `IMPRESO` en cada una. Los textos salen con `polishInspectionText`; para editarlos a mano sigue la impresión individual. Los constructores de documentos viven ahora en `utils/inspeccionPrintDocs.js`.
- Menú: en Gestión, "Consultas del padrón" → "Consultas", "Actividad del equipo" → "Actividad", "Fallas del equipo" → "Fallas" (solo `itemLabels` de `sidebarConfig.js`; los títulos de cada pantalla no cambian).
- Banco: `qa-inspecciones.html#inspecciones/ver` ahora simula listado, conteos, detalle, GPS y reabrir. Verificado a 1366 y 390 px; `npm test` del backend (373), pruebas de utils y sidebar, eslint del módulo y `npm run build`. No se probó con sesión iniciada ni se envió una impresión real.

## Nota para Claude: la cola de Puntos GPS ya no llena "Fallas del equipo" (2026-12-01)

- Síntoma: un punto marcado sin señal aparecía en Fallas como "Guardar punto GPS · Sin conexión · N veces", aunque seguía guardado en el celular y se enviaba solo al volver la señal.
- `apiFetch` (`useApiSession.js`) acepta `sinAnotarFalla: true` y no anota el intento sin señal. Solo lo usa el envío de la cola (`useMapPointOutbox.js`). Lo que el servidor rechaza (4xx/5xx) se sigue anotando desde el backend (`fallasCapture.js`). Una edición de punto ya enviado, o un punto de Reportes, sin señal sí se sigue anotando, porque no tiene cola.
- Verificado: pruebas de `modules/campo` y `fallasPendientes` (21), eslint y `npm run build`. No se probó en un teléfono.

## Nota para Claude: supervisión del equipo en Puntos GPS (2026-12-02)

- Pedido del usuario: en Territorio → Puntos GPS el administrador no veía qué técnico marcó cada punto ni podía separar los de cada uno ni sacar informes de trabajo por técnico, por hora y del grupo.
- Administración tiene ahora "Supervisar equipo / Marcar puntos" arriba del panel (se recuerda en `localStorage` como `controlaguas.campo.modoAdmin`; entra en Supervisar). Técnicos y operadores no cambian.
  - Supervisar (`SupervisionPanel.jsx`, estilos en `supervision.css`): cifras de la selección, lista de técnicos (toca para filtrar, varios a la vez), mapa de calor técnico × hora (una casilla filtra técnico + hora; un encabezado filtra la hora), Desde/Hasta, informe y lista de puntos con el técnico de cada uno. Sin mira; el panel pasa a 440 px.
  - El mapa muestra solo lo filtrado, cada punto con un anillo del color de su técnico y su nombre/hora/tipo al pasar el cursor (`getMarkerRing`, `getMarkerTitle` y `fitPoints` en `FieldMap.jsx`). Al cambiar la selección encuadra esos puntos; las recargas automáticas no lo mueven.
  - El detalle de un punto muestra "Técnico" con "Ver solo sus puntos".
- Reglas puras en `supervisionDatos.js` (8 pruebas): color por técnico en orden alfabético de la jornada (se conserva al filtrar), horario, horas con puntos, prom./hora (puntos ÷ horas del reloj con puntos), mayor pausa (más de 60 min se marca en ocre), precisión media. No importa `pointTypes.js` (trae constantes de la app y no corre en `node --test`); `TIPOS_PUNTO` debe seguir el mismo orden.
- Informe PDF (`informeTecnicosPdf.js` puro + `informeTecnicos.js`, cargado al usarlo): hoja 1 resumen y rendimiento por técnico; hoja 2 barras apiladas por hora, mapa del equipo (un color por técnico) y tabla técnico × hora; luego una sección por técnico con cifras, su mapa, por tipo, por hora, revisión y el detalle de cada punto. Respeta el filtro de técnicos y horas. "Imprimir" usa el mismo PDF en un marco oculto. El texto pasa por `limpio()` porque Intl usa espacios finos que las fuentes de jsPDF no tienen.
- Verificado: `qa-campo-preview.html` (ahora con 4 técnicos de mentira y 86 puntos) a 1440 px y 375 px, filtro, encuadre, tooltip, detalle y PDF generado en la página (5 hojas para un técnico); PDF de 4 técnicos generado en Node y revisado con PyMuPDF; eslint, pruebas de `modules/campo` (26) y `npm run build`. No se probó con sesión iniciada, datos reales ni mosaicos reales (los mapas del PDF salen sobre fondo claro sin backend).

## Nota para Claude: Cartera en mora en una hoja, Ficha rápida y Solares baldíos (2026-12-03)

- Cartera en mora (Tablero): "Imprimir" usa `modules/dashboard/carteraMoraPrint.js` (`buildCarteraMoraMarkup`, `carteraMoraEstilos`; 3 pruebas en `npm run test:dashboard`). Una sola hoja Carta, sin tarjetas: mora total y cambio contra el lote anterior, barra capital/intereses, "por cada L 1", cuentas del padrón, mora por servicio y los 15 barrios con más mora (+ "Otros N barrios" y Total). `printDocument` con `bodyClassName: "cartera-mora-body"` (no `dashboard-report-body`, que mete las tarjetas). La hoja se abre en modo quirks: las tablas no heredan la letra, por eso `.cm-tabla td` lleva su `font-size`.
- Ojito: botón `.dws-ojo` en el encabezado del panel; oculta los montos con desenfoque y las barras se recogen (`dws-velo is-oculto`, `dashboardSala.css`), con `prefers-reduced-motion`. Se recuerda en `localStorage` (`aguas.dashboard.mora-oculta`). Solo afecta ese panel, no la impresión.
- Ficha rápida (Fichas clandestinas, solo administración sin vista previa): botón "Ficha rápida" en la bandeja → `FichaRapidaDialog.jsx` (Lista → Revisión → Avisos). `POST /api/clandestinos/fichas/rapidas` (`fichaRapidaService.js`, 5 pruebas): sin `crear` solo revisa cada renglón (clave con guiones o espacios, o abonado suelto; lo demás del renglón es la nota; máximo 100) contra los padrones (nueva con dictamen, existente, repetida, no reconocida); las claves con cuenta en Aguas salen sin marcar. Con `crear: true` y `claves` crea las fichas en "Por visitar" o "Aviso pendiente" (con historial) y responde creadas/existentes; "Crear y preparar avisos" abre el lote de avisos con ambas. Auditoría `inmueble.ficha_rapida`. Banco: `frontend/qa-ficha-rapida.html` (`window.__enviado`).
- Solares baldíos (Control de entregas, pestaña "Solares", admin y Gerencia con `can_view_descartes`; no está en el menú lateral):
  - Motivo nuevo `SOLAR_BALDIO` ("Solar baldío") para el cierre del lote (`MOTIVOS_BASE` y `schema.sql`; "Otro" pasa a orden 8). Hay que avisar a los técnicos que lo usen.
  - Tabla `solares_baldios` (tipo CLAVE/ABONADO, llave, estado CONFIRMADO/DESCARTADO, nota; `migrations/20261203_solares_baldios.sql`).
  - `GET /api/entregas/solares` arma la lista con `solaresBaldiosRules.js` (5 pruebas): documentos no entregados con el motivo (confirmado) o con "solar/baldío/vacío/sin construir…" en la observación (por revisar), lotes baldíos del banco de clandestinos (`lote_baldio = 1`) y altas de administración. Cada solar con cuentas del padrón, saldo (capital, mora, total), servicios activos e historial de entregas de esas cuentas. `POST /solares` (agregar claves o abonados, admin), `POST /solares/descartar` ("No es solar": sale aunque se vuelva a detectar), `DELETE /solares/:id` (quita un alta o deshace un descarte). Auditado.
  - Pantalla `components/SolaresBaldios.jsx`: cifras planas, estadísticas por barrio, por saldo y por origen (tocar filtra), alta en lote, filtros, orden, páginas de 25, "Ver historial" (abre el documento). Imprimir (`print/SolaresPrint.jsx`, portal `.ent-acta-portal`) y PDF horizontal (`print/solaresPdf.js`) con lo filtrado. Reglas de pantalla en `utils/solares.js` (4 pruebas).
  - Banco: `qa-descartes.html?saldo=1#entregas/solares` (46 solares ficticios).
- Verificado: `npm test` del backend (383), `npm run test:entregas` (66) y `npm run test:dashboard` (23) del frontend, eslint de entregas y `npm run build`. En los bancos a 1440 y 390 px: ojito, hoja de la cartera, Ficha rápida (revisar y crear), Solares (filtrar, historial, no es solar, agregar, hoja impresa y PDF de 1 hoja). No se probó con sesión iniciada, contra MySQL ni con datos reales (la base local no tiene entregas); no se vio el diálogo de impresión real.

## Nota para Claude: ficha existente en Ficha rápida, traspaso de barrios y mapas por técnico (2026-12-03)

- Ficha rápida: una fila que ya tiene ficha trae `ficha` (`resumenFicha` en `fichaRapidaService.js`: etapa, creada, `ficha_impresa` = `printed_at`, `aviso_impreso` = `aviso_impreso_at`, fecha y plazo del aviso, comentarios). Doble clic en la fila (o el enlace "Aviso impreso el …" / "Ficha impresa el …" / "Ver ficha") despliega el detalle debajo sin cambiar la casilla. Si el aviso ya se imprimió, el motivo lo dice.
- El reparto de entregas (`entrega_reparto_barrios`) es la única fuente de "los barrios de cada técnico". `planos_asignaciones` (croquis asignados a usuarios) no se tocó.
- Traspaso: `entregas/components/TraspasoBarrios.jsx` (reglas en `utils/traspaso.js`, 4 pruebas): De / A (o "Dejarlos sin asignar"), barrios marcados, antes → después; los recibidos van al final de la ruta del destino. Guarda con `POST /entregas/reparto/lote` (todo o nada, auditado). Botón "Pasar barrios" en Reparto por barrio y "Pasar sus barrios…" en Planos. Los lotes abiertos no cambian.
- Planos y croquis › "Por técnico" (solo admin; `planos/MapasPorTecnico.jsx`): técnicos del reparto con sus barrios en orden de ruta y qué mapa sale de cada uno (`mapasTecnico.js`, 5 pruebas: última versión aprobada/publicada, si no el plano base, si no "sin plano"; códigos sin ceros a la izquierda). "Imprimir mapas" / "Descargar PDF" arman un PDF (`mapasTecnicoPdf.js`, pdf-lib): portada Carta con cifras e índice (ruta, código, barrio, claves, mapa, hoja) y después cada mapa. Un mapa que no carga sale en la portada como "No se pudo cargar".
- Banco: `frontend/tests/planos-tecnico.html` (4 técnicos y barrios 80–88 ficticios; el 86 da 404; `window.__registro`). Verificado ahí a 1280 y 390 px (PDF de 4 hojas, traspaso parcial de 3 barrios) y en `qa-ficha-rapida.html` (doble clic). `npm test` del backend (384), `npm run test:entregas` (70), `npm run test:planos` (14) y `npm run build`. No se probó con sesión iniciada ni con datos o planos reales.
- Revisión con impeccable (mismo día; crítica 25/40 promedio, sin segunda crítica): Ficha rápida, Por técnico y Pasar barrios pasan al mundo plano de Fichas (letra de la app, radio 6, filetes `#dfe5ec`, sin desenfoque ni sombra azul).
  - Ficha rápida › Revisión: franja de despacho fija con barra proporcional y grupos que filtran (Clandestino, Sin determinar, En Aguas, Ya tiene ficha, Aviso ya impreso, Quedan fuera); la tabla va ordenada por grupo. Una ficha con el aviso ya impreso sale sin marcar. Cada existente muestra "#id · Aviso impreso el …" y el plazo ("venció hace N días" en rojo, ≤ 3 días en ocre); el detalle se abre con la flecha o doble clic. En el teléfono la hoja ocupa todo el ancho y "Solo crear fichas" se oculta.
  - Por técnico: abre el primer técnico si no hay uno guardado; cada técnico lleva una minibarra de qué mapa tiene cada barrio (teal actualizado, azul plano base, ocre sin plano) y "N sin plano"; el detalle muestra su ruta como franja proporcional a las claves.
  - Pasar barrios: con destino elegido, dos columnas ("Se van de …" y "Ruta de … después", con los recibidos al final marcados "Recibe"); "Todos sus barrios" queda a medias si la selección es parcial; "Dejarlos sin asignar" va en su propio grupo.
  - Verificado en los bancos a 1366 y 390 px y detector sin hallazgos.

## Nota para Claude: ficha de solar baldío, elegidos y facturas por barrio (2026-12-10)

- Pedido del usuario: en Solares, el historial solo se veía como texto. Ahora cada solar tiene "Imprimir ficha" y "PDF" (una hoja carta): cómo se tomó como baldío, datos del padrón, ubicación con mapa y, ciclo por ciclo, la factura (del reporte de entregas), el técnico responsable y la deuda del padrón en ese ciclo.
- `GET /api/entregas/solares/ficha?llave=` (admin y gerente; en `managerAccess.js`): `fichaSolar` en `solaresBaldiosService.js`. Reglas puras en `solaresFichaRules.js` (4 pruebas): `cicloSolar` (corte declarado, ciclo en curso tras el último corte o mes calendario), `versionHasta`, `armarCiclosSolar` (máximo 12 ciclos; la factura de cada ciclo con `entregaDelCiclo`: sobrante, entregada si el barrio tuvo lote cerrado, sin lote) y `resumenCiclos`.
- El reporte de entregas no guarda montos: la deuda de cada ciclo sale de la copia del padrón importada hasta el cierre del ciclo (`padronSaldosHistoricos.js`: `importacion_padron_lotes` APLICADO + `cargarLote`, ahora exportado de `padronLotesService.js`, de MySQL o R2). Se bajan de una en una y se guarda en memoria solo el saldo de las cuentas de todos los solares (24 copias como máximo); la primera ficha puede tardar. El ciclo en curso usa el padrón vigente. Sin copia, el ciclo sale con "—".
- Ubicación: el punto de campo y, si no hay, `ubicarClaves` del SIG (catastro o lote; "aproximada" por el predio). La ficha ya no lleva mapa (a pedido del usuario: quitaba mucho espacio); muestra coordenadas y origen (`ubicacionPartes` en `utils/solaresFicha.js`).
- Casillas por fila (la selección se conserva entre páginas y filtros) y barra fija "N solares elegidos · Imprimir elegidos · PDF": clave, descripción (nombre, abonado, observación), barrio, "Tomado como baldío" y deuda (total y mora), con total.
- "Ver: Solares / Facturas no entregadas": cada factura no entregada de los solares filtrados (por ejemplo, el barrio elegido), la más reciente primero, con técnico, motivo y estado; Imprimir y PDF del encabezado usan esa vista. Las no entregadas de todas las cuentas de un barrio siguen en Descartes.
- Archivos: `print/SolarFichaPrint.jsx`, `SolaresElegidosPrint.jsx`, `SolaresFacturasPrint.jsx`, `solaresFicha.css`, `solarFichaPdf.js`; textos en `utils/solaresFicha.js` (4 pruebas). Banco: `qa-descartes.html?saldo=1#entregas/solares` responde la ficha con 10 ciclos ficticios.
- Verificado: `npm test` del backend (388), `npm run test:entregas` (74), `npm run build`; en el banco a 1440 y 390 px (ficha impresa 220 mm de 241, peor caso con 12 ciclos 217 mm; PDF de la ficha en 1 hoja generado en Node y revisado con PyMuPDF); `fichaSolar` contra MySQL local (sin entregas ni copias del padrón, solo el ciclo en curso; 404 y 403 correctos). No se probó con datos reales, con copias del padrón en R2 ni con sesión iniciada; no se vio el diálogo de impresión real.
- Rediseño de la pantalla (mismo día, con impeccable; propuesta en `.impeccable/review/solares-propuesta.html` y el pedido "más clean"): `SolaresBaldios.jsx` reescrito con su hoja `styles/solares.css` (se quitó el bloque `.ent-sol-*` de `entregas.css`; `.ent-exc-*` sigue compartido con Exclusiones). Detalle visual en DESIGN.md (Solares).
  - Pestañas Por revisar (por defecto si hay) / Confirmados / Descartados / Todos (`PESTANAS`; la certeza ya no es un filtro). Descartados lista los "no es solar" con "Volver a contar".
  - Decidir sin diálogo: "Sí es solar" = `POST /solares` con la clave (crea la alta manual y confirma), "No es solar" = `/solares/descartar`, "Quitar" = `DELETE`. La fila queda 5 s con "Deshacer" (borra lo creado o vuelve a agregar con la misma nota) y sale en 240 ms; se guarda en `retenidos` con su foto de antes para no saltar de lugar.
  - Teclado en las filas: ↑ ↓ Inicio Fin, Enter (detalle), X (elegir), S / N (decidir, solo admin en por revisar); al decidir, el foco pasa a la siguiente.
  - Franja de 6 ciclos por solar: el servidor la manda en cada solar (`franjaSolar` en `solaresFichaRules.js`, con prueba; `lotesDeBarrios` en el servicio hace una consulta de los lotes de esos barrios en 8 meses y los cortes). `armarCiclosSolar` acepta `semillas` para que un mes sin lote salga como "el barrio no tuvo lote". Textos en `utils/solares.js` (`motivoFila`, `ESTADOS_CICLO`, `tituloCiclo`, `resumenFranja`; pruebas).
  - Cifras que cuentan (`hooks/useCifraViva.js`, sin animar con `prefers-reduced-motion` o pestaña oculta), filas esqueleto al cargar y la columna lateral debajo de la lista si el contenedor mide menos de 1280 px (container query).
  - Banco: `qa-descartes.html?saldo=1#entregas/solares` ahora deshace descartes y altas y trae más solares "por revisar". Verificado ahí a 1440 y 390 px (decidir, deshacer, teclado S/N/Enter, detalle, elegidos, facturas por barrio, descartados; sin desborde), `npm test` del backend (389), `npm run test:entregas` (76), eslint de entregas sin errores, `npm run build` y detector de impeccable sin hallazgos. `franjaSolar` no se probó contra MySQL con lotes reales; no hubo revisión del agente de diseño.
- Cifras de Solares como listas de trabajo (mismo día; pedido del usuario: "¿dónde se ve cuáles tienen servicios? no me deja… ¿de qué me sirve esa información?"):
  - La franja de arriba se toca. "Servicios activos donde no hay casa" tiene un botón por servicio (Agua, Alcantarillado, Recolección, Barrido); "Deuda acumulada" y "Sin cuenta en el padrón" también filtran, y "Revisar N" lleva a Por revisar. Tocar una pasa a la pestaña Todos para que el número cuadre; otra vez, la quita. `SITUACIONES`, `cumpleSituacion` y `datosInspeccion` en `utils/solares.js` (pruebas).
  - Debajo sale la guía de la cifra elegida (qué significa, qué sigue, "Elegir estos N"). En los servicios, además, Todos / Sin inspección / Con inspección.
  - La lista tiene una columna Servicios (cuatro iconos en posición fija; agua en ocre). Con un servicio elegido, la última columna pasa de Decisión a Inspección: "Mandar a inspección" abre Nueva inspección con clave, abonado y trabajo puestos (`navigate` de `App.jsx` a `EntregasPage`); si ya hay, muestra su estado o lo que se encontró. La vista se guarda en `sessionStorage` (`controlaguas.solares.vista`) para volver a la misma lista.
  - Servidor: `GET /entregas/solares` manda `inspeccion` en cada solar (`inspeccionesPorClave` en `solaresBaldiosRules.js`: la abierta o la última cerrada de la clave, con cualquier motivo). Sin tablas nuevas.
  - Los elegidos (impreso y PDF) llevan los servicios de cada cuenta.
  - Verificado en `qa-descartes.html?saldo=1#entregas/solares` a 1600, 1366, 1180 y 390 px; `npm test` del backend (390), `npm run test:entregas` (79), `npm run build`. La consulta de inspecciones corre en MySQL local, pero ahí no hay inspecciones. No se probó el salto a Inspecciones con sesión iniciada ni con datos reales.
  - Encimado en producción (mismo día): con nombres y barrios largos la tabla crecía y sus botones quedaban debajo de "Por barrio". `.ent-sol-solares` ahora lleva `table-layout: fixed` con anchos por columna y recorta lo largo (completo en `title`); la columna lateral va al lado solo desde 1400 px de contenedor, y bajo 900 px los ciclos y servicios quedan en el detalle. El banco tiene uno de cada cuatro solares con nombre y barrio largos; medido sin sobrante a 1560, 1366, 1100, 820 y 390 px.

## Nota para Claude: "fetch failed" del bot de Telegram (2026-12-11)

- Síntoma: unos 120 "Error del bot de Telegram: fetch failed" por día en Railway (de ~3,400 sondeos). El bot se recupera solo a los 5 s.
- Causa: `api.telegram.org` tiene IPv4 e IPv6, y en ese caso Node abandona cada intento de conexión a los 250 ms (`autoSelectFamilyAttemptTimeout`). Telegram está a ~140 ms y Railway no sale por IPv6: si se pierde el primer paquete, falla antes de que TCP lo reenvíe (1 s). Visto en `network-flow`: un solo paquete de 74 bytes sin respuesta.
- Arreglo: `net.setDefaultAutoSelectFamilyAttemptTimeout(4000)` en `backend/src/server.js` (vale para todas las conexiones salientes del backend). El registro del bot ahora dice el motivo: "fetch failed (ETIMEDOUT)" (`describeTelegramError`).
- Los "Conflict: terminated by other getUpdates request" que salen al desplegar son normales: el contenedor viejo y el nuevo conviven unos segundos.
- Verificado: falla reproducida en local con una dirección que no responde (475 ms por defecto, 4 s con el ajuste) y `npm test` del backend (391). La recuperación del paquete perdido solo se puede confirmar en producción, contando los errores después de desplegar.

## Nota para Claude: consultas al bot de Telegram por persona y día (2026-12-11)

- Pedido del usuario: ver cuántas peticiones hacen al día los técnicos al bot y quiénes. Antes solo se guardaba `last_seen_at`; no hay historial anterior al despliegue.
- Tabla `telegram_consultas_dia` (día de Honduras + persona, total, última; `schema.sql` y `migrations/20261211_telegram_consultas_dia.sql`). Es un conteo: lo que buscaron no se guarda. Cuenta cada abonado o clave que escribe un chat autorizado; no cuenta `/start`, `/help` ni textos de más de 100 caracteres. En un grupo cuenta quien escribe. Si el conteo falla, el bot responde igual.
- `GET /api/users/telegram-chats/consultas?dias=7|14|30` (solo admin): `services/telegramConsultasService.js` (4 pruebas). Los autorizados sin consultas salen en cero; un chat eliminado conserva su nombre.
- Usuarios › Accesos de Telegram: `components/users/TelegramConsultas.jsx`, tabla persona × día (hoy primero); los días anteriores al conteo salen con "–".
- Tarjetas de chats: los botones van debajo de los datos; al lado tapaban el ID.
- Verificado: `npm test` del backend (395), conteo contra MySQL local, `npm run build` y `tests/users.html` (`?telegram=nuevo` para el estado sin datos) a 1366 y 390 px. No se probó con sesión iniciada ni con mensajes reales del bot.

## Nota para Claude: rediseño de Usuarios y accesos (2026-12-11)

- Pedido del usuario: la pantalla se veía apretada, plana, sin orden y muy larga. Eligió "lista y ficha al lado" (pestañas Usuarios / Telegram, todo en una pantalla) y un carácter "sobrio con más profundidad". Detalle visual en DESIGN.md (Usuarios y accesos); dirección en `.impeccable/surfaces/frontend-src-components-users-usersworkspace-jsx.md`.
- `UsersWorkspace.jsx` es ahora un solo componente a todo el ancho (antes `UsersSidebar` + `UsersContent`), con `FichaUsuario.jsx`, `NuevoUsuario.jsx`, `TelegramAccesos.jsx` (`useChatsTelegram`), `piezas.jsx` (Lista, Hoja, MantenerParaEliminar, FalloDeCarga) y reglas puras en `usuariosDatos.js` (`npm run test:usuarios`, 5 pruebas). Estilos en `usuarios.css`.
- La franja de la app sobre la pantalla se quitó para Usuarios; "Actualizar" vive en su encabezado. Se quitó `ConfirmDeleteUserModal`: eliminar una cuenta es "Mantener para eliminar", igual que un chat.
- `createUserLoaders` ya no vacía la lista si falla la consulta: guarda `usersError` y la pantalla ofrece Reintentar. `AccesosAdicionales` dejó de consultar de nuevo en cada redibujo de la app.
- De `styles.css` se quitaron unas 1,370 líneas de clases `users-*`, `user-*` y `telegram-*` que ya nadie usa.
- Bancos con datos ficticios compartidos (`src/qa/usuariosQa.js`): `tests/users.html` (`window.__fallar = true` simula fallos, `?telegram=nuevo`) y la app completa en `qa-shell-preview.html?vista=/usuarios`.
- Verificado en Chrome con datos ficticios de 1600 a 390 px: crear, corregir nombre, cambiar perfil, contraseña temporal, eliminar, autorizar y quitar acceso, fallo y reintento, volver en el teléfono; redibujar no consulta; `npm run build`; detector de impeccable sin hallazgos y dos rondas del agente de diseño. Lo último que señaló (el aviso de fallo quedaba debajo de las filas; ahora es una franja fija arriba, `FalloDeCarga` con `conDatos`) se corrigió y se probó, sin tercera ronda. No se probó con sesión iniciada ni con datos reales.
- Pantalla trabada en el teléfono (2026-12-18): bajo 1001 px la bandeja no tiene alto fijo y se desplaza la página, pero `.us-lista` y `.us-cuerpo` seguían con `overflow-y: auto` y `overscroll-behavior: contain`: se quedaban con el gesto aunque no tuvieran nada que desplazar y, con el dedo sobre la lista o la ficha (casi toda la pantalla), nada se movía. Bajo 1001 px ahora son `overflow: visible` y `overscroll-behavior: auto`. Medido en `qa-shell-preview.html?vista=/usuarios` a 375 px: la página baja 348 px sobre la lista y 500 px sobre la ficha (antes 0); a 1366 px la lista y la ficha siguen desplazándose por su cuenta. No se probó en un teléfono real.
- `npm run test:role-preview` ya fallaba en una prueba del service worker (`cache.match is not a function` en el simulacro); no se tocó.

## Nota para Claude: Mi día, la portada de los técnicos, y Reclamos en campo (2026-12-11)

- Pedido del usuario: la pantalla principal de los técnicos (Reclamos) era difícil y aburrida. Eligió "su día completo" al entrar y un carácter "vivo, con motivo de agua". Detalle visual en DESIGN.md ("Mi día y Reclamos en campo"); dirección en `.impeccable/surfaces/frontend-src-modules-midia-midiaworkspace-jsx.md`.
- "Mi día" (`/mi-dia`, vista `midia`, `modules/midia/`) es la vista por defecto de operador y validadora de campo (`getDefaultWorkspaceView`); nadie más la abre (`ROLES_CAMPO` en `roleAccess.js`).
- `GET /api/mi-dia` (`miDiaService.js`, reglas en `miDiaRules.js`, 6 pruebas) junta reclamos, lotes abiertos y plan, inspecciones, banco de clandestinos y lo hecho hoy. Si un área falla, llega `null` con su nombre en `fallas`. En la vista previa de rol se mira el día de un técnico real (`tecnicoObservado.js`, `?tecnico=`), elegido en la pantalla; Reclamos usa el mismo.
- Sin ficha de personal de campo enlazada (`vinculado: false`) la pantalla lo avisa y no dice "al día" en reclamos ni entregas.
- Sin señal: el último día queda completo en `sessionStorage` y, sin nombres ni números de abonado, en `localStorage` (`MI_DIA_STORAGE_KEY`); vale solo ese día y se borra al cerrar sesión.
- Enlaces: reclamo por `focusRequest`; `#entregas/lotes?lote=ID`; `#entregas/lotes?plan=1` abre el plan del técnico; `#inspecciones/resumen?inspeccion=ID` abre esa inspección; `abrirMisAsignaciones({ barrio })` filtra el banco.
- Reclamos: `ReclamosWorkspace.jsx` quedó para la oficina (sin cambios a la vista) y entrega sus datos a `ReclamosCampo.jsx` para el técnico. `listReclamos` manda al técnico `mio` por reclamo y `mios`; los suyos van primero. Los días se cuentan por calendario de Honduras (`diasCalendario`), igual que en Mi día. Se quitó `.rc.is-campo`.
- El archivo de reglas se llama `miDiaDatos.js` y la hoja `bandaAgua.css`: en Windows no pueden diferir del componente solo por mayúsculas.
- Banco: `qa-shell-preview.html?rol=operator&vista=/mi-dia` (datos en `src/qa/campoQa.js`: `&sin=1`, `&falla=inspecciones`, `&lote=1`, `&pocos=1`, `&suelto=1`, `&sinsenal=1`, `&previa=1`) y `qa-reclamos.html?rol=tecnico`.
- Verificado: `npm test` del backend (401), `npm run test:midia` (7), `test:reclamos` (3), `test:entregas` (79), `npm run build`, detector de impeccable sin hallazgos; `getMiDia` contra MySQL local con filas temporales (15 ms; se borraron); en el banco a 1440, 1366, 820 y 390 px con responder, volver y cada enlace. El agente de diseño hizo una ronda (arreglar) y sus ocho puntos se aplicaron, sin segunda ronda. No se probó con sesión iniciada, con datos reales ni en un teléfono.

## Nota para Claude: pestaña Hoy de Entregas rediseñada (2026-12-11)

- Pedido del usuario: "Hoy" estaba demasiado poblada y mezclaba días; en el teléfono la barra era engorrosa. Decisiones del usuario: Hoy muestra solo hoy, 5 pestañas a la vista + menú "Gestión", en el teléfono pesan tanto el técnico que cierra su lote como la oficina que mira al equipo, y la dirección "medidor y bitácora". Detalle visual en DESIGN.md (Control de entregas); dirección en `.impeccable/surfaces/odules-entregas-components-hoyjornada-jsx-55d055d1.md`.
- `components/HoyJornada.jsx` + `styles/hoy.css` reemplazan `AvanceJornada.jsx` y `MisLotesPorCerrar.jsx` (borrados). Medidor en arco con confirmadas, no entregadas y en ruta; "Por técnico" (tocar filtra); "En ruta" con "Cerrar lote"; "Lo que pasó hoy", bitácora armada de `created_at` y `closed_at` de los lotes del día. Reglas en `utils/hoyJornada.js` (7 pruebas en `npm run test:entregas`).
- `useAvanceJornada(api, { activo, fecha, conMes })` ya no pide los días anteriores; el avance del mes solo se pide para quien ve a todos y se muestra en Resumen. Los enlaces del Resumen a lotes van a Anteriores con sus filtros (`verLotes`).
- `EntregasPage.jsx`: `MenuGestion` (Reparto, Prioridad, Personal, Reportes, Exclusiones, Solares) junto a "Nuevo lote"; si solo hay una sección de gestión queda como pestaña. En el teléfono la barra inferior no cambió (4 + "Más"). El aviso rojo de lotes anteriores no sale en Hoy para la oficina.
- Banco: `frontend/qa-hoy.html` (`?rol=tecnico`, `?vacio=1`, `?todo=1`, `?muchos=1`, `?falla=1`; `window.__abierto`).
- Verificado en el banco a 1440, 1100 y 390 px (oficina y técnico, vacío, todo cerrado, error, siete técnicos, menú Gestión, filtro por técnico, abrir y cerrar lote), `npm run test:entregas` (86), `npm run build` y eslint. Una ronda del revisor de impeccable ("fix"): sus 7 arreglos se aplicaron y se revisaron en capturas, sin segunda ronda. No se probó con sesión iniciada ni con datos reales.

## Nota para Claude: Anteriores de Entregas con gráfica y filtro por día (2026-12-11)

- Pedido del usuario: que "Anteriores" filtre por día, sin transiciones toscas y con una gráfica; eligió "facturas por día" (entregadas, no entregadas encima y lotes sin cerrar rayados). Detalle visual en DESIGN.md (Control de entregas); dirección en `.impeccable/surfaces/odules-entregas-components-lotestable-jsx-11a01d0a.md`.
- `LotesTable.jsx` se reemplazó por `components/LotesAnteriores.jsx` + `components/GraficaDias.jsx` + `styles/anteriores.css`. Reglas en `utils/anteriores.js` (`serieDeDias`, que pasa a semanas con más de 62 días; `agruparPorDia`; textos de fechas; 6 pruebas en `npm run test:entregas`).
- Backend: `listLotes` acepta `dia_desde`/`dia_hasta` (el día o la semana elegidos, dentro del rango) y, con `por_dia=1`, manda `por_dia` (lotes, abiertos, asignadas, en ruta, entregadas, sobrantes y efectividad por fecha; hasta 400 días) calculado sobre el rango sin el día, para que la gráfica siga mostrando todo el rango. Las cifras, la lista y el acta siguen al día elegido.
- `useLotes` del historial: abre en 30 días, pide `por_dia` y trae 25 por página. Mientras consulta la lista queda atenuada (no se vacía) y la primera carga muestra esqueletos.
- La gráfica tiene un solo punto de tabulación (flechas, Inicio y Fin) y en el teléfono se desliza con lo más reciente o el día elegido a la vista.
- Banco: `frontend/qa-anteriores.html` (`?rol=tecnico`, `?vacio=1`, `?falla=1`, `?lento=1`).
- Verificado en el banco a 1440, 1100 y 390 px (rango, día por la gráfica y por "Ir a un día", semana que contiene el día, teclado, filtros, carga lenta, vacío y error), `npm run test:entregas` (92), `npm test` del backend (401), `npm run build` y eslint; la consulta nueva corre en MySQL local, pero esa base no tiene lotes. Una ronda del revisor de impeccable ("fix"): sus 9 arreglos se aplicaron y se revisaron en el banco, sin segunda ronda. No se probó con sesión iniciada ni con datos reales.

## Nota para Claude: supervisor de entregas en el perfil Reclamos (2026-12-18)

- Pedido del usuario: meter a un técnico al perfil Reclamos como "supervisor". Debe llevar un control propio de las facturas y mandar mensajes y comentarios sobre los lotes diarios. Lo que eligió:
  - Pantallas: Entregas y Reclamos.
  - Control de facturas: "Cuadre por técnico".
  - Mensajes: "Comentario por lote".
  - Permisos: abrir y cerrar lotes, corregir sobrantes, ver saldos y responder reclamos.
- El perfil sigue en el marco de consulta (`ConsultaCuentas`), no en la app completa, porque su lista de rutas es cerrada.
  - Menú: Buscar clave, Control de entregas (`EntregasPage` completa), Cuadre por técnico (`#entregas/cuadre`) y Reclamos de entrega (bandeja de la oficina: `ReclamosWorkspace` ahora trata `reclamos` como oficina).
  - Su campana (`AvisosComerciales`) tiene "Ver lote #N" cuando el aviso trae `lote_id`.
  - `App.jsx` le pasa `session` y `showAlert`.
  - Los estilos del buscador de consulta pasaron a `.cc-busqueda form[role=search]`. Antes alcanzaban al buscador de Reclamos y la lupa tapaba el texto.
- Permisos (backend):
  - `managerAccess.js` deja pasar a `reclamos` a `/api/entregas`, `/api/entregas/reclamos` y su campana, y a nada más (prueba en `managerAccess.test.mjs`).
  - En `entregasService.js`:
    - `isGestor` incluye `reclamos`, así que ve todo el equipo y abre, cierra y corrige lotes.
    - `veSaldo` y `puedeReabrir` también lo incluyen. Un lote REVISADO (ya salió en el informe semanal) solo lo reabre administración.
    - Informe semanal y reparto siguen solo para admin y operador (`operaOficina`).
  - `entregasReclamosService.js` lo trata como oficina: registra, responde y archiva.
- Comentarios por lote (`POST /api/entregas/lotes/:id/comentarios`, `comentarLote`):
  - Tablas `entrega_lote_comentarios` y `entrega_lote_comentario_avisos`.
  - Reglas puras en `entregasSupervisionRules.js`: 2–600 caracteres.
  - Cada comentario avisa al usuario del responsable, a quienes ya comentaron y, si escribe el técnico, a los supervisores activos. El aviso llega a la campana y por push con `entrega_lote_id`.
  - Gerencia y la vista previa no comentan.
  - El detalle del lote muestra la conversación (`LoteComentarios.jsx`): lo propio a la derecha; Ctrl+Enter envía.
- Cuadre por técnico (`GET /api/entregas/cuadre`, `entregasCuadreService.js`): automático y de solo lectura, sin tabla propia. Primero se hizo con casillas ("le diste / te devolvió"), pero el usuario pidió quitarlas: "ya se sabe cuántas facturas salen por barrio".
  - Facturas de un barrio = cuentas del padrón con ese código (una factura por cuenta, el mismo conteo de `leerRepartoBarrios`) menos las cuentas del padrón que están en Exclusiones.
  - Se comparan con la suma de `total_asignadas` de todos los lotes FACTURA del barrio en el ciclo vigente (`getCicloVigente`, o desde el día 1 del mes). Un barrio repartido en varios días suma todos sus lotes.
  - Estados (`estadoBarrioCuadre` en `entregasSupervisionRules.js`): De más, Faltan, Sin padrón, En ruta (algún lote abierto), Pendiente (sin lote) y Cuadra. `armarCuadreCiclo` agrupa por técnico: el del reparto o, si el barrio no tiene, quien hizo más lotes. Si otro técnico hizo el lote, se ve "Lo trabajó …". Pruebas en `entregasSupervision.test.mjs`.
  - Las notas de cobro no tienen total en el padrón y no entran.
  - Lo ven admin, Gerencia y Reclamos; el operador recibe 403.
  - Pantalla en `components/CuadreTecnicos.jsx` (`styles/cuadre.css`; textos y filtros en `utils/cuadre.js`, 4 pruebas): cifras del ciclo; filtros Con lote (el de entrada) / Con diferencia / En ruta / Cuadran / Pendientes / Todo; un grupo por técnico con sus barrios: facturas (con "−N" si hay exclusiones), registradas, diferencia, lotes con fecha (abren su detalle) y estado. En el teléfono, cada barrio es una tarjeta.
- Tablas de comentarios en `schema.sql`, `migrations/20261218_supervisor_entregas.sql` y el arranque de `db.js`.
- Estilos del marco de consulta (`consultaCuentas.css`): las reglas de `.cc` (botones, `h1`, `nav`) alcanzaban a Entregas y Reclamos dentro del marco. Ahora excluyen `.cc-modulo` con `:where(:not(.cc-modulo *))` y el menú usa `.cc-layout > nav`.
- La descripción del perfil en Usuarios cambió a supervisor.
- Verificado:
  - `npm test` del backend (409), `npm run test:entregas` (101), `test:reclamos`, `test:lookup` y `npm run build`.
  - Contra MySQL local, con un supervisor y un técnico ficticios (después se borraron con su lote, comentarios y avisos): el supervisor abre, cierra, reabre y vuelve a cerrar un lote; comenta; el técnico lo ve en su campana y responde; la respuesta llega al supervisor con `lote_id`; el supervisor recibe 403 en Clandestinos.
  - En el navegador con esa sesión, a 1200 y 375 px: comentario con Ctrl+Enter, "Ver lote" desde la campana y la bandeja de Reclamos.
  - Cuadre automático (después del cambio): `npm test` del backend (407) y `npm run test:entregas` (101). Se probó con un padrón ficticio temporal de 564 cuentas en seis barrios, dos exclusiones y lotes de cuatro técnicos; después se borró todo. Salieron Cuadra (incluido un barrio de dos días y uno con exclusiones), Faltan, De más y En ruta. La consulta tarda unos 25 ms. Se revisó en el navegador a 1366 y 390 px y el lote abre su detalle. No se probó con el padrón real.
- No se probó con datos reales ni en producción.
- Al desplegar:
  - Las tablas se crean al arrancar.
  - Hay que cambiar a la persona al perfil Reclamos en Usuarios.
  - Hay que enlazar su ficha de personal si también reparte.

## Nota para Claude: Buscar clave rápida, con saldo y factura del ciclo (2026-12-18)

- Pedido del usuario: la pantalla "Buscar clave" del marco de consulta (Comercialización y supervisor de entregas) "ultrafast", con el saldo bonito y un mensaje de si ya se entregó la factura. Respuestas: el saldo de Aguas va primero y en grande; la factura cuenta por ciclo de entregas (desde el último corte); Alcaldía debajo, compacta. Dirección en `.impeccable/surfaces/frontend-src-modules-lookup-consultacuentas-jsx.md`.
- Factura del ciclo (backend): `GET /api/claves/consulta` agrega `aguas.factura` a cada resultado y `ciclo` (desde/hasta). `facturaDelCicloService.js` guarda una foto del ciclo vigente (lotes FACTURA, no entregadas con su motivo y exclusiones) que vale 30 s y se renueva en segundo plano: solo la primera consulta la espera. Reglas puras en `facturaDelCicloRules.js` (`facturaDeCuenta`, con pruebas en `facturaDelCiclo.test.mjs`) sobre `entregaDelCiclo` de Exclusiones: ENTREGADA (el barrio tuvo lote cerrado y la cuenta no quedó de sobrante), SOBRANTE (con motivo y técnico), REENTREGADA, LOTE_ABIERTO, SIN_LOTE y OTRO_DEPARTAMENTO (está en Exclusiones). Una entrega no deja registro propio, así que "entregada" es esa deducción. Si la foto falla, `factura` va `null` y la pantalla lo dice sin romper la búsqueda. La respuesta lleva `Server-Timing` (buscar y facturas).
- `consultaCuentas.test.mjs` se puso al día (el supervisor sí recibe avisos) y entró a `npm test` con `facturaDelCiclo.test.mjs`.
- Pantalla: `modules/lookup/BuscarCuenta.jsx` + `buscarCuenta.css`; textos en `cuentaTextos.js` (pruebas en `npm run test:lookup`). `ConsultaCuentas.jsx` quedó solo como marco (menú, avisos, otras vistas); se quitaron de `consultaCuentas.css` los estilos del resultado viejo (`cc-fuente`, `cc-paneles`, `cc-busqueda`…).
  - Hoja de cuenta: titular con abonado y clave copiables y las acciones; saldo grande ("L", entero y centavos en tres tamaños) con barra capital/intereses; a la derecha, la factura del ciclo en un recuadro de color (verde entregada, rojo no entregada, azul en reparto, gris el resto). Pie con servicios activos y fecha del padrón. Alcaldía en una franja debajo, con el aviso de "solo coincide el lote".
  - Varias coincidencias: lista a la izquierda (arriba en el teléfono) que se recorre con ↑ ↓ desde el buscador, en vez del select.
  - Teléfono: saldo y factura antes que los botones (`.bc-cabeza { display: contents }` y `order`).
- Velocidad: lo anterior se queda atenuado mientras llega lo nuevo (antes se borraba en cada tecla); las búsquedas se guardan en memoria de la pestaña 60 s (repetir una no consulta; nada va a `localStorage`); espera de 90 ms para números y 160 ms para nombres; la línea de "buscando" solo sale si tarda más de 160 ms; la hoja de impresión se baja solo al imprimir; al volver a Buscar clave sigue lo último buscado. Hay "Búsquedas recientes" de la pestaña en la primera vista.
- Banco: `frontend/qa-buscar.html` (`src/qa/buscarPreview.jsx`, claves ficticias 99-…; `?rol=reclamos`, `?lento=1`; `window.__registro`).
- Revisión de impeccable (una ronda, "fix"): sus 7 arreglos se aplicaron sin segunda ronda: la factura pasó a panel de la hoja (no caja dentro de caja), iconos propios por estado, tuteo, contraste del texto de ejemplo, la clave sin cuenta en Aguas en una sola hoja con el saldo municipal en grande, y teclas `kbd` en la lista. Detalle visual en DESIGN.md (Buscar clave).
- Verificado: `npm test` del backend (415), `npm run test:lookup` (6), eslint y `npm run build`; en el banco a 1440 y 390 px (una cuenta, nueve coincidencias con flechas, solo Alcaldía, saldo a favor, solo lote, repetir una búsqueda sin consultar, Imprimir). No se probó con sesión iniciada, contra MySQL con lotes reales ni con el padrón real.

## Nota para Claude: menú lateral con borde líquido (2026-12-20)

- Pedido del usuario: el menú de un shot de Dribbble (Robin Holesinsky, "Sidebar navigation menu bar expansion animation"), con los colores de la app, y que no se encime ni se corte con modales y subpantallas. Detalle visual en DESIGN.md (Menú lateral).
- `components/sidebar/olaBorde.js`: física pura del filo (10 puntos con resortes; 6 pruebas, `npm run test:sidebar`). `useOlaBorde.js` la dibuja: mientras dura (`data-ola` en el aside) el fondo es un SVG, el contenido se recorta con el mismo trazo y el botón va montado en el filo. En reposo todo es CSS; si no hay cuadros (pestaña oculta) termina solo a los 1.6 s.
- El margen de `.page-shell` ya no se anima: cambia una vez y el contenido se desliza con `transform`. Con 300 fichas el margen animado costaba hasta 90 ms por cuadro; ahora hay un solo reacomodo al inicio (~160 ms en desarrollo). Si hay una capa `position: fixed` a la vista dentro del contenido (Puntos GPS, barra flotante, cajón), no se desliza, porque el `transform` la correría.
- Modales: `sidebar.css` baja el menú a `z-index: 0` con una lista de fondos que tienen menos de 120 (`body:has(...)`). Un fondo nuevo con z-index menor de 120 debe agregarse ahí. `--current-sidebar-width` se fija también en `:root`: los cajones en portal reservaban siempre 264px y salían corridos con el menú angosto.
- Otros arreglos: el grupo que uno abría se cerraba solo en cada redibujo de la app (el efecto dependía de `sections`); la tarjeta de un grupo se cierra al abrir "Probar como otro rol" o "Cambiar contraseña".
- Encabezado con el icono de la app (`/icons/icon-192.png?v=2`, el que precarga `sw.js`) y el nombre "Control Aguas"; antes, el escudo y "Aguas de Choluteca". `AppSidebar` ya no recibe `logo`.
- Teléfono (2026-12-21): el menú abierto pasa de `min(86vw, 300px)` a `min(68vw, 244px)`, con renglones de 40–42px y sin el círculo de la inicial en el pie, para que quepa el nombre.
- Para volver al menú anterior: `git revert` del commit "Menú lateral con borde líquido…" y push a `main`. La versión anterior es el commit `4ab010e` (etiqueta local `menu-lateral-anterior`).
- Teléfonos lentos: si la onda pierde 3 cuadros (más de 34 ms) se corta y el menú queda abierto; a la segunda vez, o con 2 GB de memoria o menos (`navigator.deviceMemory`, solo Chrome), abre de una vez (`data-ligero`) hasta recargar. Medido con el banco compilado en Chrome sin ventana a 375 px, frenando el procesador de una i7-13620H: a 6× más de 90 cuadros por segundo; a 12× en Clandestinos el freno la quita y abre en ~230 ms, igual que sin animación. El freno de Chrome no frena la tarjeta gráfica: falta un teléfono real.
- Verificado en `qa-shell-preview.html` a 1440, 1366, 1280 × 640 y 375 px: ficha, ficha rápida, nueva inspección, contraseña, generar documento, probar rol, buscador, Puntos GPS, SIG y barra flotante. Los fondos de Consultas, Padrón, abonados del barrio y Apuntes se probaron con un fondo de prueba, no abriendo su modal. Entregas y Tablero no cargan en ese banco (sus datos vacíos dan fechas inválidas), así que no se vieron con el menú. No se probó con sesión iniciada ni en un teléfono real.

## Nota para Claude: Consultas y Cobranza rápidas, y avisos que abren su registro (2026-12-20)

- Síntomas: Consultas/Cobranza tardaba mucho en abrir (también en el teléfono); "Mapa del equipo" no servía y los avisos de la campana llevaban ahí.
- Causas medidas en producción (registros HTTP de Railway): al entrar a Consultas se pedía `/claves/alcaldia/compare`, 42 MB y 2.6–4.1 s, aunque solo lo usa la pestaña "Alcaldía vs Aguas"; `/claves/alcaldia/meta` (320 bytes) releía el archivo de 29 MB en cada consulta y detenía a todo el servidor; nada iba comprimido (la lista de Cobranza son 3.6 MB y el JS + CSS inicial 1.55 MB); y el navegador preguntaba permiso (OPTIONS) antes de cada consulta.
- Arreglo:
  - El cruce se pide al abrir su pestaña y con `?resumen=1` (`resumenCruceAlcaldia`: totales, barrios y claves sin coincidencia con 8 campos; se guarda por versión de los dos padrones). El completo queda para la impresión que compara fichas (`loadAlcaldiaComparison({ completo: true })`) y para el backend.
  - `reloadAlcaldiaRecords` solo relee si cambió la fecha del archivo.
  - `compression` en `app.js` (brotli o gzip; `/api/auth` queda fuera) y `maxAge` de 2 horas en CORS. `frontend/server.js` comprime js, css, html, json y svg una vez y los guarda en memoria.
  - Cobranza conserva la última lista en memoria (`useCobranza().lista`): al volver se ve al instante y se actualiza por detrás. Se borra al cambiar de usuario y al recargar; no va a `localStorage`.
- Campana: `enlaceDe` (`teamActivityService.js`) ahora también da enlace a inspección (con su id), reclamo, plan de entregas, punto GPS, plano, hallazgo y código de barrio; `abrirActividadEquipo` (`App.jsx`) los abre. Lo que no tiene registro abre la lista de Actividad del equipo. Gerencia usa `vistaGerencia` (`roleAccess.js`), que solo devuelve pantallas que puede abrir.
- El mapa del equipo y el envío de GPS desde el teléfono se quitaron de la app a pedido del usuario (mismo día). Para recuperarlos: el commit `f9907fd` (etiqueta local `mapa-del-equipo`) es el último que los tiene; el que los quita se deshace con `git revert`. "Actividad del equipo" está en Sistema y es solo el registro.
  - `POST /api/profile/ubicacion` sigue respondiendo 204 sin guardar, para los teléfonos con la versión anterior abierta (un error llenaría "Fallas"). Se puede borrar en 2027.
  - La tabla `tecnico_ubicaciones` ya no se crea ni recibe datos. En producción sigue existiendo: lo que tenga vence a los 30 días al arrancar el servidor (`db.js`), y no se borró nada más.
- Verificado con backend y app compilada en local, padrones sintéticos (19,000 cuentas y 43,000 claves de Alcaldía): Cobranza abre en 0.28 s y al volver en 0.09 s; la lista viaja en 388 KB (4.6 MB sin comprimir), el cruce resumido en 366 KB, el JS + CSS inicial en 352 KB, y `alcaldia/meta` pasa de ~400 ms a 2 ms. Seis tipos de aviso probados desde la campana con datos simulados. El service worker guarda sus 126 archivos y abre sin servidor igual que antes. No se probó en producción ni en un teléfono real.

## Nota para Claude: Cobranza rediseñada y sus hojas impresas (2026-12-21)

- Aprobado por el usuario en maquetas: al entrar se ve un Resumen; tarjetas de color; "solo pulir" lo que ya tenía; las hojas impresas van sin tarjetas, sin la palabra "padrón" y solo con la fecha. Detalle visual en DESIGN.md (Cobranza).
- Abonos sin marcar: `GET /claves/cobranza?cambios=1` ahora manda también `otros` (cuentas que bajaron contra el corte anterior y no estaban marcadas como impresas; `bajasDelCorte` en `cobranza.js`) y `previo` (código y fecha de ese corte). Solo compara cuentas con el mismo abonado, clave y titular. `otros: null` = no hay corte anterior. Las marcadas se siguen comparando con su propia impresión. Se calcula una vez por versión del padrón (`compararPrevio`), sin retener el corte anterior completo. Una baja puede ser un pago o un ajuste.
- Pantalla: `tabs/CobranzaTab.jsx` (pestañas Resumen, Por revisar, Abonos, Inconsistencias, Seguimiento), `ResumenCobranza.jsx`, `AbonosCobranza.jsx` y piezas en `cobranzaPiezas.jsx`; clases `cz-*` en `cobranza.css`. Se quitaron `AbonosImpresos.jsx` y `Cartera.jsx`. Con nota, Excluidas, Excel, WhatsApp, Informe por barrio, Estado de cartera, Gráficas y el PDF original del reporte están en "Más"; "Nuevas en este corte" está en Tendencia. En el teléfono la nota se pone eligiendo una sola cuenta.
- Marcar impresas ya no usa `window.confirm`: después de imprimir sale una franja con "Sí, marcar N cuentas".
- Hojas: `cobranzaHojas.js` (jsPDF puro) e `informeCobranza.js`. Imprimir usa el mismo PDF en un marco oculto; en teléfonos lo guarda. Las demás consultas siguen con `padronDocumento.js`. La fecha es la del código FoxPro del corte (`fechaVigente`), no la de subida.
- Banco: `frontend/qa-cobranza.html` (`?sinPrevio=1`, `?falla=1`, `?lento=1`, `?cuentas=N`, `?vista=`).
- Verificado en el banco a 1366 y 390 px (accesos del Resumen, elegir, imprimir y marcar, fallo, sin corte anterior, redibujar no consulta) y cada PDF revisado como imagen (224 abonos en 5 hojas); pruebas de backend y de Consultas y `npm run build`. No se probó con sesión iniciada ni con el padrón real, ni se vio el diálogo de impresión.

## Nota para Claude: Cobranza abre al instante (2026-12-21)

- Medido en producción (registros HTTP): al entrar bajaba la lista completa (470 KB, 90–990 ms), solo después pedía `?cambios=1` (75 KB), y lo repetía en cada entrada. El `?resumen=1` del inicio de sesión se cancelaba y se repetía al llegar la fecha del padrón.
- Portada: `?resumen=1` manda ya sumado todo lo que muestra el Resumen (`portadaCobranza` en `services/cobranza.js`: totales, 50 deudores, barrios y 50 abonos; ~3 KB). `useCobranza` la lee al iniciar sesión y la pantalla se dibuja con ella mientras baja la lista. Con la lista en memoria se calcula en el navegador (`portadaDe` en `cartera.js`). Las dos deben dar lo mismo: lo comprueba una prueba en `cartera.test.mjs`; si cambia una, cambia la otra.
- 304: la lista, `cambios` y `resumen` llevan un ETag de lo que las compone (corte, notas, marcas, reportes, comparación) que se revisa antes de armar la respuesta; el navegador pide con `revalidate: true`. La copia de `apiFetch` se borra al cambiar de sesión.
- La lista y `cambios` se piden a la par. "Actualizar" ya no vacía la pantalla. Los datos de Consultas (reporte de servicios, metas, barrios) esperan 2.5 s si se entra a Cobranza (`enCobranza` en `useAdminDataEffects`).
- `prepararCobranza()` arma la comparación con el corte anterior al arrancar el servidor, y la de impresas se conserva mientras no cambien las marcas de otros cortes (antes volvía a R2 cada minuto). Si MySQL tarda en estar listo no se reintenta: la arma la primera consulta.
- Vista: avisos y "Seguimiento de impresas" en un solo renglón, fecha de los saldos en "Por cobrar", barras con fondo, "Al día" y número de cuentas en las listas, control de filas abajo y esqueleto de carga (`EsperaResumen`).
- Verificado: `npm test` del backend (431), `npm run test:requests` (30), `npm run build`, `qa-cobranza.html` (`?portada=1`, `?lento=1`, `?falla=1`) a 1560 y 375 px, y la app compilada con sesión de prueba, MySQL local y 25,200 cuentas ficticias: abre en 130 ms y repetir la lista pasa de 834 KB a 300 bytes. No se probó con R2, con el padrón real ni en producción.

## Nota para Claude: técnico "Completado" y los tres primeros (2026-12-21)

- Pedido del usuario: un aviso cuando un técnico completa sus barrios, un mensaje "Completado" en el avance y felicitar en la portada de los técnicos a los tres primeros en terminar.
- Completado = todos los barrios de su reparto tienen lote cerrado en el ciclo, ninguno abierto y las FACTURAS repartidas llegan al 80 % de lo esperado (la menor entre el promedio y el último ciclo). Lo del 80 % es porque los barrios grandes van en varios días: con el primer lote ya salen "con cierre". Sin historial de facturas basta el cierre. Reglas en `entregasCompletadoRules.js` (6 pruebas).
- `GET /entregas/avance-mes` manda `completados` (lugar y hora) y `parcial` en el barrio a medias; la pantalla dice cuál y cuántas facturas lleva.
- Aviso: al cerrar un lote (`avisarSiCompleto`), una vez por ciclo y técnico, a todos los administradores (también a quien cerró). Campana y push; abre el lote. Tabla `entrega_completados` (`schema.sql`, `migrations/20261221_entrega_completados.sql` y arranque de `db.js`): guarda la hora, que no cambia al reabrir y corregir. El mensaje usa `entrega_recordatorios` con fase `COMPLETADO`. Quien quede completo por un cambio del reparto sale "Completado", pero sin aviso.
- Mi día: `completados` (`getCompletados`, guardado 60 s) y la franja `Podio`. Siempre tres lugares: primero los que terminaron (medalla llena, con el día) y, si son menos de tres, los más adelantados ("Lleva 8 de 10 barrios", solo el aro), por parte de barrios terminados y luego por documentos entregados (`enCamino`). Banco: `&podio=camino`.
- Bancos: `qa-avance-mes.html?completo=1&lista=5` (completo) y `lista=2` (a medias); `qa-shell-preview.html?rol=operator&vista=/mi-dia&podio=1` o `podio=yo`. Vistos a 1366 y 390 px.
- Verificado: `npm test` del backend (437), `npm run test:entregas` del backend contra MySQL local en base temporal (`ENTREGAS_TEST_PORT=3306` y `ENTREGAS_TEST_PASSWORD`), `test:entregas` (101) y `test:midia` (8) del frontend, eslint y `npm run build`. No se probó con sesión iniciada, con datos reales ni la notificación en un teléfono.

## Nota para Claude: difusión a todos los técnicos (2026-12-21)

- Pedido del usuario: que sus mensajes y avisos del sistema como "Completado" les lleguen a todos los técnicos.
- Campana de administración › "Escribir a todos los técnicos" (`components/DifusionDialog.jsx`): mensaje de hasta 1,000 caracteres, últimos 5 con quién lo leyó, y quiénes no tienen avisos en el teléfono. Solo admin, nunca en vista previa.
- Reciben: usuarios activos operador, validación de campo y transporte (`ROLES_DIFUSION` en `difusionRules.js`). Quien esté en personal de campo sin usuario no recibe nada.
- `GET/POST /api/profile/difusion` (`difusionService.js`). Una copia por persona en `user_profile_messages`, más `difusiones` y `difusion_avisos` (`schema.sql`, `migrations/20261221_difusion_tecnicos.sql` y arranque de `db.js`). El mismo texto del mismo autor en 5 minutos responde 409. Para otro aviso del sistema: `guardarDifusion(connection, …)` dentro de la transacción y `emitProfileMessage` después del COMMIT.
- "Completado" va por difusión una vez por ciclo y técnico; quien terminó recibe su felicitación. Administración sigue con su propio aviso, que abre el lote.
- Nuevo ciclo: al declarar el corte (`cerrarCicloEntregas`) sale `textoCicloNuevo` con el día en que empieza. Sin corte declarado no hay aviso (el cambio de mes calendario no avisa). Si el aviso falla, el corte queda hecho.
- El técnico lo lee completo en la campana y lo cierra con "Entendido"; abrir Mi perfil también lo marca leído. La notificación abre `/#avisos`, que muestra la campana.
- Banco: `qa-shell-preview.html?difusion=1` (admin) y `&rol=operator&vista=/mi-dia`.

## Nota para Claude: campana y menús de la barra (2026-12-21)

- En Puntos GPS el panel de la campana salía cortado: `.page-shell` recorta (overflow) y medía 143 px porque el visor es `position: fixed`. Ahora tiene `min-height: 100dvh` solo en pantalla (`app/appChrome.css`). Auditoría recortaba la barra con `overflow: hidden`, y el panel de Control territorial (z-index 500) pasaba por encima: `isolation: isolate` ahí y en todo `.leaflet-container` de la app.
- El menú de la cuenta no se cerraba al tocar fuera ni al cambiar de pantalla y se encimaba con la campana. Los dos cierran con `pointerdown` en captura (el mapa puede cancelar el toque y `mousedown` no llega).
- Verificado con el banco `qa-shell-preview.html` en 20 pantallas a 375 y 1366 px, midiendo qué elemento queda encima de cada panel. No se probó en un teléfono real.

## Nota para Claude: entrada y salida de la sesión suavizadas (2026-12-21)

- Antes, al ingresar salía una tarjeta borrosa "Abriendo sesión…" y la app aparecía de golpe. Ahora el botón muestra que está trabajando, el agua cubre la pantalla con el saludo y la app aparece en 0.56 s; con el menú lateral a la vista (≥ 769 px), la gota viaja hasta el icono de la app. Cerrar sesión usa el mismo fundido.
- `app/transicionSesion.js` (`cambiarSesion`, 3 pruebas en `npm run test:role-preview`) usa View Transitions con `flushSync`; `html[data-sesion]` existe solo mientras dura. Sin soporte, con movimiento reducido o con la pestaña oculta, el cambio es directo. Estilos en `app/transicionSesion.css`.
- Durante el saludo se baja la primera pantalla del perfil (`MODULE_LOADERS`): mínimo 0.55 s, como antes, y 1.5 s como máximo si la señal es mala.
- Banco: `qa-shell-preview.html?ingreso=1&rol=operator&vista=/mi-dia` (la contraseña "mala" falla).
- Verificado en Chrome sin ventana a 1366 y 390 px: entrar, fallo, salir y movimiento reducido; `npm run build`. No se probó contra el servidor real ni en un teléfono.

## Nota para Claude: ingreso con estilo líquido (2026-12-21)

- `app/LoginScreen.jsx` + `app/ingreso/`: un puente colgante dibujado (`PuenteIngreso.jsx`, SVG; reemplazó la foto, que el usuario ya no quería), agua baja y un panel blanco sin caja con el filo líquido (a la derecha en computadora; desde abajo en el teléfono, ≤ 860 px). El usuario descartó antes un formulario de vidrio flotante: pidió minimalismo, poco movimiento y que el puente luzca.
- El agua sube al escribir usuario y contraseña, al enviar (Enter o botón) el botón se hunde y suelta una onda que empuja el agua, se agita al consultar y cubre la pantalla con el saludo al aprobarse; si falla, baja. `AguaIngreso.jsx` dibuja agua y panel en un canvas y mide el panel del DOM; `nivelAgua.js` es solo cálculo (3 pruebas en `npm run test:role-preview`). Con movimiento reducido todo queda quieto.
- Marca en el ingreso (pedido del usuario): "CAS" con etiqueta "Beta" y "Control Aguas System" en pequeño. Al abrir se lee el nombre completo, las letras se borran y quedan las siglas. Las letras llevan degradado blanco a celeste, puesto letra por letra (en la palabra completa asoman las letras borradas). `GotaMarca.jsx` es la gota plana nueva; el agua de adentro se mece. `--ing-cielo` reserva el alto de la marca para que las torres no la toquen. El menú, el icono y el nombre de la app instalada siguen como "Control Aguas" hasta que el usuario lo apruebe.
- `ingreso.css` va todo bajo `.ingreso`. "Validando sesión…" usa `.ingreso-espera`, con el mismo azul de `#arranque` en `index.html`. Las reglas `.login-*` de `styles.css` y las tres imágenes de `assets/login` se borraron (2026-12-21); `.auth-fx` se conserva porque la app lo usa.
- Verificado en Chrome sin ventana a 1920 × 1000, 1366 × 800, 1280 × 600, 644 × 842, 390 × 844 y 320 × 568. No se probó en un teléfono real ni con el servidor real.

## Nota para Claude: Reclamos rediseñado con reporte impreso y PDF (2026-12-21)

- La oficina (admin y perfil Reclamos) usa `ReclamosOficina.jsx` con `LineaEspera`, `ExpedienteReclamo` y `ReporteReclamos`; `ReclamosWorkspace.jsx` conserva los datos. Reglas en `reclamosMesa.js`. Detalle visual en DESIGN.md. El técnico (`ReclamosCampo.jsx`) no cambió y sigue con la impresión HTML (`ReclamosImpresion.jsx`).
- `GET /entregas/reclamos` manda a la oficina `abiertos` (hasta 300, del más antiguo al más nuevo, sin importar filtros) para la línea de espera. Con un servidor viejo se usa `items`.
- Reporte: `reclamosReporte.js` trae todas las páginas del filtro, sobrantes y mapas; `reclamosPdf.js` es puro (jsPDF). Con más de 60 claves las fichas salen sin mapa. Imprimir usa `utils/imprimirPdf.js` (marco oculto; en teléfonos guarda el PDF), compartido con Cobranza.
- Tras una acción se recarga con `recargar` (la consulta vigente), no con `cargar`: archivar varios y cambiar de pestaña mostraba la lista anterior.
- Banco: `qa-reclamos.html` (`?reclamos=N`, `?vacio=1`, `window.__fallar`); el del técnico sigue en `?rol=tecnico`.

## Nota para Claude: tiempos por barrio de cada técnico (2026-12-21)

- Pedido del usuario: tocar a los primeros de Mi día y ver sus tiempos por barrio con porcentaje de tiempo y de facturas; el administrador también. Tarjeta `midia/TarjetaTiempos.jsx` + `tiempos.css`: en Mi día (los tres lugares), en el Tablero (nombre del técnico en "Entrega de facturas") y en el Avance del mes ("Tiempos por barrio" con un técnico elegido). Ahí la ven todos los que ven al equipo.
- Reglas en `entregasCompletadoRules.js`: `armarTiempos` (uno) y `armarTiemposEquipo` (oficina, `tiempos` en `/entregas/avance-mes`; en Mi día va dentro de cada `primeros`). El tiempo de un lote va de `created_at` a `closed_at`; no se mide si se cerró otro día o sale a más de 200 documentos por hora (se anotó después). Lotes simultáneos no suman doble en el total. Solo cuentan los lotes que cerró a su nombre en barrios de su reparto.
- Los datos de producción no se revisaron: si la oficina abre los lotes mucho antes de salir, el tiempo sale largo.

## Nota para Claude: el perfil Reclamos recibe los avisos y abre en sus reclamos (2026-12-21)

- Causas: `avisarReclamo` solo avisaba a operadores y validadoras (nunca al perfil Reclamos) y una respuesta no avisaba a nadie; `managerAccess.js` le cerraba `/api/profile/push`; su marco (`ConsultaCuentas`) abría siempre en Buscar clave y su campana no tenía "Activar avisos" ni abría reclamos.
- Ahora: reclamo nuevo → responsable, equipo de campo y supervisores; respuesta → supervisores y quien lo registró (`armarAvisosRespuesta`), salvo que se guarde el mismo texto. El perfil Reclamos también recibe las difusiones (`ROLES_DIFUSION`).
- Entra en Reclamos de entrega. Su campana tiene "Ver reclamo #N" y "Activar avisos"; una notificación abre `/reclamos?reclamo=ID`. En la oficina, `focoId` abre el expediente (también desde la campana de administración).
- Lista: "Más antiguos primero" / "Más recientes primero" (`orden=RECIENTES`); el reporte respeta el orden.
- Banco: `qa-reclamos.html?rol=supervisor`.

## Nota para Claude: total de facturas por barrio y Tablero con depósitos (2026-12-21)

- Total de facturas corregible: tabla `entrega_barrio_facturas` (`schema.sql`, `migrations/20261221_entrega_barrio_facturas.sql` y arranque de `db.js`), `PUT`/`DELETE /api/entregas/cuadre/barrios/:codigo` (admin y Reclamos; auditoría `entrega_total_barrio`). Vale para el Cuadre y para decidir si un barrio quedó completo (umbral del 80 %), y sigue en los próximos ciclos hasta "Volver al automático". Al guardar se revisa `avisarSiCompleto`: si con el total nuevo el técnico termina, sale su aviso de siempre.
- Dónde: el número de Facturas del Cuadre y, en el Avance del mes con un técnico elegido, el botón de cada barrio (`TotalBarrioDialog.jsx`). Gerencia y operador no lo ven.
- Tablero de administración: `Depositos.jsx` (cinco áreas y otros menús), `PendientesTablero.jsx` y `areasDatos.js` (reglas, 6 pruebas); diseño en DESIGN.md. Se quitaron de esa pantalla "Barrios con mayor mora", "Mora por servicio", "Campo" y los medidores repetidos; siguen en Gerencia, que usa la otra rama de `DashboardWorkspace.jsx` (`hideSync`). Con eso el administrador ya no tiene la sumatoria impresa de barrios elegidos; "Cartera" y "Por barrio" se imprimen junto a la gráfica.
- `useMapaOperaciones.js` tiene los datos que comparten el Mapa de operaciones y el Tablero; `useSondeo.js`, la consulta cada minuto con la pestaña a la vista (entregas y `/entregas/reclamos`).
- Verificado: backend (448) e integración de entregas contra MySQL local; `test:dashboard`, `test:entregas`, eslint y `npm run build`; en bancos a 1560, 1366 y 390 px (clics de cada depósito y pendiente, fallas, sin atrasos, Gerencia, corregir y quitar un total). No se probó con sesión iniciada ni con datos reales.

## Nota para Claude: Tablero más rápido (2026-12-21)

- Medido en producción antes del cambio (registros HTTP, 18–21 dic): mediana de 15–180 ms por consulta, pero 1–2 s en el 5 % más lento, incluso en `/claves/alcaldia/meta` (320 bytes). Era el servidor detenido: tras cada despliegue abría hasta 20 padrones viejos en el hilo principal, y el Tablero los pedía en 4 grupos seguidos.
- Los cortes viejos se bajan, abren y resumen en un hilo aparte (`hiloPadron.js`, `hiloPadron.worker.js`; el cálculo puro está en `cortesPadron.js`). El hilo abre su propia conexión, hace una tarea a la vez y se cierra a los 30 s sin trabajo. Con un `pool` o un `r2` de prueba se calcula en el mismo hilo.
- `prepararTablero()` corre al arrancar, después de `prepararCobranza()`: deja en memoria el reporte de servicios, la comparación y hasta 32 cortes. En los registros sale "Tablero preparado en N s".
- `GET /claves/padron/lotes/tablero?resumenes=1` manda en la primera respuesta los cortes que ya están en memoria; lo que falte se pide por grupos, como antes.
- `getAguasServiceReport` se guarda mientras no cambien el padrón ni el catálogo de barrios. El catálogo (`barrioCodeService.js`) ya no se lee del disco por cada cuenta sin barrio.
- `/clandestinos/fichas?resumen=1` y `/clandestinos/banco?resumen=1` mandan solo cifras y fechas de plazo; los usan el Tablero y el Mapa de operaciones cada minuto.
- En el navegador, `cacheCortes` (de `App.jsx`, por sesión) guarda también avance, reclamos, procesos y comparación: al volver al Tablero se ve lo último al instante y se actualiza por detrás. La fecha del padrón, que llega después, ya no repite consultas.
- El dibujo no era el problema: 6 ms por redibujo con 127 barrios (React en desarrollo). Por eso `DashboardWorkspace.jsx` no se partió.
- Verificado con 19,000 cuentas ficticias: el bloqueo más largo del servidor baja de 174 a 23 ms; el reporte de servicios, de 50 a 0 ms al repetirlo. Contra MySQL local con dos lotes temporales (se borraron). Backend 451 pruebas, `test:dashboard` 39, `test:entregas` 104.

## Nota para Claude: primera vista de Buscar clave (2026-12-22)

- El usuario eligió entre tres maquetas la "barra redonda": `SelloLineal.jsx` (versión en línea del sello, sin letras) arriba en lugar del título, barra redonda de 680 px debajo, sin botón "Buscar" (Enter sigue buscando). Descartó las tarjetas de recientes y el buscador con título y botón azul.
- Sello con efecto y sello grande de fondo (`.bc-fondo`, fijo bajo el buscador), pedidos después. El naranja marca la velocidad: `vueltas` gira el tramo del aro una vuelta por búsqueda y `demora` es el tiempo real de respuesta medido en el navegador; se muestra solo si bajó de 1 s ("al instante" si estaba en memoria).
- Recientes en lista con "Limpiar" (vacía `recientes`, que solo vive en memoria de la pestaña). El logo oficial sigue en la barra y en los documentos.
- Minitutorial `GuiaDobleHoja.jsx` para quien puede imprimir: explica "Dos por hoja" → "Añadir segunda" → "Imprimir ambas" / "PDF doble". Con "Entendido" queda como enlace (`localStorage`, `controlaguas.buscar.guiaDoble`). El máximo sigue siendo dos cuentas por hoja; si cambian esos botones, hay que cambiar la guía.
- Verificado en `qa-buscar.html` a 1440 y 375 px (elegir dos cuentas, limpiar, cerrar y reabrir la guía), `npm run test:lookup` y `npm run build`. No se probó con sesión iniciada ni se abrió la impresión.

## Nota para Claude: Buscar clave en un solo viaje (2026-12-22)

- Síntoma: cada búsqueda mostraba ~0.40 s. El servidor contesta en 6–10 ms (registros HTTP de Railway); el resto era red: un `OPTIONS` y un `GET` por búsqueda, ~130 ms cada uno (Honduras ↔ us-west2).
- Causa: el navegador recuerda el permiso (`maxAge` de CORS) por dirección, y `?q=` la cambia en cada búsqueda. Además, con `cache: "no-store"` Chrome ignora el permiso recordado. Quitar solo una de las dos cosas no sirve.
- `modules/lookup/consultaRapida.js` (1 prueba): la dirección es fija (`/claves/consulta`), lo buscado va en el encabezado `X-Consulta: q=…` y se pide con `cache: "default"`; la respuesta sigue siendo `no-store` por el servidor. Al abrir la pantalla y al volver a la ventana manda `X-Consulta: preparar` (204), que deja listos permiso, conexión e índices. Si el servidor no responde 204, pregunta con `?q=`, que sigue funcionando.
- `prepararConsulta()` (`consultaCuentas.js`) también corre al arrancar el servidor, después de bajar el padrón de Alcaldía: la primera búsqueda tras un despliegue tardaba 578 ms.
- El resto de la app sigue pidiendo el permiso en cada consulta, porque `apiFetch` usa `no-store` por defecto: el `maxAge` de 2 horas no surte efecto. No se cambió.
- Verificado: `npm test` del backend (452), `npm run test:lookup` (7), `npm run build` y la app completa con sesión de prueba, base temporal, cuentas ficticias y 120 ms de red simulada: de 0.28 s a 0.13 s por búsqueda y de 6 permisos a 1. No se probó en producción.

## Nota para Claude: Reclamos con fecha, técnico y quién registró (2026-12-22)

- Síntoma: al probar el perfil Reclamos con "Probar como otro rol" salía la pantalla del técnico, sin filtros ni Imprimir o PDF. Ahora la vista previa abre la misma bandeja de la oficina en solo lectura: `veOficina` decide qué se ve y `esOficina` qué se puede escribir (`entregasReclamosService.js`). `/entregas/reclamos/sobrantes` entró a la lista de lectura de `managerAccess.js` (también la usa Gerencia); la ficha impresa la necesita.
- Cada renglón, el expediente, el listado y la ficha en PDF dicen quién registró el reclamo (`created_by_nombre`).
- Filtros nuevos de `GET /entregas/reclamos`, solo para admin y Reclamos: `fecha` (`2026-10-15`, `2026-10` o `2026`; cuenta el día en que entró, de medianoche a medianoche de Honduras, `rangoDeFecha`) y `registro` (nombre exacto). Se combinan con técnico, búsqueda y estado, y el reporte los respeta. El técnico no los usa.
- La respuesta trae `conteos` (cifras de las pestañas, dentro de la fecha elegida), `por_registro` y `primero` (de ahí arranca la lista de meses y años). "Archivo" cuenta ahora todo lo archivado, no solo el ciclo. Pestaña nueva "Todos": abiertos y archivados juntos, por fecha de entrada.
- Pantalla: `FiltroFecha.jsx` (Todas las fechas / Un día / Un mes / Un año, con flechas).
- Banco: `qa-reclamos.html?rol=supervisor` (`&previa=1` solo lectura).
- Verificado: `npm test` del backend (453), integración de entregas contra MySQL local en base temporal, `test:reclamos` (8), `npm run build`, y el banco a 1440, 1180 y 390 px con PDF e impresión simulada. No se probó con sesión iniciada ni con datos reales.

## Nota para Claude: Reclamos de servicio (2026-12-22)

- Pedido del usuario: llevar control de los reclamos de otro departamento (sin agua, alcantarillado, basura, fugas, agua sucia o poca presión, barrido y calles). Van aparte de los de entrega: tabla, pantalla e informe propios, y los técnicos no los ven ni reciben avisos. Los anota el perfil Reclamos; la encargada usa poco la computadora, por eso letra grande y pocos botones.
- `/api/reclamos-servicio` (`serviciosReclamosService.js`; reglas en `serviciosReclamosRules.js`, 4 pruebas). Solo admin y Reclamos; la vista previa no escribe. Tabla `servicio_reclamos` (`schema.sql`, `migrations/20261222_servicio_reclamos.sql` y arranque de `db.js`).
- Un abonado cuenta una vez por problema: si vuelve a llamar con el reclamo abierto, sube `llamadas` (índice único `llave_abierta`, nula al resolver). También se puede anotar solo con el barrio.
- Resolver o atender por barrio manda `hasta_id`: lo que otra persona anotó después de cargar la pantalla no se cierra sin verlo.
- Pantalla `modules/servicios/` (`/reclamos-servicio`, vista `servicios`; en el perfil Reclamos, dentro de `ConsultaCuentas`). `AnotarServicio.jsx` anota, `InformeServicios.jsx` imprime o guarda el PDF (`serviciosPdf.js` es puro). Usa la hoja `reclamos.css` (`.rc`) y `servicios.css` (`.sv`).
- Las acciones `SERVICIO_*` quedan en Auditoría, no en la campana ni en Actividad del equipo (`ACCIONES_EXCLUIDAS`).
- Banco: `frontend/qa-servicios.html` (`?rol=supervisor`, `&previa=1`, `?vacio=1`, `window.__fallar`).
- Verificado: `npm test` del backend (457), integración de entregas contra MySQL local en base temporal, `test:reclamos` (12), `npm run build` y el banco a 1366 y 390 px con el PDF revisado como imagen. No se probó con sesión iniciada, con el padrón real ni con el diálogo de impresión.

## Nota para Claude: Reclamos de servicio guarda, se anota directo y responde al instante (2026-12-22)

- La primera versión publicada (`b0c76ba`) no podía guardar: los POST iban sin `Content-Type: application/json` y `express.json` los dejaba vacíos. `apiFetch` no lo agrega; cada llamada con cuerpo debe ponerlo. El banco no lo notó porque simula el servidor: un formulario nuevo se prueba también contra el backend real.
- Anotar ya no es una ventana: `AnotarServicio.jsx` está siempre arriba de la lista (quién llama → qué problema → guardar). En la prueba de perfil se puede recorrer, con "Guardar" apagado y un aviso que lo explica. Sin ningún reclamo no salen filtros ni ceros.
- Velocidad (`serviciosApi.js`): direcciones fijas con lo pedido en `X-Consulta` (`crearConsulta` en `lookup/consultaRapida.js`, compartido con Buscar clave; `consultaDe` en el backend), memoria de la pestaña por usuario que se muestra mientras se actualiza y se descarta con cada cambio, la otra pestaña y los paneles bajo el cursor se piden antes del clic, y `solo=lista` evita sumar toda la tabla.
- Al guardar, el formulario queda libre y la cifra sube de una vez; "Reclamo anotado" sale solo cuando el servidor confirma. Si falla, sale "No se guardó el reclamo de…" con "Volver a intentarlo" y lo escrito.
- Backend: los nombres del padrón se aplanan una vez por importación (de ~20 a ~2 ms por búsqueda) y los nombres de barrio se guardan 60 s.
- Medido contra el backend real con MySQL local, 25,000 cuentas ficticias y 120 ms de red simulada: buscar 0.26–0.31 s, repetir 2 ms, guardar libera el formulario en 8 ms y confirma en 0.13 s con un solo viaje, cambiar de pestaña menos de 20 ms. Pruebas: backend 458, integración de entregas, `test:reclamos` 16, `test:lookup` 7, `test:role-preview` 27 y `npm run build`. No se probó en producción ni en un teléfono real.

## Nota para Claude: varios problemas por reclamo y calendario (2026-12-22)

- Una llamada de Reclamos de servicio puede traer varios problemas: el POST acepta `tipos` (o `tipo`, como antes) y guarda una fila por problema en una transacción, porque cada uno se resuelve por separado. Responde `reclamos`. Sin cambios en la tabla. Las filas de una llamada sin cuenta comparten barrio, nombre y `created_at`: así cuentan como una persona.
- En la lista, los problemas abiertos de una persona salen juntos bajo su nombre (`juntarPersonas`). En Resueltos no se juntan.
- `FiltroFecha.jsx` (Reclamos de entrega, de servicio e informe) es ahora un botón "Calendario": se toca el día, o Hoy, Ayer, todo el mes o todo el año. El usuario no encontraba el día dentro de la lista "Todas las fechas". Usa `popover="manual"` para quedar encima de diálogos y cajas que recortan.
- En servicio, cada día muestra cuántos reclamos entraron (`por_dia` de `GET /reclamos-servicio`, sigue al estado y la búsqueda, no a la fecha).
- Verificado: `npm test` del backend (460), integración contra MySQL local en base temporal, `test:reclamos` (17), `npm run build` y los bancos `qa-servicios.html` y `qa-reclamos.html` a 1280 y 375 px. No se probó con sesión iniciada ni en un teléfono real.

## Nota para Claude: Reclamos de servicio por páginas y se actualiza sola (2026-12-22)

- 8 barrios por página, 12 reclamos en Resueltos o al buscar y 6 dentro de un barrio (`filas` en `GET /reclamos-servicio`, máximo 30, que sigue siendo el valor del informe). El pie con el índice (`reclamos/IndicePaginas.jsx`, compartido con Reclamos de entrega) queda fijo abajo; por eso `.sv .rc-mesa` usa `overflow: clip`. Reemplaza a "Ver más".
- Cada persona es una ficha pequeña (`Ficha` en `ServiciosWorkspace.jsx`; `juntarPersonas` devuelve un grupo por persona): nombre, N.º, barrio, problema con "Ya se resolvió" y un pie con fechas, llamadas y estado. Un clic o doble clic abre `FichaReclamo.jsx`, una ventana con cuenta, teléfono, recorrido, las demás acciones, Guardar PDF e Imprimir; ignora el segundo toque del doble clic (`event.detail` y la hora del toque, no la de su llegada: con la computadora ocupada llegaba tarde y cerraba la ventana).
- La hoja de la persona es `serviciosFichaPdf.js` (jsPDF puro, carta): recorrido anotado → en atención → resuelto y, si sigue pendiente, dos renglones para escribir qué se hizo. La fecha y quién lo anotó salen del sistema; el usuario no quiso fila de firmas. No pide nada al servidor. Revisada como imagen con 1, 2 y 7 problemas; no se vio el diálogo de impresión real.
- La búsqueda exige todas las palabras en cualquier orden (nombre, abonado, clave, barrio o teléfono).
- Actualización sin F5: `GET /reclamos-servicio/version` una vez por minuto, solo con la pestaña a la vista, y al volver a ella (nunca antes de 15 s). Responde de memoria, sin MySQL; la lista se pide otra vez solo si la versión cambió. El usuario pidió cuidar esto: no acortar el intervalo. Cada escritura nueva en `serviciosReclamosService.js` debe sumar `cambios`. Vale para un solo proceso del servidor; con varios habría que guardar la versión en la base.
- Verificado: un minuto sin cambios, 1 petición de 24 bytes; pestaña oculta, 0; con un cambio, la lista entra sin cerrar el barrio abierto ni borrar lo que se escribe. Pasar de página, ~20 ms y sin esperar al servidor. Con 5,000 reclamos ficticios en MySQL local: pantalla 14 ms, página de personas 1 ms, búsqueda 10 ms. No se probó en producción ni en un teléfono real.

## Nota para Claude: alerta de reclamos de servicio atrasados (2026-12-22)

- Atrasado = más de 7 días de calendario de Honduras sin resolver (`DIAS_LARGO`, en `serviciosReclamosRules.js` y en `serviciosDatos.js`: si cambia uno, cambia el otro). La ficha sale en rojo suave, hay una pestaña "Atrasados" y una franja roja "N reclamos llevan más de 7 días" en Sin resolver. `GET /reclamos-servicio` manda `atrasados` y acepta `estado=ATRASADOS`.
- Alerta diaria (`serviciosAlertaService.js`): de lunes a sábado, la primera revisión desde las 8:00 a. m. (hasta las 5:00 p. m. si el servidor estaba apagado), a administración y al perfil Reclamos, por la campana y como notificación. Una por persona y día (tabla `servicio_alertas`, índice único); la anterior sin leer queda leída. Si no hay atrasados no sale nada. Con la del día enviada no vuelve a consultar MySQL.
- Marcar para imprimir: cada ficha tiene su casilla y hay "Marcar las N de esta página"; lo elegido se conserva entre pestañas y páginas (`elegidas`, un Map por persona) y sale de la lista al resolverlo. Con una persona se imprime su hoja completa; con varias, `serviciosListaPdf.js`: lo básico, el servicio y "Resuelto" o "No resuelto", con el logo de fondo de Cobranza (`marcaDeAgua` en `fichaCobranzaPdf.js`). No pide nada al servidor.
- La alerta abre `#atrasados`, que la pantalla lee y borra de la dirección.
- Verificado: `npm test` del backend, integración contra MySQL local en base temporal (cuántas salen, no se repite, la de ayer queda leída), `npm run build` y el banco `qa-servicios.html` (`?rol=supervisor` trae la alerta en la campana). No se probó la notificación en un teléfono ni en producción.

## Nota para Claude: "Finalizar inspección" fuera de la vista y detalle rediseñado (2026-12-22)

- Síntoma: los técnicos no podían finalizar; la inspección quedaba "En proceso". En producción no había ninguna petición rechazada: `/finalizar` nunca salía del teléfono.
- Causa: `fichaMovil.css` (20 dic, ficha de Clandestinos) tenía reglas para todo `.cl-drawer`. Una hoja de estilos queda cargada al cambiar de pantalla, así que, si antes se abría Clandestinos en el teléfono, el cajón de Inspecciones no se desplazaba y el botón quedaba unos 1,600 px más abajo. Ahora esas reglas valen solo para `.cl-ficha`. Un estilo de un módulo nunca debe apuntar a `body .cl-…` sin una clase propia.
- El detalle ya no usa `.cl-drawer`: tiene su hoja `styles/inspeccionDetalle.css` (`.insd`), con encabezado y pie fijos. Diseño en DESIGN.md.
- Al cerrar con hallazgos escritos y sin finalizar, el técnico ve "¿Ya terminaste la visita?" (Todavía no / Sí, finalizar).
- El guardado automático mandaba una petición por letra mientras la anterior viajaba, y cada una recargaba la lista de atrás (tres consultas). Ahora `autosave.guardar()` manda una por pausa, `flush()` (cerrar o finalizar) guarda todo, y la lista se recarga una vez al cerrar.
- Banco: `qa-cajon-preview.html?rol=tecnico` carga también `fichaMovil.css`, para repetir el caso real. Verificado a 390 × 560, 390 × 740 y 1280 px. No se probó en un iPhone real ni con sesión iniciada.

## Nota para Claude: Constancias de Comercialización (2026-12-22)

- Pedido del usuario: la encargada hacía en Word la constancia de "no tiene saldo pendiente ya que no cuenta con los servicios"; solo cambian nombre, clave, barrio, para qué es y fecha.
- Pantalla `modules/constancias/` (menú "Constancias" del perfil Comercialización y botón en Buscar clave si la clave no tiene servicios ni saldo). Al escribir la clave se llenan nombre y barrio y se ve la hoja tal como sale.
- El texto, el membrete y la firma están en `constanciaTexto.js`; `constanciaPdf.js` es jsPDF puro. El usuario dio el texto de Permiso de construcción y aprobó los redactados para Dominio pleno y No posee agua. Reimprimir usa el texto vigente, no el del día en que se extendió.
- `/api/constancias` (`constanciasService.js`, reglas en `constanciasRules.js`): solo admin y Comercialización; la vista previa no guarda. Si la clave o una unidad del lote tiene servicios o saldo, o el padrón no está disponible, responde 409 hasta confirmar (`confirmada`), y queda en `con_cuenta`. Guardar lo mismo dos veces devuelve la misma. Tabla `constancias` (`schema.sql`, `migrations/20261222_constancias.sql` y arranque de `db.js`).
- El barrio sale de la última constancia de ese código de barrio, luego del catálogo y luego del padrón: corregirlo una vez basta.
- jsPDF mide las palabras con ajuste entre pares de letras pero las dibuja sin él: para justificar se mide letra por letra.
- Banco: `qa-buscar.html` (99-07-01, 99-01-01, 99-90-01; `?previa=1`; `window.__fallar`). Verificado: `npm test` del backend (467), `test:role-preview` del backend contra MySQL local en base temporal, `test:lookup` (11), `npm run build`, 1440 y 375 px. No se probó con el padrón real, con sesión iniciada ni con el diálogo de impresión.

## Nota para Claude: Constancias enlaza clave y nombre (2026-12-22)

- Síntoma: la primera clave real salió sin nombre ni barrio, porque no estaba tal cual en ningún padrón.
- `GET /api/constancias/revisar` manda `nombres` (hasta 4, con su origen: última constancia, Alcaldía, Aguas o lote; `nombresDeClave` en `constanciasRules.js`). Se llena el primero y los demás se ofrecen como botones. Lo que la encargada escribe a mano queda ligado a esa clave en su siguiente constancia, y lo escrito antes de la clave no se pisa.
- Una unidad que no está en los padrones ("113-101-19-01") toma los datos de su lote (`lote`), y también se revisa si el lote tiene cuenta en Aguas.
- El barrio cae al final en el caserío de la Alcaldía: 14,901 de 47,533 predios no tenían barrio.
- Claves de aldea ("ID-14-26", "JC-41-01-0Z", 1,459): `claveRural` en `utils/claveCanonica.js`. Buscar clave las tomaba por nombre y no las encontraba; ahora sí.
- Sin clave escrita, el campo Nombre busca en la Alcaldía (`/claves/consulta`) y al elegir el predio se llena la clave.
- Verificado con copias locales de los padrones reales (muestra de 2,067 claves: 1 sin leer, 0 sin nombre, 0 sin barrio), backend 469 pruebas, `test:role-preview` contra MySQL local en base temporal, `test:lookup` (11), `npm run build` y el banco a 1366 y 375 px. No se probó con sesión iniciada.

## Nota para Claude: hojas impresas por departamento y Estilos de impresión (2026-12-24)

- Pedido del usuario: normalizar las ~70 hojas, que cada departamento tenga su estilo, firmas solo en la ficha y el aviso de Clandestinos (y en las constancias), papel ajustable, y no poblar `App.jsx`.
- Todo sale de `modules/impresion/`. Una pantalla solo describe su hoja (formato en `documento.js`) y llama a `salida(doc, "imprimir" | "pdf")` o a `useSalida`. No escribir HTML ni jsPDF para una hoja nueva.
  - `hojaPdf.js` + `lienzo.js`: motor del PDF. Si sobran unas líneas, reduce hasta 80 % para ahorrar la hoja.
  - `abrirVistaPrevia.jsx`: vista previa única con papel (Carta, Oficio, Legal, A4), posición y "Ajustar". Devuelve `{ printed }`.
  - `hojaHtml.js`: solo la copia de Auditoría y `HojaEnPantalla.jsx`.
  - `adelantar.js`: baja las piezas al acercarse a un botón de imprimir.
  - Lo que se dibuja a mano (constancia, mapas de planos, láminas de campo) entra por `entregarPdf`.
- `areas.js`: Administración, Comercialización, Reclamos, Gerencia y Trabajo de campo. Cada rol imprime con el suyo; Administración, con el del departamento al que pertenece la hoja (`POR_HOJA`, según `reportType`). Aviso y constancia son siempre de Comercialización.
- El sello "Confidencial" nunca va en hojas de Comercialización: se entregan al abonado.
- Clandestinos: `printing/fichaHojas.js` describe ficha, aviso, orden, evidencias y listado. Un lote mezcla departamentos: cada documento lleva su `reportType`. En Auditoría queda la lista del lote, no sus hojas. La ficha pasó de horizontal a vertical.
- Sin la clave en Alcaldía, la ficha solo toma un predio con el mismo nombre o identidad. Antes tomaba el primero que coincidiera por barrio.
- Sistema › Estilos de impresión (solo admin): logo, fondo, letra, color y dibujo por departamento, papel y sello. `GET/PUT /api/impresion/ajustes`, tabla `impresion_ajustes` (`schema.sql`, `migrations/20261224_impresion_ajustes.sql` y arranque de `db.js`).
- `App.jsx` usa `app/useImpresionApp.js` y `app/DialogosImpresion.jsx`. `utils/printDocument.js` queda para reabrir copias viejas de Auditoría.
- Verificado: backend 472, frontend 447, eslint, `npm run build`; hojas vistas como imagen con datos ficticios; las 18 más delicadas en A4 y Legal; Clandestinos, informes de campo y Tablero abiertos en la app compilada con backend y MySQL local temporales. No se probó el diálogo de impresión real, un teléfono ni producción.

## Nota para Claude: Constancias acepta el abonado y ordena su lista (2026-12-25)

- El campo de la clave acepta también el número de abonado (`esAbonado`: hasta 5 cifras; 6 u 8 seguidas son clave). No llena nada solo, porque "113" es el inicio de una clave: sale la ficha del abonado y se toca, o Enter, para pasar a su clave. Usa `/claves/consulta`, como la búsqueda por nombre (`useHallados`). En el padrón, 838 de 25,158 cuentas no traen clave completa: ahí se pide escribirla.
- `GET /constancias/revisar` manda `abonados`: todas las cuentas de la clave, con `impide` si tienen servicios o saldo. `cuentas` sigue siendo solo las que impiden. La pantalla pone la conclusión arriba y un renglón por abonado (`DatosAbonado`): el buscado primero y luego el que más debe, tres a la vista y "Ver los N" (un lote real tiene 29).
- "Usar nombre" en cada renglón; bajo el campo Nombre ya no se repiten los de Aguas.
- El usuario pidió que Comercialización se parezca a la app pero siga como módulo aparte, con la guía de layout de Apple como referencia. Imprimir, Guardar PDF y Nueva pasaron junto a la hoja (`.cst-salida`): antes quedaban a 1,300 px del inicio en una laptop. El error al revisar la clave sale bajo la clave.
- Espacio, medido en MySQL local con 10,000 y 50,000 filas ficticias: unos 0.5 KB por constancia contando su fila de auditoría (1,000 son 0.5 MB). El PDF (unos 105 KB) no se guarda en el servidor: se arma otra vez al reimprimir.
- Verificado: backend 472, `test:role-preview` contra MySQL local en base temporal, `test:lookup` (13), `npm run build`, el banco `qa-buscar.html` (99-09-01, 5002, 999) a 1366 y 375 px y 5,032 abonados del padrón real en solo lectura. No se probó con sesión iniciada.

## Nota para Claude: última constancia a la vista, ventana de búsqueda y eliminar (2026-12-25)

- El usuario quiere las pantallas de Comercialización limpias, con buena tipografía y respuesta inmediata. La lista bajo el formulario se quitó: arriba queda solo la última constancia extendida (`Ultima`) y "Buscar" abre una ventana con todas (`BuscarConstancias.jsx`, se baja aparte). `FilaConstancia.jsx` es el renglón en los dos sitios.
- La búsqueda entiende clave, abonado (por sus claves del padrón), nombre, barrio y fecha escrita "25/12/2026", "25-12-2026" o "12/2026"; "25-12-26" es una clave (`leerBusqueda` y `filtroConstancias` en `constanciasRules.js`). Además, el calendario de Reclamos (`FiltroFecha`) y orden por fecha en los dos sentidos.
- `GET /api/constancias` ordena por la fecha de la constancia y manda `ultima` (la extendida al final, aunque lleve otra fecha) y `primero`. Lo pedido va en `X-Consulta`.
- `DELETE /api/constancias/:id` (admin y Comercialización; nunca en vista previa) borra la fila en una transacción con `constancia.eliminada`, que guarda en Auditoría lo que decía. No hay botón para recuperarla.
- `constanciasApi.js`: memoria de la pestaña por usuario; se descarta al extender o eliminar. La página siguiente se pide antes del clic.
- Verificado: `test:role-preview` contra MySQL local en base temporal, backend, `test:lookup`, `npm run build`, el banco `qa-buscar.html` (`?constancias=0`) a 1366 y 375 px. Con 10,000 filas ficticias en MySQL, cada consulta tarda de 1 a 7 ms. No se probó con sesión iniciada.
- Letra: al usuario no le gustó Geist en estas pantallas. Comercialización usa Figtree (`@fontsource-variable/figtree`, 20 KB, dentro de la app), elegida entre Inter, Plus Jakarta Sans e IBM Plex Sans sobre la pantalla real. El perfil Reclamos, que comparte el marco `ConsultaCuentas`, sigue con Geist, y la hoja impresa con Times.
- Buscar clave: el tramo naranja del sello estaba siempre a la vista y el usuario no lo entendía. Ahora solo aparece al buscar: da una vuelta y se va, o sigue girando mientras se espera (`busquedas` y `esperando` en `SelloLineal.jsx`). Con movimiento reducido no sale.
- Quién firma las constancias (nombre y cargo) se cambia en Sistema › Estilos de impresión (`firma` en `impresion_ajustes`, solo admin); `FIRMA` en `constanciaTexto.js` es el valor de fábrica. No se guarda con cada constancia: al reimprimir una vieja sale quien firma hoy, porque es quien la firma a mano. "Volver al diseño original" no toca la firma, y un guardado sin el campo `firma` la conserva. Constancias la lee con `ajustesAlDia()` (copia de hasta 5 minutos). Banco: `qa-buscar.html?firma=1` y `qa-shell-preview.html`, Estilos de impresión.

## Nota para Claude: pantalla Impresión ordenada y sin Uso en Railway (2026-12-25)

- "Estilos de impresión" se llama ahora "Impresión" (Sistema; ruta `/impresion`, la vieja `/estilos-impresion` sigue abriendo). Las notas anteriores que digan "Estilos de impresión" hablan de esta pantalla; los archivos y la clave `estilosImpresion` no cambiaron de nombre.
- Tres columnas en una sola superficie: qué se cambia (Todas las hojas, cada departamento, Quién firma), sus opciones y cómo queda. Una opción nueva va con `Opcion` (rótulo arriba, control a todo el ancho, ayuda debajo). "Volver al diseño original" solo toca la parte abierta. Quién firma muestra la constancia completa (`constancias/HojaConstancia.jsx`, la misma de Constancias).
- Se eliminó "Uso en Railway": menú, pantalla, banco, pruebas y `GET /api/admin/railway/usage`. Queda `GET /api/railway/summary`, solo para el costo mensual del tablero de Gerencia.
- Verificado en `qa-shell-preview.html?vista=/impresion` a 1600, 1366 y 375 px, pruebas de backend y frontend y `npm run build`. No se probó con sesión iniciada.

## Nota para Claude: Actividad del equipo más visual y consumo de la aplicación (2026-12-25)

- Pedido del usuario: conservar lo que hacía la pantalla, hacerla más visual y ver qué persona o departamento usa más recursos. Su prioridad es que no suba la factura de Railway. Detalle visual en DESIGN.md.
- `TeamActivityWorkspace.jsx` es el marco (vista, periodo, Actualizar). `RegistroActividad.jsx` es lo de siempre y `ConsumoApp.jsx` lo nuevo (solo admin, nunca en vista previa). Comparten `TableroPersonas.jsx`; reglas puras en `jornadas.js` y `consumoDatos.js` (`npm run test:actividad`).
- `GET /admin/team-activity` manda además `tablero` (persona × día u hora, por área) y el `rol` de cada persona.
- Medición: `middleware/consumoCapture.js` suma en memoria cada respuesta de `/api`, `/uploads` y `/planos-pdf` (persona, perfil, pantalla, tiempo y bytes ya comprimidos). `consumoService.js` guarda los totales cada 10 minutos y al apagarse el servidor, y borra lo que pase de 90 días. Nunca guarda lo que alguien buscó: de la consulta queda el patrón de la ruta ("/entregas/lotes/:id").
- La pantalla de origen llega en el encabezado `X-Vista` (`utils/vistaActual.js`; lo pone `apiFetch`). El servidor solo acepta nombres de su lista (`pantallaDe` en `consumoRules.js`): una pantalla nueva se agrega ahí y en `PANTALLAS` de `consumoDatos.js`, o sale como "Otras".
- `GET /admin/team-activity/consumo` se pide solo al abrir la vista o al cambiar el periodo; no se refresca sola. No agregarle un sondeo.
- No cuenta el JS y CSS que se baja al abrir la app, ni la memoria: esas dos cosas no son de una persona. "Sin persona" son los cuadros del mapa y el ingreso.
- Tablas `consumo_uso` y `consumo_consultas` (`schema.sql`, `migrations/20261225_consumo_app.sql` y arranque de `db.js`). Costo medido: 2 microsegundos por petición, 1.3 ms cada guardado y 14 MB como máximo con 12 personas trabajando 10 horas todos los días.
- Factura de Railway el 25 de diciembre (solo lectura): cerca del 98 % es memoria encendida las 24 horas (MySQL ~1 GB, backend 0.6–3 GB). CPU y datos enviados juntos cuestan unos 33 centavos de dólar al mes. Para bajarla hay que tocar la memoria, no el uso de las personas.
- Bancos: `tests/actividad-equipo.html` (`?pocos`, `?empty`, `?nuevo`, `?falla`, `?rol=gerente`, `?vivo` con `window.__vivo()`).
- Verificado: backend 482 pruebas e integración contra MySQL local en base temporal; pruebas del frontend, eslint y `npm run build`; la app completa con servidor real, base temporal y cuatro perfiles de prueba a 1366, 1100, 375 y 360 px; Buscar clave sigue pidiendo un solo permiso con el encabezado nuevo. No se probó en producción ni en un teléfono real.

## Nota para Claude: Tablero sin congelarse y consultas en un solo viaje (2026-12-25)

- El informe "Memoria en PDF" (Mapa de operaciones) se calculaba en cada carga de cualquier pantalla: días × fichas, con un `Intl.DateTimeFormat` nuevo por fecha. Medido en producción al entrar al Tablero: unos 16,000 formateadores y 680 ms congelado. Ahora `armarInformeOperaciones` (`modules/reports/informeOperaciones.js`, antes `useExecutiveReportData`) corre solo al descargarlo.
- `utils/datesAndBusiness.js` crea cada formateador una vez (`formateador`). No crear un `Intl.DateTimeFormat` dentro de una función que se llama por fila.
- `apiFetch` y `/auth/me` ya no piden con `cache: "no-store"`: con eso Chrome ignora el permiso (OPTIONS) recordado y cada consulta hacía dos viajes. Que nada quede guardado lo dice el servidor: `middleware/respuestasApi.js` pone `private, no-store` a toda `/api`; una ruta que sí se puede guardar lo cambia después (cuadros del mapa, `/entregas/reparto/mapa`, un día).
- `revalidate: true` manda el sello en `X-Sello`, no en `If-None-Match` (ese encabezado también obliga a repetir el permiso). El servidor lo traduce. Antes, fichas, puntos, usuarios y auditoría nunca recibían el 304, porque `no-store` manda `no-cache` y Express lo respeta.
- El permiso se recuerda por dirección: una consulta con `?q=` distinto lo vuelve a pedir la primera vez (ver `crearConsulta`).
- Medido con las dos versiones compiladas, base temporal, 270 fichas y 60 jornadas ficticias y 130 ms de red simulada: al volver a cargar el Tablero, permisos de 22 a 0, último dato de 1.07 a 0.78 s y congelamiento de 94 a 0 ms. El PDF sale con el mismo texto. No se probó en producción ni en un teléfono.

## Nota para Claude: el Tablero es la ciudad (2026-12-25)

- El usuario descartó el Tablero de depósitos y tres maquetas más ("nada de novedoso") y aprobó un prototipo de Choluteca en 3D. Es solo del administrador; Gerencia sigue con `DashboardWorkspace.jsx`. Diseño en DESIGN.md. Se borraron `Depositos`, `PendientesTablero` y `AccionesTablero`.
- `modules/dashboard/ciudad/`: `TableroCiudad.jsx` (pantalla), `lienzoCiudad.js` (canvas 2D; solo recibe altura y color por barrio), `ciudadDatos.js` (reglas puras, con pruebas en `npm run test:dashboard`) y `DetalleCartera.jsx` (la cartera por cortes, se baja al abrirla).
- El plano es `backend/data/ciudad-tablero.json`: manzanas con su código de barrio y el río. `GET /api/claves/padron/lotes/tablero/ciudad`, solo admin, guardado un día en el navegador. **El repositorio de GitHub es público: la red de tuberías no va en ese archivo.**
- Todo se une por código de barrio (primer tramo de la clave): `resumirCorte` manda `codigo` en cada barrio y las fichas resumidas, `codigo_barrio`. Con el padrón FoxPro del 10 de diciembre, los barrios dibujados tienen el 87.6 % de la mora; el mayor sin dibujar es Montelimar (113, sin plano).
- El canvas usa `willReadFrequently` a propósito: en la gráfica integrada de una laptop, pintar 1,721 manzanas con la GPU daba 28 cuadros por segundo y pausas de medio segundo; con el procesador, 77. Mientras se mueve no dibuja los bordes, y tras tres cuadros lentos (`LENTO_MS`) deja de animar.
- Ya no están en el Tablero: los accesos a otros menús y los botones rápidos (están en el menú lateral), "Últimos movimientos" (está en Actividad) y "Marcar visto".
- `test:entregas` y `test:role-preview` del backend no pueden correr a la vez: la segunda cambia la zona horaria global de MySQL y altera las fechas de la primera.
- Banco: `qa-tablero-preview.html?marco` (`&vista=movimiento|deuda|entregas|pendientes`, `&calma`, `&falla`, `&sinplano`, `&lotes=no`; `window.__abierto` dice qué abrió cada botón). El panel del navegador dibuja a 2 cuadros por segundo: la fluidez se mide con Chrome aparte.

## Nota para Claude: limpieza de Padrón, Códigos de barrios y Transporte (2026-12-27)

- El usuario pasó la guía externa unslop-ui. Se adoptó solo lo que faltaba, en DESIGN.md ("Textos y datos en pantalla"), con sus excepciones. No se instaló el plugin.
- Padrón: el medidor marcaba 100 % y el estado decía "Sincronizado" sin que hubiera verificación. Ahora salen la fuente, las claves activas, la fecha y los cambios reales. Los botones repetidos quedaron una vez, cada uno junto a lo que cambia, y la franja de la app ya no sale en esa vista. "Usar este Excel" (antes "Usar Excel alternativo") es secundario; el principal es "Activar lote". La lista de candidatas avisa cuando muestra 20 de N.
- `BatchPicker`: las tarjetas de lote se encogían y su pie quedaba tapado (`grid-auto-rows: max-content`). Vale también para Importación.
- Códigos de barrios: "Quitar" reemplaza a "Desactivar"/"Eliminar". El servidor deja inactivo un código del catálogo original y borra uno agregado después; la pregunta y el aviso lo dicen.
- Transporte: el nombre de la ruta se veía blanco sobre blanco en la lista. "El vehículo sigue dentro de la ruta" sale solo si hay un reporte. Las simulaciones están en "Pruebas desde la oficina". La vista de administración no tiene entrada en el menú ni ruta: hoy solo la abre el perfil Transporte.
- Banco: `qa-shell-preview.html?oficina=1&vista=/padron` (o `/barrios`; `&vacio=1`) y `?oficina=1&rol=transport&previa=1`, con datos ficticios de `src/qa/oficinaQa.js`.

## Nota para Claude: sello de tercera edad en Buscar clave (2026-12-28)

- Comercialización ve el sello "Tercera edad" en el saldo y en la lista de coincidencias. El perfil Reclamos usa la misma pantalla, pero el servidor no le manda el dato (`consultaCuentas.js`). No sale en la hoja impresa ni en el PDF.
- La lista se carga en Padrón (`ListaTerceraEdad.jsx`, solo administración): al elegir el Excel se ve cuántos entran y salen, y nada se guarda hasta "Reemplazar lista". Cada carga reemplaza la anterior. `GET/POST /api/claves/tercera-edad` (`aplicar=1` guarda), `terceraEdadService.js` y reglas en `terceraEdadRules.js`.
- Solo se guardan el número de abonado y la fecha de la lista. **El Excel trae identidades y teléfonos: no va al repositorio, que es público.**
- El Excel del SIACH termina con una fila "Total…" que trae el conteo en la columna Abonado: se salta. Se rechaza un Excel que no diga "tercera edad", porque el padrón completo también tiene esa columna y marcaría a todos.
- Tablas `tercera_edad_abonados` y `tercera_edad_lista` (`schema.sql`, `migrations/20261228_tercera_edad.sql` y arranque de `db.js`). La lista queda en memoria del servidor; vale para un solo proceso.
- La marca es la del SIACH, no una edad comprobada: en la lista del 4 de diciembre (2,760), 689 de 1,738 identidades legibles tienen año 1967 o posterior.
- Pendiente posible: que el lector de FoxPro traiga la marca con cada padrón; falta saber el nombre de la columna en `maestro.dbf`.
- Bancos: `qa-buscar.html` (abonados 4096, 2945, 771, 1200 y 5003) y `qa-shell-preview.html?oficina=1&vista=/padron`.
- Verificado: backend 491 pruebas, `test:role-preview` contra MySQL local en base temporal, `test:lookup`, `npm run build`, el Excel real leído completo y los bancos a 1366, 390 y 320 px. No se probó con sesión iniciada ni en producción. Al desplegar hay que subir el Excel una vez.

## Nota para Claude: Reclamos de entrega y de servicio rediseñados (2026-12-28)

- El usuario trajo un diseño para las dos pantallas y pidió mejorarlo. Reemplaza lo que digan las notas del 21 y 22 de diciembre sobre la pantalla de la oficina, "Días de espera" (la quitó él: no volver a ponerla), las fichas con firmas o mapa y "Anotar" siempre abierto. Diseño en DESIGN.md.
- Menú: el usuario aprobó agrupar Entrega y Servicio bajo "Reclamos" con la cantidad sin cerrar (`SUBGRUPOS` en `sidebarConfig.js`; `ConsultaCuentas.jsx` para el perfil Reclamos). El color no cambió. Las cifras salen de `utils/conteoReclamos.js`: las pantallas de reclamos publican la suya y, fuera de ellas, `GET /entregas/reclamos/conteo` se pide al entrar y cada 5 minutos con la pestaña a la vista. No acortar ese intervalo.
- **Sin cambios en la base**, por condición del usuario. Entrega: solución, nota, "ya se le avisó" y devolución se guardan en `audit_logs.details_json` (acciones de reclamo) y se leen de ahí; no borrar esas filas de auditoría. Servicio: la solución se escribe al inicio de `nota` ("Se reparó. Cambiaron la válvula", `notaConSolucion`). Por eso no hay teléfono en los reclamos de entrega: haría falta una columna.
- Entrega (`ReclamosOficina.jsx`, `TableroReclamos`, `ReclamoPasos`, `RegistrarReclamo`, `InformeReclamos`): "atrasado" es solo sin respuesta y con más de 3 días (`DIAS_ATRASO`). La vista del técnico conserva su pantalla.
- Servicio: `POST /reclamos-servicio/estado` acepta `id`, `ids` o `grupo` (con `hasta_id`), `solucion` y `deshacer`; responde `ids`, que es lo que usa "Deshacer". Deshacer devuelve "en atención" si lo estaba, y da 409 si ya hay otro abierto del mismo problema. `reclamoEntero` junta lo abierto y lo resuelto de la misma llamada.
- `servicios` importa también `reclamosOficina.css`: un cambio en `rcm-*` afecta a las dos pantallas.
- Bancos: `qa-reclamos.html` y `qa-servicios.html` (`?rol=supervisor`, `&previa=1`, `?vacio=1`, `window.__fallar`; `?rol=tecnico` y `?barrios=N`).
- Verificado: backend 496, integraciones de entregas y de perfiles contra MySQL local en base temporal, pruebas del frontend, eslint, `npm run build` y los bancos a 1440, 1280 y 390 px con la vista previa de impresión. No se probó con sesión iniciada, con datos reales, en un teléfono ni con el diálogo de impresión.

## Nota para Claude: contraseña temporal con "mostrar" y pantalla propia (2026-12-29)

- Con una contraseña temporal ya no sale una ventana sobre la app: `app/ClaveTemporalScreen.jsx` ocupa toda la pantalla con la escena del ingreso (`ingreso/EscenaIngreso.jsx`, compartida con `LoginScreen.jsx`). `PasswordChangeModal.jsx` queda solo para "Cambiar contraseña" del menú.
- Los campos con el ojo y las reglas están en `ingreso/CampoClave.jsx`; lo que se exige, en `ingreso/nuevaClave.js` (3 pruebas en `npm run test:role-preview`), igual que en `changeOwnPassword`: si cambia uno, cambia el otro.
- La temporal se pide otra vez solo al recargar la página o si el servidor no la acepta.
- Equivocarse en la contraseña actual respondía 401, y la app toma cualquier 401 por sesión vencida: sacaba a la persona. Ahora es 400. `assertUserPassword` (confirmar en Importación) sigue en 401 y tiene el mismo problema.
- La contraseña propia ya no queda puesta en "Cambiar contraseña" después de ingresar: con el ojo cualquiera la habría visto.
- Banco: `qa-shell-preview.html?temporal=1` (con `&ingreso=1` empieza en el ingreso; la temporal "mala" se rechaza).
- Verificado: backend 497, integración de perfiles contra MySQL local en base temporal, `npm run build` y el banco a 1366, 390 y 375 px. No se probó en un teléfono real ni en producción.

## Nota para Claude: Reclamos en Comercialización (2026-12-29)

- Pedido del usuario: que la persona de Comercialización vea y registre reclamos sin ir a su oficina, con la velocidad y el rayito de Buscar clave. Responder, archivar y resolver siguen siendo de la oficina de Reclamos.
- Pantalla `modules/reclamosComercial/` (menú "Reclamos" de su marco y botón "Reclamo" en Buscar clave, que llega con el abonado puesto). Junta los de factura (`entrega_reclamos`) y los de servicio (`servicio_reclamos`). Sin tablas nuevas.
- `/api/reclamos-comercial` (`reclamosComercialService.js`, admin y Comercialización): `GET /` por estado y página, `GET /buscar` (cuenta, quién la entrega, si quedó sin entregar y sus últimos 5 reclamos) y `POST /`, que guarda con `crearReclamo` y `crearServicio`, así que avisa al técnico y a los supervisores como siempre. El barrio y el técnico los decide el sistema. La vista previa no guarda.
- Velocidad (`reclamosComercialApi.js`): direcciones fijas con `X-Consulta`; la lista también lleva `Content-Type` para que el permiso recordado sirva al guardar. El formulario queda libre al tocar Guardar y "guardado" sale solo cuando el servidor confirma. Si falla, "Revisar y volver a guardar" devuelve lo escrito y vuelve a consultar la cuenta, porque pudo haberse guardado.
- `MOTIVOS` y `PROBLEMAS` (`reclamoTextos.js`) repiten las listas del servidor; una prueba comprueba que sean iguales.
- Su campana y las notificaciones abren el reclamo (`/reclamos?reclamo=ID`): quien lo registró recibe la respuesta del técnico.
- `crearReclamo`: si dos abonados comparten la clave, manda el número elegido. Antes quedaba a nombre del primero. Vale también para la oficina.
- Banco: `qa-buscar.html`, menú Reclamos (`?reclamos=0`, `?previa=1`, `window.__fallar`). Verificado: backend 497 e integraciones de entregas y perfiles contra MySQL local en base temporal, pruebas del frontend, `npm run build`, 1366 y 375 px, y la app con servidor real, 25,000 cuentas ficticias y 120 ms de red simulada: buscar 0.17 s y guardar 0.16–0.19 s, un solo viaje cada uno. No se probó en producción, en un teléfono real ni la notificación con la app cerrada.

## Nota para Claude: PDF e Imprimir decían "Sin conexión" tras una actualización (2026-12-29)

- Síntoma (perfil Reclamos): al guardar o imprimir salía "Sin conexión: la hoja necesita señal". En los registros de Railway, `jspdf.es.min-<hash>.js` respondía 404: cada publicación cambia el nombre de esa pieza (importa de `index-<hash>.js`) y `sw.js` no la guarda de antemano, así que una app abierta desde antes ya no la encuentra.
- El aviso de versión nueva (`UpdateNotice`) no se dibujaba en el marco de consulta (Reclamos y Comercialización). Ahora sí. Además escucha `vite:preloadError` y revisa la versión en ese momento, aunque se haya tocado "Más tarde".
- `useImpresionApp` baja las piezas de impresión 5 s después de entrar, solo en computadora: ya en memoria, una publicación nueva no las pierde. En el teléfono sigue esperando al botón.
- `textoError` culpaba a la señal por cualquier `TypeError`. Ahora distingue falta de señal, pieza que no se pudo bajar (`esPiezaPerdida`, `PIEZA_PERDIDA` en `utils/appVersion.js`, también en la vista previa y `useSalida`) y error de programación.
- Verificado con la app compilada, servidor real y base temporal, perfil Reclamos: sin la pieza en el servidor sale el aviso con "Actualizar"; con la app abierta desde antes, PDF e Imprimir de entrega y de servicio siguen funcionando. No se probó en un teléfono ni el diálogo de impresión real.

## Nota para Claude: notificaciones cortas en el teléfono (2026-12-29)

- La notificación del teléfono ya no repite el párrafo de la campana: un título que dice qué pasó y una línea con dónde o quién ("Lote atrasado sin cerrar" / "Col. … · lunes 28 de diciembre"). La campana conserva el mensaje completo.
- Los textos están en `backend/src/services/pushTextos.js`, una función por aviso. Quien llama a `emitProfileMessage` los pasa en `push: { title, body, tag }`; sin `push` sale el nombre de quien escribe y su mensaje. Un aviso nuevo del sistema debe llevar el suyo.
- Los textos que arma el sistema no llevan nombre ni clave del abonado, porque se leen con la pantalla bloqueada. Lo que escribe una persona (respuesta, nota, comentario) sale tal cual.
- `tag` por lote, reclamo, documento o inspección: lo nuevo reemplaza a lo anterior y vuelve a sonar (`renotify`), en vez de apilarse.
- `sw.js` manda `badge` (`/icons/badge-96.png`, silueta blanca) para la barra de estado de Android.
- Verificado: backend 500 pruebas, integración de entregas contra MySQL local en base temporal y `sw.js` en un simulacro. No se probó en un teléfono real.

## Nota para Claude: notificaciones cortas en el teléfono (2026-12-29)

- La notificación del teléfono ya no repite el párrafo de la campana: un título que dice qué pasó y una línea con dónde o quién ("Lote atrasado sin cerrar" / "Col. … · lunes 28 de diciembre"). La campana conserva el mensaje completo.
- Los textos están en `backend/src/services/pushTextos.js`, una función por aviso. Quien llama a `emitProfileMessage` los pasa en `push: { title, body, tag }`; sin `push` sale el nombre de quien escribe y su mensaje. Un aviso nuevo del sistema debe llevar el suyo.
- Los textos que arma el sistema no llevan nombre ni clave del abonado, porque se leen con la pantalla bloqueada. Lo que escribe una persona (respuesta, nota, comentario) sale tal cual.
- `tag` por lote, reclamo, documento o inspección: lo nuevo reemplaza a lo anterior y vuelve a sonar (`renotify`), en vez de apilarse.
- `sw.js` manda `badge` (`/icons/badge-96.png`, silueta blanca) para la barra de estado de Android.
- Verificado: backend 500 pruebas, integración de entregas contra MySQL local en base temporal y `sw.js` en un simulacro. No se probó en un teléfono real.

## Nota para Claude: Buscar clave de administración, la clave mueve la ciudad (2026-12-29)

- Pedido del usuario: rápida como la de Comercialización, imprimir más de dos consultas por hoja, todo lo de la Alcaldía, copiar clave y abonado, y un diseño que sorprenda (aprobó el mockup). La búsqueda clásica se eliminó por completo. La usan administración, operador, validación de campo y Gerencia; Comercialización y Reclamos siguen con `BuscarCuenta.jsx`.
- `modules/lookup/LookupWorkspace.jsx` + `buscador/`: `buscadorDatos.js` (reglas puras), `buscadorApi.js` (memoria de 60 s por pestaña y usuario), `ciudadClaves.js` (dibujo en canvas), `CuentaBuscador.jsx`, `ListasBuscador.jsx`, `consultasHoja.js` y `buscador.css` (todo bajo `.bq`). Diseño en DESIGN.md.
- `GET /claves/buscador` (lo buscado va en `X-Consulta`) manda la manzana completa: escribir el lote o recorrerlo con flechas no vuelve a consultar. `GET /claves/buscador/plano` es el plano, un día en el navegador. Reglas en `buscadorRules.js` y `buscadorClaves.js` (5 pruebas). No manda la marca de tercera edad.
- `ciudad-tablero.json` lleva ahora el número de cada manzana (`backend/scripts/ubicar_manzanas.py`): 1,319 ubicadas, el 73 % de las cuentas. Las demás (como el 113) se dibujan aparte. Los lotes son esquemáticos, en orden de número: no son su forma real.
- El ancho del panel se repite en `buscador.css` y en `libre()` de `ciudadClaves.js` (cortes 1360 y 1160 px): si cambia uno, cambia el otro.
- Impresión: `junto` (milímetros que no se parten entre hojas) y `pegado` son opciones nuevas de una sección en `documento.js`. "L 90.00" ya no se parte entre dos renglones, en ninguna hoja.
- Buscador de la barra: "Buscar «…»" ya no desaparece cuando lo escrito es una clave exacta.
- Banco: `frontend/qa-buscador.html` (`?rol=operator|gerente`, `?previa=1`, `?lento=1`, `?sinplano=1`, `window.__fallar`).
- Medido con la app compilada, servidor real, 34,298 cuentas ficticias y 130 ms de red simulada: 0.27–0.67 s al consultar, un solo viaje; menos de 0.15 s lo ya bajado. El servidor tarda menos de 4 ms.
- Verificado: backend 505, integración de perfiles contra MySQL local en base temporal, `test:lookup` 27, `test:impresion` 20, `test:role-preview` 30, eslint y `npm run build`; 1440, 1366, 1100, 820 y 390 px. No se probó con datos reales de la Alcaldía, en producción, en un teléfono real ni el diálogo de impresión.

## Nota para Claude: constancia de que sí posee agua (2026-12-30)

- Tipo nuevo `CON_AGUA` ("Sí posee agua"), sin cambios en la base. El texto lo redactó Claude como espejo de "No posee agua"; falta que Comercialización lo apruebe.
- Se comprueba al revés que las demás: `desmentida(tipo, …)`, repetida en `constanciasRules.js` y `constanciaTexto.js` (si cambia una, cambia la otra). Pide confirmar si la clave no tiene una cuenta con agua activa; el agua de otra unidad del lote no basta. El saldo no la impide ni se menciona en la hoja.
- "Ya lo revisé" se borra al pasar de este tipo a otro o al revés.
- `con_cuenta` guarda si ese día la clave tenía servicios o saldo, con cualquier tipo; en Auditoría, `desmentida` dice si se extendió contra el padrón.
- Buscar clave ofrece "Constancia" también en las cuentas con agua, y abre con este tipo elegido.
- Verificado: backend 506, `test:role-preview` contra MySQL local en base temporal, `test:lookup` (28), `npm run build` y el banco `qa-buscar.html` a 1366 px. No se probó con el padrón real ni el diálogo de impresión.

## Nota para Claude: campana rediseñada y difusión a todos los perfiles (2026-12-30)

- Pedido del usuario: mejorar la ventana de notificaciones y de equipo; lo importante que él envía o que pasa en el sistema lo deben ver todos los roles.
- `components/campana/`: `PanelCampana.jsx` (pantalla), `campanaDatos.js` (reglas, 7 pruebas en `npm run test:actividad`) y `campana.css`. `NotificationCenter.jsx` conserva los datos, el sonido y el WebSocket. Diseño en DESIGN.md (Barra superior).
- `ROLES_DIFUSION` son ahora todos los perfiles (una prueba lo compara con `ROLES_USUARIO`): "Escribir a todo el equipo", "Completado" y nuevo ciclo. Quien escribe no se lo manda a sí mismo. En "Completado", administración sigue con su propio aviso, que abre el lote (`omitir`).
- Un mensaje para todos se queda arriba hasta tocar "Entendido"; ni "Marcar todo leído" ni abrir Mi perfil lo cierran.
- Gerencia puede leer `GET /profile/avisos` y marcar leídos (`managerAccess.js`), y su campana los pide una vez por minuto con la pestaña a la vista. Sigue sin notificaciones con la app cerrada.
- `GET /profile` trae siempre lo que falta por leer, aunque haya 50 mensajes más nuevos.
- Banco: `qa-shell-preview.html?campana=1` (`&rol=gerente|comercializacion|operator`, `campana=vacia`, `campana=falla`).
- Verificado: backend 508 e integraciones de entregas y perfiles contra MySQL local en base temporal, pruebas del frontend, `npm run build` y el banco a 1280 y 375 px. No se probó en producción ni en un teléfono real.

## Nota para Claude: campana más simple, se quita y lleva a su registro (2026-12-30)

- Cada fila es un título (qué pasó) y una línea (dónde o quién): el mismo texto corto de la notificación del teléfono. `emitProfileMessage` lo guarda en `user_profile_messages.titulo` y `detalle`; los avisos viejos muestran su mensaje recortado. Un aviso nuevo del sistema solo necesita su `push` de `pushTextos.js`.
- Tres grupos: "Importante para todos" (hasta "Entendido"), "Nuevas" (Marcar leídas) y "Ya revisadas" (Limpiar). Se quita deslizando la fila (`Deslizable.jsx`) o con la ✕ en computadora, y hay 6 s para "Deshacer".
- Quitar: `PATCH /api/profile/avisos/quitar` (`ids`, `quitado`) pone `quitado_at`; el mensaje no se borra. Una difusión sin leer no se puede quitar. En Equipo solo se esconde en ese navegador (`localStorage`), porque el registro es de todos.
- Columnas nuevas en `schema.sql`, `migrations/20261230_campana_quitar.sql` y arranque de `db.js`.
- Enlaces: `destinoDe` (`campanaDatos.js`) para mensajes y `enlaceDe` (`teamActivityService.js`) para el equipo. Nuevos: inspección (por su número en el texto, `numeroDeInspeccion`), documento, sección de Entregas, canal del chat (`#chat=campo`) y punto GPS (`usePuntoPedido.js` cambia de jornada y lo selecciona). Un mensaje de una persona no tiene pantalla: al tocarlo se abre completo ahí mismo. Un tipo nuevo se agrega en esas dos funciones.
- Quien envía una difusión recibe su copia ya leída ("Enviaste a todo el equipo"), sin notificación; `getDifusion` no la cuenta entre los destinatarios.
- Capas: con la campana o el menú de la cuenta abiertos, `.app-chrome` sube a 950 (`appChrome.css`). Antes la tapaban los botones fijos de Entregas, Inspecciones y Control territorial en el teléfono. El alto sale de `--campana-top`, medido al abrir.
- Verificado: 29 pantallas en 7 tamaños (vertical y acostado) sin superposición; clic en 11 tipos, gesto, deshacer y falla del servidor en el banco `qa-shell-preview.html?campana=1`; integraciones contra MySQL local en base temporal; versión compilada con el procesador 6 veces más lento. No se probó en un teléfono real ni en producción.
