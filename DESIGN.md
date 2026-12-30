# DESIGN.md

Guia visual para la app de Aguas de Choluteca. Este documento define como debe verse y sentirse el proyecto completo: tablero, fichas, busqueda, mapa, reportes, avisos, usuarios e impresion.

## 1. Tema visual y atmosfera

La interfaz debe sentirse institucional, operativa y clara. Es una herramienta de trabajo diario para captura, validacion, consulta e impresion de informacion catastral; no debe parecer una landing page ni una app decorativa.

Principios:
- Priorizar lectura rapida, densidad moderada y controles visibles.
- Mantener una apariencia municipal/oficial, especialmente en fichas, avisos y reportes.
- Evitar efectos visuales excesivos, fondos muy oscuros, blobs decorativos, gradientes llamativos o layouts de marketing.
- Usar superficies limpias, bordes finos, jerarquia tipografica fuerte y estados faciles de distinguir.
- Todo lo imprimible debe poder verse bien en pantalla y salir limpio en papel/PDF.

Referencias de caracter:
- Fichas y avisos: formato institucional, parecido a documento de oficina.
- Listados: densidad tipo sistema administrativo moderno, cercano a shadcn admin dashboards.
- Tablero (desde 2026-11-15): panel de sala de control de acueducto, gris de planta y color solo para lo anormal (ver 5 › Tablero).
- Formularios: claridad de datos y flujo guiado, sin adornos innecesarios.
- Mapas y reportes: enfoque tecnico, coordenadas y resumen visual confiable.

## 1.1 Referencia shadcn admin

El proyecto puede tomar de shadcn/ui la sobriedad de dashboard: cards blancas, bordes finos, radios de 8px a 12px, sidebar neutral, acciones compactas, estados discretos y tipografia clara.

El Tablero no sigue esta referencia desde 2026-11-15: sus módulos son grises, de 4px y sin tarjetas blancas (ver 5 › Tablero).

No asumir que shadcn debe instalarse por defecto. La app actual usa React + Vite + CSS puro; instalar shadcn completo implica agregar Tailwind, configurar aliases y posiblemente migrar a TypeScript. Para cambios visuales incrementales, preferir adaptar el estilo con CSS existente.

### Icono de la app y logo de la empresa (desde 2026-10-13)

- El escudo de Aguas de Choluteca sigue siendo el logo de la empresa: avisos, informes e impresos.
- El menú lateral (desde 2026-12-20), la app instalada (PWA), el favicon y la pestaña usan el icono de la app: una gota clara con un visto bueno azul profundo (`#0d47c2`), sobre un degradado azul (`#0a2f9e` → `#1465d9` → `#1fa2f2`) con un resplandor turquesa en la esquina superior derecha.
- La fuente es `frontend/public/icons/app-icon.svg`, a sangre completa: el sistema recorta las esquinas, así que el archivo no lleva margen ni esquinas redondeadas. La gota cabe en el círculo seguro de Android (radio 40 %), por eso el mismo PNG de 512 sirve como `maskable`.
- `favicon.svg` es la versión para 16–32 px: gota más grande, check más grueso, sin sombra ni brillo.
- Las direcciones de los iconos llevan versión (`?v=2`) en el manifiesto, `index.html` y `sw.js`. El acceso directo instalado guarda su copia del icono y no la cambia si la dirección es la misma: al cambiar el icono, sube esa versión y la de las cachés del service worker.
- Los PNG (512, 192, Apple 180 y favicon 32) se generan desde los SVG. Comparación con la propuesta original en `docs/qa/icono-app-comparacion.png`.

## 2. Paleta de color

Usar la paleta actual como base. No cambiar el caracter azul institucional del sistema sin una razon fuerte.

Colores principales:
- Azul principal: `#1465d9` para acciones primarias, enlaces activos y datos destacados.
- Azul profundo: `#0b3f73` para encabezados, texto fuerte y piezas institucionales.
- Indigo: `#315bff` solo como acento secundario, con moderacion.
- Cian: `#2bc6df` para estados informativos, mapa o detalles de actividad.
- Teal: `#18a689` para estados correctos, completados o disponibles.
- Oro: `#f2b64a` para advertencias suaves, plazos o atencion.
- Azul cielo: `#76c8ff` para fondos suaves y detalles secundarios.
- Texto base: `#183b5a`.
- Texto secundario: `#597087`.
- Borde suave: `rgba(20, 101, 217, 0.14)`.

Roles:
- Primario: acciones que guardan, buscan, generan o confirman.
- Secundario: acciones de navegacion, limpiar, contraer, expandir o consultar.
- Peligro: archivar, eliminar o acciones irreversibles.
- Advertencia: pendientes de foto, plazos criticos, validaciones incompletas.
- Exito: ficha lista, validada, procesada o sincronizada.

Evitar:
- Interfaz dominada por un solo tono azul sin contraste.
- Gradientes morados/purpuras como estilo principal.
- Fondos oscuros extensos en modulos operativos.
- Amarillo fuerte sobre blanco en texto pequeno.

## 3. Tipografia

Fuente principal:
- `Plus Jakarta Sans`, con fallback a `system-ui`, `Segoe UI`, Arial (`--font-sans` en `frontend/src/styles.css`). Es la letra de toda la app, incluida la barra superior global, también cuando se ve el Tablero.

Excepción con ámbito (desde 2026-11-15):
- El Tablero (`.dashboard-workspace.dws`) usa `Archivo Variable`, autoalojada con `@fontsource-variable/archivo` (con el eje de ancho, importada en `DashboardWorkspace.jsx`), con fallback a `system-ui`, `Segoe UI`, Arial. Su escala está en 5 › Tablero.
- No es un cambio de letra de la app: no usar Archivo fuera del Tablero ni Plus Jakarta Sans dentro de él, salvo que se decida como cambio de sistema.

Reglas:
- Texto de trabajo: 14px a 16px segun densidad.
- Titulos de panel: 18px a 24px.
- Titulos internos de formularios, tarjetas y tablas: 14px a 18px.
- Fichas imprimibles: tipografia sobria, compacta y legible.
- Etiquetas: pequenas, semibold, preferiblemente en mayusculas solo cuando ayude a escanear.

No usar:
- Letter spacing negativo.
- Hero-scale type dentro de paneles administrativos.
- Texto largo centrado en modulos de captura.

## 4. Layout general

La app debe organizarse como sistema operativo:
- Navegacion lateral o modular clara.
- Contenido principal con ancho aprovechado.
- Paneles de datos en grids consistentes.
- Acciones principales cerca del contexto donde se aplican.

Espaciado:
- Base pequena: 0.4rem a 0.6rem.
- Bloques compactos: 0.75rem a 1rem.
- Separacion de secciones: 1rem a 1.5rem.

Radios:
- Controles pequenos: 8px a 10px.
- Paneles y tarjetas: 10px a 14px.
- Fichas/documentos imprimibles: maximo 8px en bloques internos.
- Tablero: 4px en módulos y controles; 2px en pistas de medidores y barras (ver 5 › Tablero).
- Evitar radios grandes en formatos oficiales.

Sombras:
- Usar sombras suaves solo para separar paneles interactivos.
- En documentos y fichas, preferir borde fino sobre sombra fuerte.
- En impresion, eliminar sombras.
- Tablero: los módulos no llevan sombra; solo flota la lista de sugerencias del buscador de barrios (`0 6px 16px rgba(27, 34, 41, 0.12)`).

### Barra superior global (desde 2026-11-15)

La barra es marco de la página y es igual en todas las pantallas (`frontend/src/app/AppHeader.jsx`, `frontend/src/app/appChrome.css`). Reemplaza la tarjeta flotante con radio, sombra y degradado que en cada cambio de pantalla volvía a aparecer desde transparente.
- Blanca, a todo el ancho (sangra sobre el margen de la página), 56px de alto mínimo, con un filete de 1px `#dfe5ec` abajo. Sin radio, sin sombra, sin desenfoque y sin animación de entrada.
- Hereda la letra de la app (Plus Jakarta Sans), también sobre el Tablero.
- De izquierda a derecha: el botón de menú (solo en pantallas angostas: icono de 20px sin caja), el buscador y, al final, la sesión.
- Buscador global (`app/BuscadorGlobal.jsx`) en el lugar del título: "Clave catastral, abonado o nombre". Hasta 440px de ancho y 38px de alto, radio 6px, fondo `#f7f9fb` con filete `#d3dae2`; al enfocar pasa a blanco con borde y anillo de 1px azul `#1465d9`. Muestra la tecla `/` como pista, que se oculta con el foco. `/` y Ctrl+K lo enfocan, Esc lo vacía y lo suelta; al enviar abre "Buscar clave" con el texto. En el teléfono baja a su propia fila, a todo el ancho y sin pista de tecla. No lo tienen Transporte ni quien no puede abrir Buscar clave; Gerencia ve en su tablero el saludo en ese lugar.
- Sin cifras del módulo en la barra: cada pantalla pone las suyas en su página.
- El estado de guardado es texto gris `#5f6b78` de 12px, sin pastilla ("Todo guardado"); en ámbar `#7a5300` si hay cambios sin guardar. No aparece en Tablero ni en Entregas.
- Íconos de la sesión, todos de 40 × 40, sin caja y sin color hasta que hay algo (gris `#5f6b78`; hover con fondo `#eef1f4` y tinta `#16283b`): la campana; el icono de fallas (administración y Gerencia), solo cuando hay fallas sin revisar, en el mismo rojo de alarma del tablero (`#c42b1c`) y quieto; y la cuenta.
- Campana (rediseñada el 2026-12-30; `components/campana/`, todo bajo `.campana`): panel de 408px, radio 12px; en el teléfono ocupa el ancho y tiene su botón de cerrar. Pestañas Mensajes, Equipo y Por revisar.
  - Lo que manda administración o el sistema a todo el equipo va arriba, en una franja azul "Importante para todos", completo y con "Entendido". Las campanas de Gerencia y de Comercialización/Reclamos lo muestran igual.
  - Cada fila: icono por tipo, título de qué pasó (hasta dos líneas), hora a la derecha y una línea con dónde o quién. Sin botones de acción: la fila entera abre el registro. Fondo azul claro = sin leer.
  - Grupos "Nuevas" y "Ya revisadas", cada uno con su acción en el encabezado (Marcar leídas, Limpiar). Deslizar la fila descubre "Quitar" en gris azulado `#4b6078`; en computadora la ✕ toma el lugar de la hora. Después sale "Deshacer" 6 s sobre el pie.
  - Con menos de 480px de alto (teléfono acostado) el título desaparece y los botones comparten renglón con las pestañas.
  - Equipo: iniciales de la persona, marca verde si terminó un trabajo y filtros por persona y "Terminados".
  - Por revisar: trabajo acumulado (padrón, cobranza, inconsistencias). Su pestaña lleva un punto, no un número: no son mensajes.
  - El sonido y los avisos con la app cerrada están en el botón de ajustes del panel.
- Cuenta: avatar circular de 30px con las iniciales en blanco sobre azul profundo `#0b3f73`. El nombre y el rol van arriba de su menú (Mi perfil, Cambiar contraseña, Cerrar sesión), no en la barra.
- En algunos módulos la franja de herramientas del módulo queda dentro de la banda blanca, debajo de la barra, sin movimiento propio. Debajo de todo, una línea fina avisa cuando la app está pidiendo datos.
- Cambio de pantalla: el contenido nuevo entra con un solo fundido de opacidad de 160ms, sin moverse (`app/transicionVista.js`), y las entradas propias de cada módulo se terminan al instante. En ese cambio, la barra, el menú lateral y los diálogos no se animan. Con movimiento reducido no hay fundido.
- El hueco de la barra de desplazamiento queda reservado (`scrollbar-gutter: stable`): al pasar de una pantalla corta a una larga el contenido no se corre de lado.

### Menú lateral (desde 2026-12-20)

- Azul profundo de la marca, 264px abierto y 72px angosto, con las esquinas derechas de 18px. Los íconos no se mueven al abrir o cerrar: su eje queda siempre a 36px.
- Al abrir, el filo derecho se mueve como agua: sale primero arriba, donde está el botón, la onda baja, se pasa unos 16px y se asienta en unos 0.6 s. Los nombres se descubren de izquierda a derecha, fila tras fila. Al contraer casi no rebota. En el teléfono la misma onda sale desde el borde de la pantalla.
- El botón es un círculo blanco de 26px montado en el filo.
- Los subelementos cuelgan de guías curvas de 1px. En el modo angosto, tocar un grupo abre sitio en el riel para esas guías y muestra los nombres en una tarjeta blanca a la misma altura; al abrir el menú, ese grupo queda abierto. Con menos de 720px de alto la tarjeta flota junto al ícono, sin guías.
- Con un modal abierto el menú queda debajo de su fondo, igual que el resto de la pantalla. Un cajón o modal que se centra en el área útil reserva `--current-sidebar-width`, que vale también en `<body>`.
- Con movimiento reducido no hay onda ni deslizamiento. En un teléfono lento tampoco: el menú abre y cierra de una vez.
- Reclamos (2026-12-28): Entrega y Servicio van juntos bajo el rótulo "Reclamos", con guía propia y la cantidad sin cerrar al lado. El rótulo no se toca: solo agrupa. Quien tiene un solo tipo de reclamo lo ve como un renglón más, con el nombre completo. El buscador y los lectores de pantalla usan siempre el nombre completo. El menú blanco del perfil Reclamos agrupa igual; en el teléfono, su barra de arriba lleva el nombre completo y el número junto al icono.

## 5. Componentes

### Botones

Primario:
- Fondo azul institucional.
- Texto blanco.
- Usar para guardar, generar, buscar, descargar o confirmar.

Secundario:
- Fondo claro.
- Borde azul suave.
- Texto azul profundo.
- Usar para imprimir, contraer, limpiar, navegar o acciones auxiliares.

Peligro:
- Fondo o borde rojo, con texto claro y accion explicita.
- Usar con confirmacion cuando sea irreversible.

Iconos:
- Usar iconos existentes del sistema cuando haya uno adecuado.
- Los botones de accion repetida deben incluir icono y texto corto.
- En toolbars densas, el icono ayuda a escanear.

### Formularios

Los formularios deben sentirse como captura administrativa:
- Etiquetas visibles arriba del input.
- Inputs con borde claro, buen foco y altura estable.
- Agrupar campos por seccion logica: abonado, inmueble, servicios, aviso, fotografia.
- Mostrar validaciones cerca del formulario y con acciones que lleven a la seccion afectada.

No hacer:
- Campos en columnas demasiado estrechas.
- Placeholder como unico label.
- Grandes tarjetas explicativas dentro del formulario.

### Listados

Los listados deben favorecer busqueda y comparacion:
- Cada registro debe mostrar clave catastral, abonado o nombre, barrio/colonia, estado y accion principal.
- Usar badges de estado compactos.
- Mantener botones de abrir, imprimir o procesar cerca del registro.
- Soportar filtros visibles sin saturar la pantalla.

### Tablero

Tablero de administración (desde 2026-12-25; `modules/dashboard/ciudad/`, clases `tc-*`). Reemplaza la banda de depósitos. El panel de sala de control que sigue más abajo queda para Gerencia y las piezas compartidas.
- Firma: Choluteca en isométrico, manzana por manzana, a todo el ancho bajo la barra de la app. La ciudad es la gráfica: la altura y el color de cada barrio son el dato, y el río ayuda a ubicarse. No hay tarjetas de cifras.
- Cuatro lecturas de la misma ciudad: Movimiento (cuánto subió o bajó la mora en un corte), Deuda (volumen = lo que debe; color = promedio por cuenta), Entregas (estado de cada barrio en el ciclo, por técnico) y Pendientes (la ciudad en blanco y solo lo atrasado en rojo). Cada una abre con una frase que dice la conclusión.
- Color: suelo `#e6edf3`, manzana sin dato casi blanca, azules de la app; rojo solo para lo que subió o está atrasado, teal en reparto y ocre si faltan facturas. Letra Figtree.
- Al lado, una lista de seis barrios con lo mismo que se ve dibujado, y el buscador: es la vía con teclado y lector de pantalla, porque el dibujo no lo es. Al elegir un barrio, la ciudad se acerca, lo demás se apaga y el panel muestra su mora, sus facturas, lo atrasado y los botones que lo resuelven. Escape vuelve.
- Abajo, los cortes como barras que se tocan o se reproducen. Más abajo, cerrada, la cartera por cuenta, servicio y corte con su impresión.
- Un barrio que no está en el plano sale en la lista y se avisa cuántos son; nunca desaparece de los totales. Sin respuesta de un área se dice, no se muestra "nada atrasado".
- Movimiento: 650 ms al cambiar de lectura; quieta con movimiento reducido y directa en equipos lentos. En reposo no dibuja.
- Teléfono: título, ciudad, controles y lista uno debajo del otro. El dedo sobre la ciudad siempre puede bajar la página.

Panel de sala de control (desde 2026-11-15; reemplaza en el tablero el lenguaje de análisis tipo "Insights Dashboard" que usaba desde 2026-09-24). El tablero es la pantalla de operación de la cartera, como la de una sala de control de acueducto: gris sereno de planta, y solo lo que se sale de lo normal toma color. Rechaza la grilla de tarjetas blancas con KPI, icono y gráfico de adorno. Todo vive en `frontend/src/modules/dashboard/dashboardSala.css`, bajo `.dashboard-workspace.dws`; las piezas que se reusan (selección, buscador de barrios, desgloses, cambios del lote, entregas) toman la paleta por los tokens `--dw-*`, que ahí apuntan a los `--s-*`.

Paleta (tokens `--s-*`, solo dentro del tablero):
- Gris de planta `#e2e5e8` (`--s-ground`): el suelo de toda la página mientras se ve el tablero.
- Módulo `#f6f7f8` (`--s-panel`) y pozo `#eceef0` (`--s-well`: cabecera de tabla, pistas, desglose, selección, control segmentado). El blanco `#fff` queda para el hover de filas y botones y para el campo de búsqueda.
- Filetes: `#c2c8ce` (`--s-rule`, borde de módulo y de control), `#d8dce0` (`--s-rule-soft`, divisiones internas) y `#e3e6e9` (`--s-grid`, rejilla del gráfico).
- Tinta en tres pasos: `#1b2229` cifras y texto, `#3a4550` secundario (y el capital del medidor), `#4f5a65` terciario (escalas, rango, sin dato).
- Neutro de dato `#8e98a2` y su claro `#c4cad0`: puntos del gráfico, días anteriores, lo próximo a vencer y el rayado de intereses.
- Azul de medida `#1465d9`, profundo `#0b3f73` y lavado `#dce8fa`: la magnitud medida, el foco, la fila elegida, los enlaces y el botón primario.
- Alarma `#c42b1c` con lavado `#f6e1de`: solo lo crítico y lo que sube la mora.
- Atención `#d89a0b` (relleno), `#7a5300` (texto) y lavado `#f7ecd2`: lo que pide atención, el corte viejo y "No se pudo actualizar".

Reglas:
- Color solo para lo anormal. Lo normal va en gris y tinta. No hay verde como "bueno": lo que baja la mora va en tinta y lo que la sube en rojo (cambios del lote, columna Cambio y deltas de los medidores).
- Gravedad también por forma: Crítico es un cuadrado rojo, Atención un triángulo ámbar y Aviso un rombo gris (12px; el rombo 11px). La forma dice el nivel aun sin color. El cambio lleva un triángulo sólido hacia arriba o hacia abajo.
- Una familia en cinco tamaños: Archivo Variable en 13, 14, 16, 20 y 44 px (nada bajo 13px desde 2026-12-20), con cifras tabulares en todo el tablero. Rótulos, cabeceras, escalas y ejes van condensados por ancho (82–88 %) y las cifras grandes a 85 %. Títulos de módulo de 16px, peso 720, en caso oración, sin mayúsculas ni tracking; título de la página de 20px, peso 750. Sin tracking negativo, tampoco en la cifra de 44px.
- Módulos planos: fondo de módulo, filete de 1px, esquinas de 4px, sin sombra. Encabezado de 48px de alto mínimo con el título a la izquierda y los controles a la derecha, separado por un filete suave; cuerpo con 14 × 16 px de relleno; pie con filete arriba para la ayuda y el enlace al informe. 20px entre módulos (28px entre secciones de la página) y ancho máximo de 1680px.
- Cada módulo lleva bajo su título de qué corte es y contra cuál se compara ("Corte del 4 nov · comparado con el 28 oct · todos los barrios"). "Corte" es la fecha del lote; la fecha de carga del padrón se dice "cargado el …". Lo que no sigue los filtros de arriba lo declara ("Siempre con el padrón vigente").
- Un gráfico se lee o no va: todo gráfico lleva escala, rótulos o una frase que lo lee debajo.
- Verdad de datos: no hay historial de mora por lote (solo el lote anterior), así que no van series de mora; el cambio por barrio solo existe para los que más cambiaron (el resto dice "—"); los plazos de fichas no tienen dato de la semana anterior (sin delta ni marca).

Orden de la pantalla:
- Encabezado de página: "Tablero" y debajo la línea de origen ("Padrón maestro", "Corte vigente: …" en tinta fuerte y "cargado el …", o "Sin padrón cargado" en ámbar con "Importar padrón"; "· lote …"; "Hace N días" en ámbar con su triángulo si el corte pasa de 7 días; "· cifras de las HH:MM" o, si falla, "No se pudo actualizar · reintentando" en ámbar). "Actualizar" va junto a la hora de las cifras. Las acciones van al lado, o debajo cuando no caben: el menú "Más acciones" (Registrar punto, Ver reportes, Importar padrón) y la primaria "Nueva ficha". En el teléfono, rejilla de dos columnas con borde.
- "Requiere atención" a todo el ancho: una fila por aviso, ordenada por gravedad, con la forma y "Crítico / Atención / Aviso", qué pasa, el detalle, la cifra (20px) y las acciones "Marcar visto" y la que lleva al módulo. La fila se tiñe con el lavado de su gravedad. "Marcar visto" quita el tinte y deja el símbolo en contorno; la fila sigue hasta que el problema se resuelve y vuelve a encenderse si cambia su cifra. Sin avisos: "No hay prioridades pendientes."
- Fila de medidores en proporción 5 : 4 : 3 (dos columnas bajo 1180px con Plazos a todo el ancho; una en el teléfono):
  - "Cartera en mora": la cifra de 44px con su cambio desde el lote anterior; un medidor horizontal de 14px con el capital en tinta secundaria, los intereses rayados y la marca vertical en tinta (2px) del lote anterior; escala debajo y leyenda de capital e intereses.
  - "Cuentas del padrón": un nivel por fila con su cifra, rótulo, nota, medidor azul de 8px a la escala del padrón, la marca del lote anterior y el cambio.
  - "Plazos de fichas": franja segmentada de vencidas (rojo), por vencer (ámbar) y próximas (neutro), y una lista con la forma de cada nivel. "Regla de 7 días hábiles desde el registro."
- "Cambios desde el lote anterior", con la paleta del tablero (ver "Lotes FoxPro en el tablero").
- Columna ancha y columna angosta, con el separador arrastrable:
  - "Barrios con mayor mora": controles segmentados de orden y cantidad, e imprimir. Debajo, la franja de concentración (cifra de 20px, una frase y una barra azul con un tramo por barrio), el buscador de barrios, la tabla y, debajo de la tabla, la selección, para que al elegir un barrio la fila no se corra bajo el cursor.
  - La tabla: N.º, Barrio, la medida elegida con barra de 6px y su cifra, % del total, Con mora, Mora alta, Cambio y el desglose. Filas de 44px con filete suave; hover y fila señalada en blanco; la elegida en lavado azul con el nombre en azul profundo; foco con anillo azul por dentro. Las flechas recorren y Enter o espacio eligen. Las columnas dependen del ancho del módulo (container query): bajo 760px salen "% del total" y "Mora alta"; bajo 600px, también "Con mora".
  - "Mora por servicio": el gráfico de puntos (un punto neutro por barrio; el barrio señalado en azul y los demás atenuados; con teclado, flechas para recorrer y Esc para soltar) y una fila por servicio con icono, pista azul de 6px, cifra y chevrón que despliega sus barrios.
  - Firma: la fila de un barrio (cursor, foco o selección) enciende su punto en el gráfico por servicio y su tramo, en azul profundo, en la barra de concentración.
  - Columna angosta: "Entregas" (avance del ciclo), "Campo" (filas de 52px con el indicador, su cifra de 20px y la serie de los últimos 7 días: columnas neutras, hoy en azul, el día bajo cada columna y el máximo como escala) y "Bitácora" (una línea por acción; vacía dice "Aún no hay actividad hoy.").
- Los módulos se pliegan desde su encabezado y el estado se recuerda.

Controles:
- Botón: 36px de alto, 4px, filete y fondo de módulo, 14px peso 600; hover a blanco. Silencioso: sin borde ni fondo. Primario: azul de medida con texto blanco (hover `#0f56bd`). Botón de icono: 36 × 36, sin caja, tinta secundaria, hover al pozo.
- Enlace: azul profundo subrayado de 1px; hover al azul de medida.
- Control segmentado: pozo con filete; opciones de 28px en 13px condensado; la elegida en fondo de módulo con filete.
- Foco: anillo azul de 2px a 2px de distancia. La selección de texto va en lavado azul.
- Movimiento: cambios de color de 120ms, tinte del aviso en 200ms, chevrones en 160ms y barras de la tabla en 400ms con `cubic-bezier(0.23, 1, 0.32, 1)`. Con movimiento reducido no hay transiciones.

QA: `frontend/qa-tablero-preview.html` (`?calma`, `?falla`, `?marco`, `?lotes=no`, `?pendiente`); maqueta de referencia en `frontend/mockup-tablero.html`.

Lenguaje de análisis (desde 2026-09-24, tomado de una referencia tipo "Insights Dashboard" en versión clara). Lo usan las pantallas que lo citan más abajo (monitoreo, resúmenes de proceso, Gerencia, Consultas, Reclamos, Pozos); el tablero principal lo dejó el 2026-11-15 por el panel de sala de control. Es la excepción documentada a las reglas generales de títulos y bordes:
- Paneles planos: fondo blanco, filete gris de 1px (`#dfe5ec`), radio de 8px, sin sombras.
- Sin filetes de color arriba ni a la izquierda, sin etiquetas en mayúsculas encima del título y sin insignias de fondo para los conteos.
- Títulos de panel en caso oración, de 15px y peso 650. Es más chico que la regla general de 18 a 24px, porque en el tablero el protagonista es la cifra.
- Cifras grandes, en tinta (`#16283b`) y tabulares.
- Rejillas horizontales de 1px muy claras (`#e8ecf1`) y ejes de 11px apagados.
- Las barras son finas, sin pista rellena, con el extremo del dato redondeado.
- El color es dato, no adorno. El azul institucional marca la magnitud, el rojo solo lo crítico y el ocre los intereses. Una misma medida va en un solo color: la mora por servicio es toda azul, porque el icono y el nombre ya identifican el servicio.
- Gráfico de puntos "Mora por barrio y servicio": una columna por servicio y un punto por barrio. Al pasar el cursor, el mismo barrio se marca en todas las columnas, y un clic lo deja fijo. Con teclado: Tab para entrar, flechas para recorrer, Esc para soltar.

Pantallas de monitoreo (desde 2026-09-27, primera: "Uso en Railway"). Usan este mismo lenguaje de análisis y suman estas reglas:
- Gráficos de líneas con varios servicios: un color por servicio, en orden de costo: `#1465d9`, `#0f8a7e`, `#8a4fb8` y `#64748b` (del quinto en adelante, `#94a3b8`). Estos colores van solo en las líneas y su leyenda; en el resto de la pantalla el nombre identifica el servicio. Nunca se usan ocre ni rojo.
- Gráfico de líneas: el cursor en cruz lee todos los servicios a la misma hora. Es discontinuo al pasar y sólido cuando está fijo. Un clic o un toque lo fija, las flechas recorren las horas, RePág/AvPág saltan un día y Esc lo suelta; es la misma regla que el gráfico de puntos. La ficha de lectura nunca sale del gráfico.
- Mapa de calor: seis tonos de un solo azul (`#eef3f9`, `#d3e2f4`, `#a9c7ec`, `#6ea1de`, `#2f72c9` y `#0b3f73`), repartidos entre el mínimo y el máximo observados, no desde cero; el tono más claro es "la hora más tranquila". Una celda sin datos va rayada en gris, nunca en el tono 0. El pico lleva un anillo de tinta y una línea de texto lo nombra.
- Las barras que se comparan dentro de un mismo panel comparten escala, para que el mismo dólar mida lo mismo en todas. La proyección va detrás, en azul aclarado `#c9dbf3`, y la leyenda "Consumido / Proyección al cierre" aparece solo si hay proyección.
- Regla gasto contra calendario: la barra azul es la parte gastada del estimado y la marca vertical en tinta es el día del ciclo. Debajo va la frase en texto, por ejemplo "56% del estimado · 60% del ciclo transcurrido".
- Las fichas flotantes (tooltips) llevan una sombra suave `0 6px 18px rgba(22, 40, 59, 0.12)`. Es la única sombra permitida en este lenguaje, porque separa una capa que flota sobre el dato.

Resúmenes de proceso sin tarjetas (desde 2026-09-30, primero: "Resumen de clandestinos"). Aplican el mismo lenguaje de análisis, pero sin paneles: todo va a todo el ancho y las secciones se separan con filetes de 1px (`#dfe5ec`).
- La franja de indicadores solo lleva cifras que no aparecen en otra parte de la pantalla, como vencidas, nuevas, avance del equipo o conversión. Si una cifra ya está en una sección, no se repite arriba.
- El proceso va en columnas iguales, una por etapa y en orden, conectadas con un chevrón fino. Debajo lleva una franja proporcional y una frase que la lee, por ejemplo "87% sigue en el banco sin ficha · 1% ya está cerrado".
- Los tonos de las etapas son un solo azul que se oscurece al avanzar (`#c9dbf3`, `#8db6e6`, `#4f8bd8`, `#1465d9`, `#0b3f73`). Lo que todavía no es ficha (el banco) va en gris `#b6c3d1` y el cierre en verde `#18a689`.
- Lo que hay que atender va en una tabla densa, lo más atrasado primero, y la clave catastral abre el registro. El rojo marca lo vencido y el ocre lo que está por vencer.
- El avance por persona va en una barra apilada: hecho en azul, descartado en gris y pendiente como pista clara. A la derecha van el porcentaje y los pendientes.
- Las columnas dependen del ancho del resumen (container queries), no de la ventana: 7 etapas desde unos 1040px, 4 por debajo y una lista densa en teléfono.
- No van etiquetas encima de los títulos ni tracking negativo.
- La bandeja de Fichas usa el mismo lenguaje (rediseño del 2026-11-27: mesa de despacho de avisos; la tarea principal es preparar lotes). Vive en `FichasInbox.jsx`, `RitmoTrabajo.jsx` y `styles/fichasBandeja.css`, todo bajo `.cl-module .fb`, con sus tokens `--fb-*` (tinta `#16283b`, filetes `#dfe5ec`/`#edf0f4`, azul `#1465d9`, profundo `#0b3f73`, rojo `#b8323e`, ocre `#8a5a0b`). Banco: `frontend/qa-fichas.html` (datos ficticios; `?vencidas=1`, `?seleccion=N`, `?marco=1` simula la barra de la app, `?vacio=1`) y `qa-fichas-movil.html` (marco de 375 px para capturas):
  - Encabezado en una fila: título y alcance (con los filtros como fichas removibles y "Ver todas"), buscador y barrio, "Guía del proceso" y "Nueva ficha". Bajo 1180 px el buscador baja a su fila.
  - Las pestañas de etapa son columnas iguales con el tono de la etapa (`frontend/src/modules/clandestinos/etapas.js`) y su cifra; Descartadas va aparte, tras un filete; la marca azul se desliza bajo la activa. Debajo, una franja proporcional de 6 px con un tramo por etapa y la frase que la lee ("87 % por visitar · 2 % cerradas"); la etapa bajo el cursor enciende su tramo y atenúa los demás. En el teléfono las etapas se deslizan de lado y el borde derecho se desvanece hasta llegar al final.
  - Panorama en una banda baja de tres columnas: "Ritmo de trabajo" (gráfico de 64 px), los totales y los barrios con más fichas, y "Servicios registrados". El ritmo lleva barras de un solo azul por día, semana, mes o año de levantamiento; el periodo actual va en azul profundo y el promedio en una línea discontinua. La lectura del periodo y el promedio van en una línea arriba del gráfico, nunca encima de las barras; la línea base es un filete continuo. Los totales (hoy, semana, mes, año) marcan el de la agrupación elegida; los barrios (cinco, en dos columnas) filtran y se subrayan al pasar el cursor. Servicios: una barra apilada con las cuatro partes que suman el total (ambos, solo residuales, solo agua, sin conexión) y, debajo, los totales de agua potable y aguas negras. Bajo 1320 px Servicios baja a su fila.
  - Barra de lote, justo encima de la lista y sin caja: "Seleccionar todas (N)", el aviso de plazos y, a la derecha, la ayuda o, con fichas marcadas, "N seleccionadas · Limpiar", "Comparar con Alcaldía", "Imprimir resumen" y "Avisos y fichas técnicas" (primario) en una sola fila; con selección la franja se lava de azul claro. Si la barra sale de la vista, aparece la barra flotante abajo con las mismas acciones.
  - El aviso de plazos es una línea, no una caja: icono, la cifra en rojo (vencidas) u ocre (por vencer), la frase de ayuda y "Revisar ahora" como enlace; filtra la lista y entonces dice "Ver todas".
  - Lista plana bajo un filete, filas de dos líneas (56 px): clave y abonado; responsable; barrio; etapa con su punto de color y el mismo nombre de las pestañas ("Por visitar"); plazo como texto de color de dato ("Vencida · hace 4 días hábiles" en rojo, "Vence hoy" y "En alerta" en ocre, "En plazo" en tinta) con la fuente y la fecha corta debajo ("Aviso · lun 30 nov"); impresión ("Impresa · 27 nov" con visto verde); padrones; chevrón. Las columnas dependen del ancho de la bandeja: bajo 1180 px sale Padrones, bajo 1040 Responsable, bajo 860 Impresión y Barrio, y en el teléfono la etapa y el barrio pasan bajo la clave.
  - El listado se agrupa por el mismo periodo, con un encabezado de grupo y su total ("6 fichas · 1 en esta página" si el grupo sigue en otra página).
- El Banco de clandestinos usa filas en vez de tarjetas (desde 2026-10-05):
  - Cada candidato es una fila densa con estas columnas: dictamen (icono de color), clave con el punto de campo, propietario en Alcaldía, Aguas, lo observado en campo y la acción. Las columnas dependen del ancho de la lista.
  - El comentario, los avisos, el motivo de descarte y los formularios se abren debajo de la fila. Así la fila cerrada se lee en una sola pasada.
  - La lista se agrupa por técnico, con "Sin asignar" al final. El encabezado de cada grupo lleva sus pendientes, su parte de la carga y una casilla para seleccionar el grupo. El backend ordena por técnico para que un grupo no se parta entre páginas.
  - "Carga del equipo" va a todo el ancho, entre filetes. La carga de un técnico es la parte que le toca de los pendientes ya repartidos. Las barras son azules y comparten la escala del técnico con más carga. Una marca en tinta señala el reparto parejo. El ocre marca a quien pasa de 1,5 veces lo parejo. Lo que falta repartir va aparte, con la cifra "sin asignar".
  - El diálogo de reparto ordena a los técnicos de menos a más carga. Para cada técnico muestra sus pendientes y su carga antes y después de asignar.
- "Actividad del equipo" es una sola superficie blanca con dos vistas, Registro y Consumo (rehecha el 2026-12-25; Consumo solo lo ve administración). El periodo y "Actualizar" valen para las dos.
  - "Quién y cuándo" es la pieza central de ambas (`TableroPersonas.jsx`): una fila por persona y una columna por día (horas si es un solo día, semanas en periodos largos), con barras apiladas en una sola escala. Es una parada de tabulador; adentro se camina con las flechas.
  - El color dice el área en Registro (fichas `#1465d9`, inspecciones `#c77700`, entregas `#0e93ad`, GPS y planos `#6a4ce2`, padrón `#b8479b`, otros `#8494a5`) y el departamento en Consumo (el de sus hojas impresas en `impresion/areas.js`; Comercialización va en `#00897b`). El orden de las partes es fijo: así dos vecinas se distinguen también con daltonismo. El verde `#17845b` queda solo para lo que cierra un trabajo, el azul para lo elegido y el ocre para lo que conviene mejorar.
  - Registro: cifras planas, áreas como pestañas con icono y conteo, y la línea de tiempo con el icono del área en cada renglón. "Por día" queda fijo a la izquierda y lleva a la página y al día. Se pagina de 50 en 50; un día partido dice "27 acciones · 13 en esta página". Los días se cuentan en la hora de quien mira (`tz`).
  - Consumo: las tres medidas (datos enviados, tiempo del servidor, peticiones) son el selector de todo lo de abajo. Una frase responde quién usa más; la leyenda de departamentos y los nombres filtran, y un día se abre por horas.
  - En el teléfono el día se lee por su inicial y el nombre toma el ancho que dejan siete días: una semana cabe sin deslizar desde 360 px.
- Control de entregas (desde 2026-10-05):
  - El encabezado no repite el nombre del módulo, que ya está marcado en el menú lateral; el título queda solo para lectores de pantalla. Las pestañas ocupan su lugar, en la misma fila que "Nuevo lote".
  - Cada pestaña lleva la cifra de lo que espera acción: "Hoy", los lotes de hoy por cerrar; "Anteriores", los lotes de otros días sin cerrar, en rojo; "Pendientes", los documentos pendientes. En el celular la cifra va sobre el icono de la barra inferior.
  - Pestañas (desde 2026-12-11): Resumen, Hoy, Anteriores, Pendientes y Descartes a la vista; Reparto, Prioridad, Personal, Reportes, Exclusiones y Solares van en el menú "Gestión ▾", junto a "Nuevo lote" (el botón dice "Gestión · Reparto" si una de ellas está abierta; flechas, Inicio/Fin y Escape). En el teléfono la barra inferior sigue con 4 pestañas y "Más".
  - "Hoy" (rediseño 2026-12-11, `HoyJornada.jsx` + `styles/hoy.css`; dirección "medidor y bitácora"): solo la jornada de hoy. El avance del mes vive en Resumen y los días anteriores (acumulado, rangos y filtros) en Anteriores. Una hoja blanca (radio 14 px) con la fecha como título y "3 de 5 lotes cerrados · actualizado 3:59 p. m.". A la izquierda, un medidor en arco (SVG, marcas cada 10 %) con tres tramos: confirmadas en azul `#1465d9`, no entregadas en ocre `#c98a1c` y "en ruta" rayado; el número grande es el porcentaje confirmado. Es el único movimiento de la pantalla: el arco se descubre de un solo trazo al entrar (máscara) y transiciona al actualizar; sin animación con `prefers-reduced-motion`. Debajo, "Por técnico": nombre y cifra en una línea, barra fina, y "N en ruta" o la efectividad con sus barrios; tocar una fila filtra la bitácora. A la derecha, "En ruta" (lotes abiertos, del más viejo al más nuevo, con "Cerrar lote") y "Lo que pasó hoy", una bitácora con riel: cada apertura y cierre con su hora; solo "N no entregadas" va en ocre. Tocar un renglón abre el lote.
  - "Hoy" en el teléfono: una columna. La oficina ve primero el medidor (en una fila compacta: arco de 128 px y cifra), luego "En ruta" y "Por técnico"; el técnico ve primero "Por cerrar" (fondo `#f3f8ff`, "Cerrar lote" a todo el ancho), luego su plan de mañana y el medidor. QA: `frontend/qa-hoy.html` (`?rol=tecnico`, `?vacio=1`, `?todo=1`, `?muchos=1`, `?falla=1`).
  - Cierre de lote (rediseño 2026-10-13): usa la palabra del técnico, "sobrantes". Abre con "¿Te sobraron facturas?" y dos respuestas grandes: "No · Entregué todas" (verde) y "Sí · Me sobraron" (ocre). Con "Sí" aparece "¿Cuántas te sobraron?" y, al cambiar la cantidad, una ficha por sobrante ("Sobrante 1 de 3": abonado y clave lado a lado, motivo y nota). Al bajar la cantidad solo se quitan fichas vacías; quitar una ficha baja la cantidad. "Pegar un listado" queda como enlace secundario. El pie lleva el deslizador y, en el teléfono, un motivo de una línea ("Falta el abonado o la clave en 2 fichas."); "Guardar sin cerrar" aparece solo cuando hay algo anotado. QA: `frontend/qa-cierre.html` (datos simulados).
  - "Anteriores" (rediseño 2026-12-11, `LotesAnteriores.jsx` + `GraficaDias.jsx` + `styles/anteriores.css`; mismo mundo que Hoy): una hoja blanca con el título "Lotes anteriores", el rango en palabras ("11 nov – 10 dic · 100 lotes · 9 técnicos") y "Imprimir acta de sobrantes" a la derecha. Debajo, el rango como control segmentado (Ayer, 7 días, 30 días, Ciclo actual, Todo; por defecto 30 días) con un indicador blanco que se desliza, y "Ir a un día" (fecha). Cuatro cifras planas entre filetes que cuentan hasta su valor: Entregadas (de las de lotes cerrados), No entregadas en ocre, Efectividad y Sin cerrar en rojo con "Ver cuáles". La gráfica "Facturas por día" (por semana si el rango pasa de 62 días): una columna por día con entregadas en azul, no entregadas en ocre encima y lotes sin cerrar rayados; guías a la mitad y al tope; domingos en gris claro; los días sin lotes son una marca corta. Las columnas crecen desde la base al cambiar el rango (el único movimiento propio). Al pasar o enfocar, un globo con el día, lotes, entregadas, no entregadas y efectividad. Tocar una columna filtra la lista a ese día (o semana), atenúa las demás y aparece el chip "Solo jueves 10 de diciembre ✕"; las cifras y el acta siguen al día elegido. Herramientas: búsqueda, estado segmentado (Todos, Sin cerrar, Cerrados, Revisados) y "Más filtros" (técnico, barrio, documento) que se despliega en altura. La lista va agrupada por día, con encabezado fijo (fecha, lotes, entregadas y efectividad del día completo) y un renglón por lote: técnico y número, barrio y documento, "267 de 271" con barra y porcentaje, saldo y mora (solo admin y Gerencia), estado y "Cerrar lote" si sigue abierto. Mientras consulta, lo anterior se queda atenuado y una línea azul recorre el borde de arriba; la primera carga muestra esqueletos. Páginas de 25 con "1–25 de 100" y flechas. Bajo 1100 px el renglón pasa a dos líneas (sin saldo); en el teléfono es una tarjeta, las cifras van dos por dos y la gráfica se desliza con lo más reciente (o el día elegido) a la vista. QA: `frontend/qa-anteriores.html` (`?rol=tecnico`, `?vacio=1`, `?falla=1`, `?lento=1`).
  - "Avance del mes" (desde 2026-10-12; desde 2026-12-11 solo en Resumen): una barra con un tramo por barrio del reparto, agrupada por técnico. El tramo se llena en azul cuando el barrio tiene un lote cerrado en el ciclo y ninguno abierto, va rayado si tiene un lote abierto y queda gris si está pendiente. Arriba, "31 de 76 barrios entregados" y el porcentaje; al pasar el puntero, el barrio, su técnico y su estado. Tocar la barra (o "Ver entregados y pendientes") abre dos columnas, "Ya entregados" y "Faltan" (primero los de lote abierto), con filtros por técnico y su conteo; tocar el tramo de un técnico la abre filtrada a él. Cada barrio entregado lleva sus lotes cerrados (#41) y cada uno abre su detalle. El ciclo es el de facturación (desde el último corte); sin cortes, el mes calendario. Solo lo ve quien ve a todo el equipo.
  - Al cerrar un lote aparece "Listo, lote cerrado": un check verde con las entregadas, las no entregadas y la efectividad, y los botones "Listo" y "Ver lote". En el celular es una hoja abajo y además vibra. Se va sola a los 7 segundos, salvo que se toque.
  - Los títulos de sección van en una línea, sin etiqueta encima, y "Actualizar" es solo el icono.
  - "Requiere atención" ya no repite lo que dicen las tarjetas ni el aviso rojo de lotes anteriores.
  - El técnico con usuario guarda y cierra sus lotes y los de personal sin usuario en la app. Al crear un lote, el barrio solo puede ser uno de los que el reparto le dio a ese responsable; el servidor lo valida. Por eso el formulario arranca con el técnico como responsable, solo lista esos barrios ("Solo los barrios que el reparto le asignó") y avisa si la persona no tiene barrios. En "Hoy", sus lotes y los de personal sin usuario aparecen juntos en "Por cerrar", con el nombre de cada responsable ("Tuyo" para los propios).
  - "Descartes" (desde 2026-10-28, administración y Gerencia; rediseñado el mismo día tras una crítica de impeccable, 24/40): título de 20 px sin etiqueta encima; el ciclo en una línea sin filete lateral (ocre con "Volver al ciclo actual" si se mira otro); filtros fijos arriba en escritorio (búsqueda, barrio, técnico, "Ver: Documentos / Abonados repetidos", "Solo repetidos"), sueltos en el teléfono; franja de días que empieza con "Todo el ciclo", separado por un filete, y días como "mar 27/10"; tres cifras planas entre filetes (Sin entregar, Repetidos en rojo, Sin responsable en ocre); lista de una línea por documento con encabezado fijo y "Repetido · N ciclos" como insignia roja, sin teñir la fila, por páginas ("Filas por página" 10/25/50/100 arriba a la derecha; abajo el rango y un índice de números con "…", la página actual en azul sólido); al lado "Por técnico" y "Por barrio" (barra fina en la escala del mayor, repetidos en rojo, fila Total; bajo 1080 px van antes de la lista y en el teléfono al final). "Repetido" siempre es rojo. El impreso y el PDF dicen qué filtros llevan y cierran con fila Total.
  - "Exclusiones" (desde 2026-10-28, pestaña de gestión; edita administración, Gerencia solo ve): mismo lenguaje plano que Descartes. Arriba, título y la frase que verá el técnico en ocre; un formulario entre filetes con el selector "Claves catastrales / Números de abonado", el texto pegado en monoespaciada, "Departamento o motivo (opcional)" y "Agregar N claves", con el resultado al lado ("1 agregada. 2 ya estaban… No se reconoció: 12-3."). Debajo, la lista en tabla de una línea (tipo, valor en monoespaciada, nota o "Otro departamento" en gris, fecha y quién, "Quitar"). En el cierre, la ficha de un sobrante excluido lleva borde ocre y un recuadro ocre con icono de advertencia: "Esta factura la entrega otro departamento de la empresa." y la nota; arriba de la lista, el conteo.
  - "Solares" (desde 2026-12-03; rediseñado el 2026-12-10 con impeccable, estilos en `styles/solares.css`): mismo lenguaje plano de Descartes. Encabezado con título de 20 px, la frase de cómo entran (el motivo "Solar baldío" en ocre) y Agregar claves / Imprimir / PDF a la derecha; el formulario de alta solo se abre con "Agregar claves". Franja de situación entre filetes, donde cada cifra es una lista de trabajo que se toca: Solares (con "Revisar N" en ocre), "Servicios activos donde no hay casa" (cuatro botones con icono, cifra y nombre; agua en ocre), Deuda acumulada (barra capital azul / mora ámbar de 4 px, "Ver los N que deben") y Sin cuenta en el padrón ("Ver cuáles"). La elegida va en azul claro con filete azul; debajo aparece su guía: cuántos son y cuánto deben, una frase con qué significa y qué sigue, el segmentado Todos / Sin inspección / Con inspección (solo servicios) y "Elegir estos N". Con un servicio elegido la columna Decisión pasa a Inspección ("Mandar a inspección", o el estado y hallazgo de la que ya existe). Las cifras cuentan al cambiar. Pestañas de trabajo con conteo y subrayado azul de 2 px (Por revisar con conteo ocre, Confirmados, Descartados, Todos) y a la derecha el segmentado "Ver: Solares / Facturas no entregadas". Filtros en una línea (búsqueda con lupa, barrio en azul claro si está elegido, orden, fichas quitables de saldo y origen, Limpiar) y, en Por revisar, la ayuda de teclado con `kbd`. Fila de una línea por solar: casilla, clave mono azul + nombre + cuenta, "Por qué" (punto ocre "Solo una observación" + cita, o punto azul gris con las fuentes), franja de los últimos 6 ciclos (cuadros de 11 × 16 px: rojo sin entregar, azul claro entregada, rayado en reparto, gris el barrio no tuvo lote), servicios en cuatro iconos de 22 px en posición fija (activo en azul gris, agua en ocre, inactivo tenue), deuda con mora en rojo y la decisión ("Sí es solar" con borde verde, "No es solar", "Quitar" callado, flecha de detalle). Decidir no abre diálogo: la fila queda 5 s en verde claro (o atenuada) con "Deshacer" y se va en 240 ms. El detalle se abre en la fila (ciclo por ciclo con leyenda, historial, servicios, deuda, responsable, Imprimir ficha / PDF). Columna lateral de 268 px con barras de 3 px que filtran; si el contenedor mide menos de 1400 px pasa debajo de la lista (la tabla es de columnas fijas y recorta nombres y barrios largos). Barra de elegidos azul profundo `#10304f` que sube desde abajo. Teléfono: cada solar es una tarjeta (casilla, deuda a la derecha, botones de 44 px), pestañas deslizables y "Ver" a todo el ancho. Movimiento ≤ 300 ms sin rebotes y apagado con `prefers-reduced-motion`.
- "Mapa de operaciones" (desde 2026-10-05, reemplaza la "Memoria operativa"). Se abre desde Auditoría (botón "Mapa de operaciones") y en la ruta `/operaciones`. No va en el menú lateral, para no repetirlo. Usa el lenguaje de análisis sin tarjetas:
  - Arriba va "Dónde se traba hoy": una línea por problema, primero lo vencido (punto rojo) y después lo que pide atención (punto ocre). Cada línea dice el problema en una frase y lleva su acción ("Repartir", "Ver fichas"…). Si no hay nada trabado, lo dice en verde.
  - Debajo, "Cómo avanza cada proceso": un carril por proceso (Clandestinos, Inspecciones, Entregas de la semana). Cada carril tiene sus pasos en orden, unidos por flechas rotuladas con lo que hace avanzar el trabajo ("se visita", "se notifica"…). Cada paso lleva su cifra y una nota: en rojo lo vencido, en ocre lo atrasado y en verde lo cerrado.
  - Cada paso y cada acción abre su módulo con el filtro puesto.
  - La memoria en PDF sigue disponible como botón discreto.
  - En pantallas angostas, los pasos bajan uno debajo del otro y la flecha apunta hacia abajo.
- Marca de la aplicación (desde 2026-10-05):
  - El menú lateral lleva el icono de la app y el nombre "Control Aguas" (desde 2026-12-20; antes, el escudo y "Aguas de Choluteca").
  - La barra superior no repite el nombre ni el título, porque el título ya lo dice la página. Desde 2026-11-15 tampoco lleva el logo ni cifras del módulo: el logo queda en el menú lateral y la barra es la misma en todas las pantallas (ver 4 › Barra superior global).
  - El menú usa el mismo nombre que la página: "Consultas del padrón" (antes "Impresión e informes").
- "Servicios por barrio" en Consultas del padrón permite elegir un servicio (desde 2026-10-05):
  - Arriba de la tabla hay una fila de columnas iguales: "Todos los servicios" y una columna por servicio, cada una con sus usuarios y su porcentaje del padrón. La columna elegida va en azul claro con un filete azul abajo.
  - Al elegir un servicio, el resumen va en una sola frase con las cifras en negrita: cuántos usuarios lo tienen, en cuántos barrios, cuánto deben esas cuentas y el promedio por cuenta con deuda. Debajo va su tabla, con usuarios, con y sin el servicio, cuentas con deuda, deuda y la parte de la deuda del servicio que cae en cada barrio. Capital e intereses solo van en el informe. Los barrios sin el servicio se ocultan, y una casilla los incluye.
  - La línea de estado dice solo "Padrón actualizado el …". El nombre del lote FoxPro va en la ayuda emergente.
  - El informe impreso y el PDF llevan las filas tal como se ven: mismo orden, misma búsqueda o solo los barrios marcados. Al final nombran los barrios sin el servicio.
  - Documento de las consultas del padrón (rediseño del 2026-11-04; `padronDocumento.js`, una sola descripción para la hoja impresa y el PDF). Letra Plus Jakarta Sans incrustada (Regular, SemiBold y Bold en `frontend/src/assets/fonts`, licencia OFL); si no carga, el PDF sale en Helvetica. Membrete: logo, "Aguas de Choluteca, S.A. de C.V." en seminegrita y el tipo de consulta debajo; a la derecha el sello "Confidencial · Uso interno" con borde azul profundo y las fechas de emisión y del padrón; filete azul profundo. Título de 19 pt en azul profundo con su subtítulo, y el filtro como fichas grises. Cifras en fichas iguales de fondo `#f3f7fc` (la primera en azul profundo); una cifra que no cabe se achica y su nota baja a la etiqueta. Tabla con encabezado azul profundo y texto blanco, filas cebradas `#f8fafc`, nombre en seminegrita, el porcentaje de cada celda en su propia columna gris para que se alinee, y la fila Total sobre fondo claro con filete de tinta. "Parte" lleva una barra azul fina en la escala del mayor. Las hojas que siguen repiten un encabezado corto; el pie dice la leyenda confidencial y "Página N de M" (en la hoja impresa, la leyenda y el ID de reporte en una sola línea, que nunca pasa sola a otra hoja). El texto corrido (barrios donde nadie cumple) va compacto y, en el PDF, sigue en otra hoja si no cabe. Con barrios marcados, las cifras son de los marcados con el total al lado ("519 de 1,137").
  - La deuda siempre se rotula como "de las cuentas con el servicio", porque el archivo maestro no separa la deuda por concepto.
  - Combinación de servicios en "Por servicio" (desde 2026-11-04). Las cinco columnas ya no eligen un servicio: cada una lleva un control de tres partes "Con / Sin / Da igual". "Con" va en azul sólido y tiñe la columna de azul claro con filete azul abajo; "Sin" va en pizarra `#52667a` y tiñe la columna de gris `#f5f7fa` con filete pizarra; "Da igual" deja la columna en blanco. Por defecto: con agua y lo demás da igual, que se lee igual que antes ("Con el servicio" / "Sin el servicio"). Con más de una condición las columnas pasan a "Cumplen" / "No cumplen" y la frase dice la combinación ("con agua y sin alcantarillado, barrido ni recolección"). Debajo van los atajos (Solo agua, Agua sin alcantarillado, Alcantarillado sin agua, Ningún servicio) y "Volver a “con agua”". En el teléfono cada servicio es una fila con sus tres opciones a la derecha.
  - El backend manda por barrio los usuarios de cada combinación (`combinaciones`, clave de cinco dígitos en el orden de los servicios). Si un servidor anterior no las manda, una combinación de más de un servicio muestra "Esta combinación todavía no se puede calcular".
  - Marcar barrios: una línea fija bajo la barra (no empuja la tabla) dice cuántos hay marcados, sus usuarios y su deuda, cuántos quedaron fuera de la lista, "Ver solo los marcados" y "Quitar marcas". Hay un solo par de botones de salida: con marcas dice "Imprimir N marcados" (primario) e imprime solo esos; sin marcas, "Imprimir lista". El panel de abonados filtra con "Solo los que cumplen". QA: `frontend/qa-padron.html` (datos simulados; `?sinCombinaciones=1` simula un servidor anterior).
- "Abonados del barrio" (doble clic en un barrio de Todos los servicios o Por servicio; rediseño del 2026-10-27 tras una crítica de impeccable, 21/40). Es el estado de cuenta del barrio, no un directorio:
  - Panel lateral de 880px (todo el ancho en el teléfono) con el fondo inerte. Arriba el barrio en azul profundo y "N abonados · padrón del …"; sin etiqueta sobre el título.
  - Lo primero es el saldo del barrio (26px, azul profundo) en un recuadro azul muy claro, con una barra capital (azul `#1465d9`) / intereses (ocre `#d59124`) y su porcentaje, y "Con deuda" / "Al día" (y "A favor" si hay).
  - Buscador (nombre, abonado o clave con o sin guiones), "Ordenar" (Mayor saldo por defecto, Nombre, Clave), filtro segmentado Todos / Con deuda / Al día / A favor con su conteo y, desde Por servicio, "Solo con <servicio>".
  - Lista en columnas fijas de 48px con encabezado pegajoso: clave (mono, azul profundo) y abonado debajo · nombre · cinco iconos de servicio en posición fija (lleno si lo tiene, azul sólido el elegido, trazo tenue si no) · intereses en ocre · saldo. El saldo se lee en tres tonos: deuda en tinta, "Al día" atenuado, a favor en verde `#0f7a63` con "a favor".
  - Cada fila es un botón (flechas, Inicio y Fin la recorren); al abrirla muestra capital, intereses, saldo y servicios, con "Imprimir estado de cuenta", "PDF" y "Copiar clave". La ficha impresa es el "Estado de cuenta" (ver abajo).
  - Pie: "5 de 36 abonados · Con deuda · “castillo”", el saldo con su desglose y "Imprimir esta lista" / "Guardar PDF". La impresión lleva la línea de filtro y una fila de totales que cuadra con el pie.
  - Cargando: filas en hueso. Vacío: dice qué filtros dejaron la lista vacía y ofrece "Ver todos los abonados". Error: "Reintentar".
  - En el teléfono cada abonado ocupa dos líneas (nombre y saldo; clave, abonado e intereses; servicios) y el orden va junto a la casilla del servicio.
- "Estado de cuenta" de un abonado (desde 2026-10-27; reemplaza la ficha con tablas de la plantilla de informes del padrón). Hoja carta vertical (márgenes 14 × 16 mm) para ventanilla o para adjuntar a un reclamo:
  - Cabecera: logo, "Aguas de Choluteca, S.A. de C.V." y "Estado de cuenta" (22px, azul profundo); a la derecha "Emitido" con hora y "Padrón" con su fecha. Filete de 2px azul profundo.
  - "Abonado" y el nombre del padrón (18px); debajo tres datos con filetes: número de abonado y clave (mono) y barrio.
  - Saldo en un recuadro azul muy claro: a la izquierda "Saldo total al <fecha del padrón>" y la cifra (30px; verde con "Saldo a favor", gris si está al día) con una nota ("El saldo total ya incluye los intereses."); a la derecha la barra capital (azul) / intereses (ocre `#c07f15`), y capital, intereses y saldo total con sus porcentajes.
  - "Servicios del inmueble": cinco casillas iguales con el nombre largo y "Activo" o "No tiene" (texto, se lee en blanco y negro).
  - Firmas: "Atendido por (nombre y firma)" y "Recibido por el abonado". Pie: "Información confidencial…" y el ID de reporte.
  - "Imprimir estado de cuenta" abre directo el diálogo del sistema (sin la vista previa antigua), como Reclamos. "PDF" lo dibuja con jsPDF con el mismo diseño. Ambos dejan el ID en la auditoría (`announceReportGenerated`, tipo `estado-cuenta-abonado`).
- "Gerencia General" (desde 2026-10-12, rehecho con ideas de una referencia de tablero ejecutivo). Usa el lenguaje de análisis:
  - El encabezado saluda con el primer nombre y debajo dice "Gerencia": "Te damos la bienvenida, Ana" en el primer ingreso de la cuenta; después "Buenos días" (5:00 a 11:59), "Buenas tardes" (12:00 a 18:59) o "Buenas noches", en la hora de Honduras. La insignia de la derecha dice solo "Solo lectura". El menú lateral y la pantalla se llaman "Gerencia".
  - Arriba: enlace a "Consultas e informes", la hora de la última actualización con su botón y el período. Debajo, dos pestañas para que la pantalla no se alargue: "Operación" y "Cartera y padrón" (el tablero de cartera de siempre).
  - "Operación" abre con seis indicadores en tarjetas con icono en círculo de color suave: inspecciones creadas (cambio contra el mes anterior), inspecciones pendientes (cuántos días lleva la más antigua), entregas efectivas (puntos contra el mes anterior; solo los vencidos en rojo), fichas clandestinas activas, equipo activo hoy (personas con acciones hoy en la bitácora) y costo de la app en el ciclo de Railway con su barra de gasto contra calendario. Van en 3 × 2; seis en fila solo desde 1800px; dos por fila en el teléfono. Cada tarjeta abre su módulo.
  - Segunda fila: dona de inspecciones pendientes por estado con el total al centro, efectividad de entregas por barrio (barra con pista, porcentaje y "52 de 60") y "Equipo hoy" (inicial, acciones, "Activo ahora" en verde si actuó en los últimos 30 minutos y "Activo hoy" en azul).
  - Luego entregas por día y carga por técnico, y "Resumen por barrio": tabla con encabezados agrupados (Padrón, Cartera en mora, Entregas del período), ordenada por mora, con buscador y páginas de 8. Lo que no tiene dato va con "—", nunca en cero.
  - "Cartera y padrón" deja la banda del padrón solo con el corte (la actualización ya está arriba), sin accesos rápidos ni "Actividad del equipo". En la columna derecha, bajo "Atención requerida", va "En vivo": lo último que el equipo cerró, con filtros por área (Todo, Inspecciones, Entregas, Fichas) y su conteo; lo recién llegado se ilumina en azul claro y se apaga en 2,4 s. Cada fila abre su módulo.
  - Campana de Gerencia en el encabezado, junto a "Solo lectura": avisa los trabajos cerrados (inspección finalizada, lote cerrado, documento reentregado, punto del banco pasado a ficha o descartado, reporte técnico, recorrido completado), con insignia roja, sonido silenciable y un punto azul en lo nuevo. Al abrirla se marca como vista (salvo en una prueba de perfil). Gerencia no usa sockets: la campana y "En vivo" comparten una consulta cada 30 s, solo con la pestaña visible.
 mapa de actividad (ya existe "Mapa de operaciones"), alertas (ya existe "Atención requerida"), evolución de 12 meses (no hay serie) ni filtros globales por barrio y responsable.
  - Los meses se escriben con nombre ("octubre de 2026"), nunca "2026-10".
- "Consultas e informes" de Gerencia (desde 2026-10-12). Usa el lenguaje de análisis:
  - El tablero no repite el control de informes: lleva un enlace "Consultas e informes" junto al período.
  - A la izquierda va el índice de informes (Resumen ejecutivo, Cartera por barrio, Fichas clandestinas, Inspecciones, Entregas, Seguimiento GPS y Actividad del equipo), con nombre y una línea que dice qué trae. Bajo 1100px pasa a una fila de botones que se desliza.
  - Elegir un informe lo prepara solo; cada combinación de informe, mes y barrio se prepara una vez por visita. El botón de recargar vuelve a consultar.
  - Para que la pantalla no se alargue, el informe va en pestañas: "Resumen" (o "Fichas") con los gráficos, una pestaña por tabla de detalle con su cantidad y, en Fichas clandestinas, "Banco de clandestinos" aparte.
  - Gráficos: franja de cifras con lectura debajo, barras horizontales con escala y ancho de cifra compartidos, columnas por día o mes (puntero o flechas muestran la lectura arriba) y franja por etapa con los tonos de `etapas.js`. Capital en azul, intereses en ocre `#d59124`; dictamen del banco en rojo, gris y verde.
  - Tocar una barra abre el detalle filtrado por esa fila. El detalle se busca y se pagina de 12 en 12, con números de página.
  - Las tablas llevan cifras con separador de miles y estados en español; el PDF sigue saliendo de esas mismas tablas.
- Prueba de perfil (desde 2026-10-12):
  - El administrador la abre desde la acción "Probar como otro rol" (icono de ojo) del pie del menú lateral; no hay barra fija mientras no se prueba. En escritorio se abre a la derecha del menú, con la sombra de capa flotante. En el teléfono sale como hoja inferior. Cada perfil dice dónde empieza, y el botón nombra la acción: "Ver como Gerente General".
  - Durante la prueba, una barra ocre de 48px queda fija arriba: "Viendo como Gerente General · Solo lectura · Quedan 12 minutos" y el botón en tinta "Volver a administrador" ("Volver" en el teléfono). En los últimos 3 minutos el ocre se intensifica; al vencer la barra pasa a rojo claro.

- Aviso de versión nueva (desde 2026-10-12): toda cuenta con sesión revisa cada 5 minutos, y al volver a la pestaña, si `index.html` publica otro script de entrada. Si cambió, muestra "Hay una nueva actualización disponible", con "Más tarde" (lo pospone una hora) y "Actualizar" (recarga). Nunca recarga solo. En escritorio va abajo a la derecha con la sombra de capa; en el teléfono va arriba, para no tapar la barra de Entregas ni los controles de captura GPS.
- "Reclamos de entrega" (rediseñada el 2026-12-28 sobre un diseño del usuario; `ReclamosOficina.jsx`, hoja `reclamosOficina.css`, clases `rcm-*`, tokens `--rc-*`). Mesa de la oficina en `/reclamos`; la vista del técnico está en "Mi día y Reclamos en campo".
  - Color: rojo = atrasado (más de 3 días sin respuesta del técnico; lo que el técnico ya respondió nunca está atrasado), ocre = esperando, azul = respondido y por archivar, verde = archivado. Los días van por calendario de Honduras.
  - Arriba, título y un solo campo para registrar por clave, abonado o nombre: dice quién entregó o a quién le toca y abre la ventana de registro. En la prueba de perfil el mismo campo solo responde quién entrega.
  - Cuatro cifras planas: Atrasados sin respuesta, Entraron hoy, Archivados este mes y Días en promedio para resolver. Tocarlas lleva a su lista.
  - Tres vistas. Tablero: Sin técnico, Esperando al técnico, Por archivar y Archivados hoy, con tarjetas de borde fino. Lista: grupos con encabezado, casillas y "Abiertos por técnico" al lado. Archivo: por día, mes o año, con la solución y quién archivó. Quién registró cada reclamo sale siempre, con su fecha.
  - Ventana de tres pasos (qué reclamó, qué dijo el técnico, cómo se solucionó). Cada paso trae solo la acción que toca: asignar, recordar, devolver o archivar con una solución. Archivar ofrece "Deshacer".
  - Reportes: vista propia con periodo, contenido y resumen; imprime por la vista previa de siempre. Las fichas van sin firmas ni mapa.
  - "Días de espera" se quitó a pedido del usuario: no volver a ponerla.
- "Fallas del equipo" (desde 2026-10-13). Lo que técnicos y operadores intentaron guardar y no se pudo:
  - Se registra sola: el servidor anota toda acción que guarda algo y falla (404, 409, datos no válidos…) y cualquier error 500; el teléfono anota lo que ni siquiera salió por falta de señal y lo envía al volver la conexión. Nunca se guarda lo que la persona escribió, solo la acción ("Cerrar lote #41"), el motivo y cuántas veces pasó. No cuentan administración, Gerencia, la prueba de perfil ni la sesión (ingresar, contraseña).
  - El símbolo de las fallas es la "Gota rota" (`components/icons/GotaRota.jsx`): la gota de Aguas partida, con el trazo de los iconos de la app. Va en el encabezado, en el menú y en las fallas rechazadas (404, 409…); "sin conexión" y "error del servidor" conservan su icono para distinguirse.
  - En el encabezado de administración y Gerencia, junto a la campana, va ese icono propio solo cuando hay fallas sin revisar: rojo, quieto y con su contador (desde 2026-11-15; antes se veía tenue sin pendientes y se mecía). Al tocarlo muestra las últimas, con un punto por tipo (ocre sin conexión, rojo rechazada, vino error del servidor).
  - La pantalla (Gestión → Fallas del equipo) abre con una franja de cifras por tipo que sirve de filtro, "Sin revisar / Todas" y persona. Cada fila: icono del tipo, acción, persona, código legible ("409 · ya había cambiado"), mensaje y hace cuánto. Administración marca una o todas como revisadas; Gerencia solo consulta.
- Tablero de Apuntes (rediseño del 2026-10-13):
  - Encabezado con conteos vivos ("10 apuntes activos · 8 nuevos esta semana"), selector Tarjetas/Lista y botón "Atajos". "Todos / Fijados / Archivados" llevan su número. Debajo, filtros de un clic: un punto por color con su cantidad y una pastilla por categoría; "Quitar filtros" aparece solo con alguno activo. La categoría de una tarjeta también filtra al tocarla.
  - El color de un apunte es tinte del 7 % más el borde teñido de ese color; ya no lleva barra lateral. Al pasar el mouse, los controles flotan sobre la esquina y el título usa todo el ancho; en táctil siguen en su fila.
  - Con "Orden manual" hay Fijados y Otros apuntes. Ordenado por fecha, el resto se agrupa en Hoy, Ayer, Esta semana, Este mes y Anteriores (hora de Honduras). La fecha es relativa ("Hace 5 min", "Ayer") y muestra la completa al pasar el mouse. La búsqueda resalta las coincidencias aunque se escriba sin tilde.
  - Movimiento: al fijar, archivar, filtrar o reordenar, cada tarjeta se desliza desde donde estaba hasta su nuevo lugar (FLIP, 340 ms, curva de salida exponencial); las nuevas entran con un fundido corto, escalonado con tope. Con "reducir movimiento" no hay desplazamientos.
  - Teclado: N nuevo, / buscar, ? atajos; sobre una tarjeta, flechas para moverse, Enter abre, F fija, A archiva, D duplica, C copia y Supr elimina (con "Deshacer"). El foco sigue a la tarjeta al fijarla y pasa a la vecina al archivar o eliminar. En teléfono no se muestra el botón de atajos.
  - Con un filtro activo, el apunte nuevo toma ese color y esa categoría. La creación rápida sugiere las categorías existentes.
  - QA: `frontend/qa-apuntes.html` con datos en memoria (`?vista=lista`, `?orden=updated`, `?filtro=Entregas&nuevo=1`, `?oscuro=1`).
- "Generar documento" de Reportes GPS (rediseño 2026-10-19). Panel lateral de 500px (hoja inferior en el teléfono), sin numeración de pasos ni cajas por sección: secciones planas separadas por filetes, en el orden en que se decide.
  - "Tipo de documento" primero: cuatro filas con icono del sistema en un recuadro (técnico `map`, censo `users`, resumen `records`, regulador `auth`); la elegida va en azul claro con el recuadro en azul y el icono en blanco.
  - "Jornadas" (técnico y censo) y "Barrios": título con icono, la cifra elegida al lado y los enlaces a la derecha; casillas en dos columnas, lo no marcado queda tenue. Mientras cargan las jornadas todo dice "Cargando…", nunca "sin puntos".
  - "Opciones" con interruptores (mapa de cada barrio; claves compartidas y deuda en el resumen ligero) y "Salida" como control segmentado (PDF o Imprimir), solo cuando hay elección.
  - El encabezado del documento (título, subtítulo, descripción) va plegado al final y muestra el título actual.
  - Pie fijo: a la izquierda lo que sale ("98 puntos · 3 barrios" y la jornada), a la derecha "Vista previa" y la acción principal, que muestra el paso en curso al generar. No hay "Cancelar": cierran la X, Esc y el fondo.
  - QA: `frontend/qa-generar-documento.html?abrir=1` (datos simulados).
- Lotes FoxPro en el tablero (desde 2026-11-04). El backend compara el padrón activo con el lote anterior aplicado (`GET /claves/padron/lotes/comparacion`, `?anterior=` elige otro). Saca el lote anterior del detalle en MySQL si todavía lo guarda, y si no, de su copia en R2. Cada cuenta se reconoce por su abonado.
  - "Cuentas del padrón": las barras van a la escala del padrón, con el porcentaje al final de cada una. Una marca vertical en tinta señala dónde estaba el nivel en el lote anterior. A la derecha va el cambio: rojo si sube la mora y en tinta si baja o si es el total de cuentas (desde 2026-11-15 el tablero no usa verde). El eje 0–100 % va abajo y la leyenda nombra el lote anterior. La cartera lleva junto a su cifra "▲ L 4.1 M desde el lote anterior".
  - "Cambios desde el lote anterior" es un panel plano de dos columnas. La izquierda es el puente de la mora: mora anterior, luego cuentas nuevas, subió, bajó, pagaron todo y salieron, y al final la mora de este lote. Cada movimiento es una barra divergente desde un eje central, con lo que suma a la derecha en rojo y lo que resta a la izquierda en tinta. La derecha muestra los barrios donde más cambió la mora, con la misma barra. Debajo van cayeron en mora, cambiaron de servicio, de barrio e iguales.
  - Si llegó un lote más nuevo que todavía no se activa, una línea entre filetes lo avisa y lleva a Importación. La comparación se imprime con el documento del padrón.
  - QA: `frontend/qa-tablero-preview.html` (`?pendiente=1`, `?lotes=no`).
- "Barrios sin Aguas" (menú propio en Gestión, ruta `/barrios-sin-aguas`, desde 2026-11-04). Muestra los barrios del padrón de Alcaldía cuyas claves no coinciden con ninguna clave de Aguas. El backend los entrega en `GET /claves/alcaldia/barrios-sin-aguas` y las claves de cada barrio en `.../claves?barrio=`.
  - Arriba, cuatro columnas de criterio con su cifra: ninguna clave en Aguas, menos del 10 %, menos del 25 % y menos de la mitad. Debajo, una franja de cifras sin tarjetas.
  - "Dónde se concentran" pone una barra por barrio a la escala del más grande, en rojo lo que no está en Aguas y en azul claro `#a9c7ec` lo que sí.
  - La tabla se ordena por columna y tiene casillas para marcar. Con barrios marcados se imprimen solo ellos.
  - Cada barrio lleva el barrio de Aguas con el nombre más parecido, en ocre. Puede estar en Aguas con otras claves, como pasa con claves provisionales de un desarrollador, y conviene revisarlo antes de mandarlo a campo.
  - "Ver claves" abre la lista de claves del barrio: las que no tienen registro o todas. Se imprime o se guarda en PDF con el documento del padrón.
  - QA: `frontend/qa-barrios-sin-aguas.html`.

### Busqueda de clave

La busqueda debe sentirse como herramienta de campo:
- Campo de busqueda prominente.
- Resultado claro: existe/no existe, padron, coincidencias.
- Acciones directas: crear ficha, abrir ficha, generar reporte.
- Mostrar diferencias entre Aguas y Alcaldia de forma tabular.

### Mapa

El mapa debe priorizar ubicacion y reporte:
- El mapa es el elemento central.
- Paneles laterales o inferiores solo con controles necesarios.
- Estados de carga y puntos visibles.
- Reportes de campo deben seguir estilo institucional.

### Historial

La auditoria debe ser densa y sobria:
- Tablas/listas con filtros claros.
- Mostrar actor, accion, entidad y fecha.
- Evitar decoracion; la trazabilidad debe ser confiable.

### Usuarios y accesos (rediseño del 2026-12-11)

Una bandeja con la lista del equipo y, levantada encima, la hoja de la persona elegida. Vive en `components/users/` (`usuarios.css`, tokens `--us-*`, todo bajo `.us`). Es la única pantalla de administración con sombra de elevación: la lleva la hoja, nada más.

- Encabezado: título de 24px en azul profundo, una frase con las cifras y a la derecha Actualizar y la acción primaria de la pestaña ("Nuevo usuario" / "Autorizar chat"). Sin tarjetas de cifras, ilustración ni etiquetas encima del título.
- Pestañas Usuarios / Telegram en forma de lengüeta, del mismo color que la bandeja (`#e8eef5`, radio 16px). Telegram avisa en ocre cuántos chats esperan autorización.
- Lista de 340px sobre la bandeja, agrupada (En línea / Sin conexión; Esperan autorización / Autorizados / Sin acceso). Filas de 58px con iniciales en círculo blanco. La marca azul `#0b3f73` se desliza hasta la fila elegida (340 ms).
- Hoja blanca, radio 12px, sombra `0 18px 40px -18px rgba(11,47,89,.34)`. Su banda en el mismo azul profundo identifica a la persona; debajo, dos columnas 5/7: cuenta y baja a la izquierda, contraseña y accesos a la derecha. El cuerpo se desplaza por dentro, con una sombra en el borde cuando falta contenido; la página no se alarga.
- Las altas ocurren en la misma hoja y la banda escribe a la persona mientras se teclea. No hay ventanas emergentes.
- Eliminar (cuenta o chat) siempre es "Mantener para eliminar": blanco con texto rojo en reposo.
- Un fallo de carga conserva lo que había y ofrece Reintentar; nunca se muestra como lista vacía.
- Telegram: primero las consultas de la persona elegida y después la tabla de todo el equipo, con su fila en azul claro `#eaf2fd`.
- Cortes por el ancho de la pantalla (container query): 1080px la lista se angosta y el perfil baja bajo el correo; 940px la ficha pasa a una columna; 760px (teléfono) se ve la lista o la ficha, con "volver".

### Mi día y Reclamos en campo (desde 2026-12-11)

Pantallas de los técnicos (operador y validación de campo). "Mi día" (`modules/midia/`, tokens `--md-*`) es su portada; "Reclamos" es `ReclamosCampo.jsx` (`--rk-*`). Las dos son una sola hoja blanca (radio 14px, la sombra de la hoja de Usuarios) unida a la banda de agua.

- Banda de agua (`BandaAgua.jsx`): un depósito azul profundo (`#072a50` a `#0a3157`) con agua `#1a68ad`. El nivel es la parte de reclamos propios del ciclo ya respondidos, medido con una regla de nivel en el borde derecho (una raya por reclamo). Se mueve solo cuando la banda está a la vista, desde el último nivel visto (1.5 s); la ola corre 6 s y se detiene. Con movimiento reducido queda quieta. Sin reclamos en el ciclo, un poco de agua y sin regla. El brillo `#9fd0f7` de la superficie se apaga bajo el texto.
- La banda de Mi día saluda, dice en una frase por dónde empezar y da un solo botón blanco.
- Podio: cada lugar se toca y abre la tarjeta de tiempos (440px, hoja blanca). Por barrio, dos barras en la misma escala: azul = parte de su tiempo, verde = parte de sus facturas; la verde más larga significa que ahí rindió más. Sin tiempo confiable, "—". La oficina abre la misma tarjeta desde el Tablero y el Avance del mes, sin medalla si no ha terminado.
- Áreas en orden fijo: Reclamos, Entregas, Inspecciones, Clandestinos. La cantidad va en tinta; rojo (más de 3 días) y ocre solo para la espera ("hace 8 días", "Toca hoy"). Hasta tres casos por área, cada uno se abre de un toque. Las áreas sin pendientes se recogen en una línea.
- Lateral (288px): atajos, plan de la próxima jornada y "Hoy llevas". En el teléfono los atajos suben junto a la banda y, si falta el plan, su pregunta va antes de las casas por revisar; cada área lleva una franja `#edf3fa`.
- Primeros en terminar (`.md-podio`): franja verde pálida bajo la banda con los tres primeros técnicos que completaron sus barrios del ciclo (medalla oro, plata y bronce con su número). Si quien mira ya terminó, el título lo felicita y su fila dice "Tú". Sin nadie, no sale.
- Sin señal: franja ocre con la hora de lo último cargado; los atajos siguen disponibles.
- Reclamos en campo: los propios primero y los del equipo recogidos al final ("Ver los 2 del resto del equipo", con "Lo lleva …" arriba). El renglón empieza por los días en grande y se abre ahí mismo: detalle, Cómo llegar, respuestas de un toque y el cuadro de texto. Al enviar, la pantalla sube a la banda, el agua crece y se ofrece el siguiente.
- Detalle de una inspección (`.insd`, 2026-12-22): encabezado azul `#0b3f73` con titular, clave y el recorrido Asignada → En proceso → Finalizada; debajo, el encargo a todo el ancho en `#e6eff9`. La visita son tres pasos separados por filetes (Qué encontraste, Ubicación, ¿Hay que volver?); el círculo del paso se llena de verde al completarlo y de ocre si hay que volver. El texto, su corrección y "Guardado" van en una sola caja. La ubicación es un toque ("Marcar dónde estoy"); tipo y nota se abren aparte. Apoyo, estado, impresión e historial son renglones que se abren, a la derecha en computadora y al final en el teléfono. Pie fijo con "Finalizar inspección".
- En el teléfono el texto secundario es de 14.5px en `#3f5266`, la clave va en negrita sin partirse y los controles miden 44px o más.

## 6. Fichas catastrales

La ficha es el documento central del sistema. Debe parecer oficial, imprimible y muy cercana al flujo manual anterior, pero con mejor lectura.

Estructura recomendada:
- Encabezado institucional con logo y datos de Aguas de Choluteca.
- Titulo del documento en franja clara.
- Barra de metadatos: clave, estado, numero de ficha, fecha.
- Bloques tipo tabla para padrones, abonado, inmueble y servicios.
- Evidencia fotografica integrada en el bloque de servicios o evidencia.
- Firmas al final con lineas visibles.

Reglas visuales:
- Bordes finos, fondo blanco, encabezados de seccion en azul muy suave.
- No usar tarjetas flotantes dentro del documento.
- No usar sombras al imprimir.
- Texto compacto y legible.
- Campos vacios deben mostrar `--`, no dejar huecos ambiguos.

Impresion:
- Ocultar navegacion, botones y paneles no imprimibles.
- Mantener la ficha en una sola composicion limpia.
- Evitar saltos de pagina dentro de encabezado, metadatos, firmas y bloques pequenos.
- Usar colores con `print-color-adjust: exact` solo donde aporte claridad.

## 7. Avisos y reportes

Avisos:
- Deben conservar tono formal.
- Texto justificado cuando sea cuerpo de carta.
- Encabezado centrado e institucional.
- Firma clara y espacio suficiente.
- No convertir el aviso en tarjeta visual moderna.

Reportes:
- Deben ser sobrios, con tabla legible.
- Incluir fecha, filtros usados, totales y origen de datos.
- Acciones de imprimir/descargar deben estar fuera del area imprimible.

## 8. Estados y feedback

Estados recomendados:
- Cargando: skeleton o mensaje corto dentro del panel.
- Vacio: explicar que falta y dar accion directa.
- Error: mensaje claro, accion recuperable si existe.
- Exito: confirmacion breve y no invasiva.
- Pendiente: badge amarillo/oro suave.
- Validado/procesado: badge verde/teal.
- Clandestino/alerta: rojo sobrio o advertencia fuerte segun severidad.

Evitar:
- Alertas flotantes permanentes que tapen contenido.
- Mensajes largos en cada tarjeta.
- Estados que dependan solo del color.

## 9. Responsive

Desktop:
- Aprovechar dos columnas en fichas: listado/formulario y vista previa.
- Formularios en grids de 2 a 3 columnas si los labels caben bien.
- Tablas y reportes deben mantener densidad.

Tablet:
- Reducir a una o dos columnas.
- Acciones principales deben seguir visibles.

Movil:
- Una columna.
- Botones con altura tactil suficiente.
- Tabs compactas con texto corto.
- Evitar que claves catastrales, nombres largos o direcciones rompan el layout.
- La ficha puede apilar metadatos y campos, pero debe conservar orden documental.

## 10. Accesibilidad y legibilidad

- Contraste suficiente entre texto y fondo.
- Focus visible en inputs, botones y enlaces.
- Botones con texto comprensible.
- No depender solo de iconos para acciones criticas.
- Usar `overflow-wrap: anywhere` para claves, direcciones y nombres largos.
- Evitar texto que se superponga o se salga del contenedor.

## 11. Do's and don'ts

Hacer:
- Mantener consistencia con `frontend/src/styles.css`.
- Reusar variables existentes antes de crear nuevas.
- Preferir componentes simples y mantenibles.
- Separar visual de impresion con clases `no-print` y reglas `@media print`.
- Diseñar primero para flujo operativo real.
- En el Tablero, usar solo los tokens `--s-*` de `dashboardSala.css` y su escala de 13, 14, 16, 20 y 44 px.
- Mantener la barra superior igual en todas las pantallas: lo propio de cada módulo va en su página.

No hacer:
- No instalar una libreria UI grande sin necesidad.
- No convertir el sistema en landing page.
- No usar fondos con orbes, blobs, bokeh o decoracion abstracta.
- No meter tarjetas dentro de tarjetas.
- No cambiar todo el lenguaje visual por copiar una marca externa.
- No romper la similitud de ficha/aviso con los formatos de referencia.
- No llevar al Tablero tarjetas blancas, radios de 8–12px, sombras ni verde como "bueno".
- No usar Archivo fuera del Tablero ni volver a poner cifras de módulo, logo o animación de entrada en la barra superior.

### Textos y datos en pantalla (desde 2026-12-27)

Reglas tomadas de una revisión externa ([unslop-ui](https://github.com/felipebasurto/unslop-ui)); se adoptó solo lo que hacía falta.

- Sin rótulo pequeño encima del título, y sin subtítulo que repita lo que el título ya dice.
- No explicar lo que se ve ni dejar notas de diseño en pantalla ("Calles vectoriales, ruta ancha en azul…"). Un texto de ayuda dice qué pasa al tocar algo o qué se pierde.
- Un estado, un porcentaje o un "Sincronizado" sale de un dato real. Si no hay dato, no se muestra.
- Cada dato y cada acción, una vez por pantalla. Un solo botón principal por tarea; los demás, secundarios.
- Una lista recortada dice cuántas filas muestra y de cuántas ("Se muestran 20 de 34").
- Palabras de la oficina, no del sistema: nada de "cache", "data" o "API". Tildes siempre, también en los avisos.
- El botón dice lo que de verdad hace. Si el resultado depende del caso, la pregunta de confirmación lo explica.
- Sin franja lateral de color, degradado, sombra ni elevación al pasar el cursor como adorno. La franja vale si marca un estado (el lote elegido).
- Pesos de letra: 500 a 700. Sin mayúsculas sostenidas en rótulos.

Excepciones aprobadas por el usuario: el agua del ingreso, el menú líquido, las cifras que cuentan, el "·" entre datos y las hojas impresas, que siguen sus propios formatos.

## 12. Guia para agentes

Cuando se pida mejorar una pantalla:
1. Revisar el modulo actual y sus clases existentes.
2. Mantener la API y estructura de datos salvo que el pedido sea funcional.
3. Ajustar primero jerarquia, espaciado, estados y responsividad.
4. Validar con `npm run build` si cambia frontend.
5. Si la pantalla imprime, revisar reglas `@media print`.

Prompt interno sugerido:

> Mejora esta pantalla siguiendo `DESIGN.md`: sistema institucional de Aguas de Choluteca, operativo, claro, imprimible cuando aplique, sin estilo de landing page, usando la paleta azul existente y manteniendo los componentes simples.

### Pozos (desde 2026-10-20; Resumen y Análisis desde 2026-10-21)

- Situación legal (revisada 2026-11-04). Filtros por uso y por estado, columna en la lista y un panel a todo el ancho en el Resumen.
  - El panel lleva el canon anual estimado, una franja con los estados y su leyenda (cada estado filtra) y el uso del agua en barras. Tonos: verde al día, verde claro no requiere, ocre por vencer, ocre claro en trámite, rojo vencido, rojo oscuro sin permiso y gris por definir.
  - En la ficha, el estado va como etiqueta de color, la fecha en formato corto ("15 jun 2031") y el formulario plegado en tres grupos: uso del agua, permiso o licencia, y consumo. Solo administración edita.
  - El vencimiento vacío es la fecha del permiso + 10 años (art. 157); el escrito se guarda aparte del que rige.
  - Cada registro guarda el código y el nombre del pozo. Si el inventario se regenera y ya no coinciden, la ficha lo avisa en rojo y el estado queda por definir hasta guardarlo de nuevo.
  - La clave catastral consulta el padrón y marca en ocre a los usos productivos sin servicio de agua ("posible cliente").
- Informe legal horizontal `POZ-LEG`: cifras y tabla, primero los usos productivos sin permiso; cita el Reglamento y pide verificar con el área legal. El CSV incluye los datos legales.
- Extensión del mundo de la bandeja de Clandestinos/Fichas en su variante plana (`cl-module is-flat`). Sin concept roll ni clave de semilla, porque el mundo se hereda.
- Sin tarjetas. La pantalla tiene, en este orden:
  - encabezado con alcance y chips de filtro (colonia, calidad, dato que falta, búsqueda), estado "Al día", Actualizar y "Descargar": un menú con los cuatro informes en PDF y la tabla CSV, siempre de los pozos filtrados en el orden de la lista (en el teléfono, solo el icono y el menú como hoja al pie);
  - búsqueda con etiqueta y los filtros Colonia, Calidad (dentro / fuera del valor guía / sin medición) y "Le falta" (profundidad, nivel freático, diámetro, pH, TDS, temperatura, estado de uso, coordenada válida), más "Ver como": Resumen · Lista · Mapa · Análisis (Resumen al entrar). Bajo 1320 px la búsqueda va en su propia fila; en el teléfono la vista ocupa todo el ancho y sin iconos;
  - cinco pestañas en columnas iguales con su cifra y la marca azul deslizante: son las cifras de arriba y también filtran;
  - la vista elegida. Filtros y pestañas valen para las cuatro.
- Resumen compacto (desde 2026-10-22): cuatro paneles bajos en una franja (dos por fila bajo 1280 px; en el teléfono, tarjetas que se deslizan de lado con la siguiente asomada) y, debajo, la misma tabla de la Lista; tocar una colonia, un dato o un hallazgo filtra esa tabla sin cambiar de vista. "Uso y calidad" lleva las dos franjas. Las barras y franjas crecen al entrar y se reacomodan con transición de 450 ms al filtrar (sin movimiento con "reducir movimiento").
- Resumen y Análisis usan el lenguaje de análisis del tablero sin tarjetas: paneles en dos columnas separados por filetes (una columna bajo 900 px), título de 15 px y una nota que dice qué se toca.
  - Resumen: "Pozos por colonia" (barras horizontales en azul con escala y cifra compartidas, cinco colonias y "Otras"), "Estado de uso" (cifra en % y franja al 100 % con leyenda; no dona), "Datos levantados" (cuántos tienen cada dato, con pista) y "Para atender" (una fila por hallazgo con icono, cifra y flecha). Tocar una colonia filtra; tocar un dato o un hallazgo abre la Lista con ese filtro.
  - Análisis: arriba la franja de promedios de las mediciones; debajo, histogramas de pH y TDS con cortes fijos (teal dentro, rojo fuera del valor guía, cifra sobre cada columna), "pH contra TDS" (un punto por pozo con aro blanco de 2 px y el recuadro de la zona guía; tocar un punto abre la ficha) y "Calidad por colonia" (barra apilada con separación de 2 px).
  - Toda marca muestra su lectura en un globo tinta al pasar el puntero o con el foco.
- Paleta de los gráficos (validada con el script de dataviz; teal y gris llevan siempre leyenda o rótulo): azul `#1465d9` una sola serie, teal `#18a689` dentro del valor guía, rojo `#c92a3a` fuera, gris `#a3b1c0` sin medición o sin dato, ocre `#d59124` fuera de uso. Los mismos tonos pintan los puntos del mapa (por calidad) y su leyenda.
- La lista lleva la columna Calidad después de Uso, con la etiqueta del sistema (verde dentro, roja fuera, gris sin medición) y se puede ordenar.
- La ficha se abre en el cajón del sistema (`cl-drawer`). Arriba dice la calidad del pozo y, si falta algo, una franja ocre "Falta levantar: …". pH y TDS llevan una escala con la banda del valor guía y una marca en la medición (roja si queda fuera).
- Las mediciones llevan decimales fijos por columna, con los puntos alineados. Un vacío se muestra como "—". El rojo se usa solo para pH fuera de 6.5–8.5 y TDS por encima de 1 g/L.
- No salta:
  - el alto se congela y se suelta (`alturaSuave`) al cambiar de pestaña, colonia, calidad, dato que falta, página, orden o vista, y tiene un piso mientras se busca;
  - el refresco automático (cada 60 s y al volver a la pestaña) es silencioso: barra de 2 px. Un fallo se avisa en el indicador "Al día / Sin conexión", nunca con un aviso que empuje la tabla.
- En teléfono, Pozo queda fijo a la izquierda y se ven Prof., Nivel, pH, TDS y Temp.; el resto está en la ficha. Una sombra en el borde derecho indica que hay más columnas.
- Lectura química (desde 2026-10-21): en la ficha, cada medición es un botón con borde fino; la elegida lleva borde azul y abre debajo un panel (no un modal, porque la ficha ya es una capa). El panel muestra:
  - el valor grande en el tono de su veredicto: teal dentro, rojo fuera, ocre atención y gris referencia o no detectado;
  - qué mide y una escala con bandas con significado ("Recomendado", "Sabor bueno (OMS)", "Agua dulce"), referencias ("Máximo norma", "Agua de mar") y la marca del valor; la conductividad y la salinidad van en escala logarítmica;
  - el resumen, la regla de la norma o de la OMS con su icono, los avisos del dato en ocre claro y un pie con los límites de la medición.
  - En el pH, además, "Cómo está el carbono disuelto a este pH": franja y curvas de CO₂ (naranja `#e0702a`), bicarbonato (azul) y carbonato (teal `#12a08a`), validadas con el script de dataviz y rotuladas sobre la curva, con un control para probar otro pH y volver al medido. Son proporciones calculadas del pH, no concentraciones.
  - Una medición con un dato dudoso lleva un icono de aviso junto a su nombre.
- Informes en PDF (`modules/pozos/pozosPdf.js`, desde 2026-10-21). Identidad propia de hoja técnica, distinta de los informes institucionales de campo:
  - encabezado con el logo, el sello "AGUAS DE CHOLUTECA · RED DE POZOS" en teal `#0e5e6f`, el título (se achica si no cabe) y a la derecha el bloque del código del documento (POZ-INV, POZ-FIC, POZ-CAL, POZ-LEV); debajo, doble filete teal ("nivel de agua"). Las hojas siguientes llevan el encabezado compacto;
  - al pie de cada hoja, un cajetín como en un plano: fuente y valor guía de la norma a la izquierda; Documento, Generado y "Hoja X de Y" a la derecha;
  - cifras grandes separadas por filetes, subtítulos en teal, tablas con cabecera teal y celdas de pH/TDS fuera del valor guía en rojo sobre rosa tenue; los mismos colores de calidad de la pantalla; Helvetica, como el resto de los PDF;
  - Inventario (horizontal): cifras, pozos por colonia, uso y calidad en franjas, mapa general por calidad y la tabla de todos los pozos.
  - Fichas (vertical, una hoja por pozo; también "Ficha PDF" en el cajón): sellos de estado, Pozo y bomba, Ubicación, su mapa, pH y TDS con escala y banda del valor guía, las demás mediciones, "Falta levantar" en ocre claro, observaciones y renglones de verificación en campo.
  - Calidad (vertical): cifras, recuadro de la norma, histogramas de pH y TDS, mapa de los medidos y la tabla, primero los que están fuera.
  - Levantamiento (vertical): una hoja por colonia para repartir en campo, con mapa de etiquetas por código y una casilla vacía por dato que falta ("sí" si ya está), notas de campo y firma del técnico.


### Consultas del padrón: "Negocios y categorías" (desde 2026-11-10)

- Columna izquierda plana (288 px, filete a la derecha, sin tarjeta): "Categorías" con botones de 8 px de radio agrupados por Comercios, Salud, Educación y Vivienda; la elegida va en azul lleno. Debajo, palabras clave y "Generar listado".
- A la derecha manda el listado: título de 21 px en azul profundo, Imprimir y Guardar PDF como acciones primarias, y un enlace para cambiar título y descripción del documento.
- Rango de saldo como franja entre filetes: "Saldo", pista de 4 px con dos puntas, Desde y Hasta, y atajos. El atajo activo va en azul claro, no lleno.
- Resumen en una frase ("90 de 140 abonados en 6 barrios · Saldo L … · Tarifa mensual L …") con la primera cifra a 24 px; no se usan fichas de cifras ni etiquetas numeradas.
- Orden "Por clave" / "Mayor saldo" con el control segmentado del módulo. El índice de barrios aparece solo desde 9 barrios.
- Teléfono: controles de 40 px o más, atajos en una fila deslizable, sin las columnas # y Tarifa, y Saldo fija a la derecha.

### Cobranza (desde 2026-12-21)

- Sin el encabezado de Consultas: pestañas a la izquierda (la activa en `#0c3f69`) y "Actualizar" a la derecha, con la fecha en su `title`.
- Resumen: tarjeta azul "Por cobrar" (`#082740 → #0c3f69 → #125c97`, cifra de hasta 58px con centavos pequeños y banda capital `#6bb5ff` / intereses `#ffc45f`) y tarjeta verde "Abonaron" (`#075447 → #0b7663`) con Impresas y Sin marcar. Debajo, en un solo renglón y con las mismas columnas (1.75 / 1): tres avisos en tono suave (azul sin imprimir, verde impresas en el lote, ámbar por corregir) y "Seguimiento de impresas". Luego tres listas de seis con barra de 5px sobre fondo `#e8eff6` y un dato gris junto al nombre ("Al día", número de cuentas; se oculta en el teléfono); el control de filas va al final. Mientras carga, un esqueleto con el mismo acomodo. Todo abre su lista filtrada.
- Listas: franja azul de cuatro cifras, la primera más grande; las que se tocan filtran y la elegida va en `#0b7663`. Una fila de herramientas, una línea para elegir y la tabla con el total arriba y una columna destacada (azul para saldo, verde para abono o cambio).
- Teléfono: tarjetas en una columna y cada cuenta en renglones, con la cifra de la lista a la derecha.
- Hojas: carta vertical, tinta `#12232f`, gris `#4b5d6c` y líneas finas; sin fondos ni recuadros. Título, periodo y fecha; una línea de cifras; una cuenta por renglón con una raya más marcada cada cinco; el total al final. Un nombre largo baja de renglón, un barrio largo se recorta y la clave nunca se recorta. "Informe de abono" va de a tres por hoja con línea de corte.

### Ficha rápida, Planos › Por técnico y Pasar barrios (desde 2026-12-03)

- Mundo plano de la bandeja de Fichas: Plus Jakarta Sans, radio 6px, filetes `#dfe5ec`, tinta `#16283b`, sombra de capa `0 12px 32px rgba(22,40,59,.16)`, fondo de capa `rgba(22,40,59,.42)` sin desenfoque, primario `#1465d9` plano.
- Ficha rápida › Revisión: franja de despacho fija (barra de 6px con segmentos separados 2px y grupos que filtran, con cifra tabular y cuadrito de color). Tonos: clandestino `#b8323e`, sin determinar `#986211`, en Aguas `#8a96a3`, ya tiene ficha `#1465d9`, aviso ya impreso `#7fa8e6`, fuera `#c9d3dd`. Plazo vencido en rojo, por vencer en ocre.
- Por técnico: minibarra de 4px por técnico y franja de ruta proporcional a las claves (fondo al 13 % del tono y filete inferior de 4px). Mapa actualizado teal `#18a689`, plano base azul `#1465d9`, sin plano ocre `#d59124`; siempre con leyenda.
- Pasar barrios: dos columnas con encabezado de filete tinta; los barrios recibidos se marcan en azul claro `#f2f7fe` con "Recibe".

## Buscar clave (administración, técnicos y Gerencia, 2026-12-29)

La clave es una dirección: lo que se escribe mueve la ciudad. Con el barrio se ve el barrio, con la manzana se acerca a ella y con el lote ese lote se enciende. Estilos en `modules/lookup/buscador/buscador.css`, todo bajo `.bq`; el dibujo, en `ciudadClaves.js`.

- La clave escrita es el título: Figtree 600, 76 px (66 hasta 1440 px de ancho, 52 hasta 1360, 40 en columna), guiones en gris azulado, sin caja y con un filete azul debajo. Bajo el filete, qué significa cada parte (barrio, manzana, lote).
- Lotes: azul, más alto si debe más; blanco, al día; amarillo con borde punteado, sin cuenta en Aguas; azul intenso, el elegido, con un rótulo de nombre y saldo. Siempre con leyenda.
- Panel blanco a la derecha (radio 6): nombre, clave, abonado e identidad con copiar; Aguas y Alcaldía lado a lado en una tabla, con lo distinto en ocre; después, lo demás que tiene la Alcaldía.
- "La hoja": bandeja abajo a la izquierda con una carta en miniatura que se llena; sus fichas se pueden quitar o reordenar.
- Teclado: ↑ ↓ recorren, Enter abre o agrega a la hoja, Escape vuelve.
- Hasta 1160 px todo va en una columna: clave, dibujo, panel; la bandeja queda fija abajo, a partir del menú lateral.
- Con `prefers-reduced-motion` la cámara salta sin recorrido.

## Buscar clave (marco de consulta)

Comercialización y el supervisor de entregas. Una sola hoja de cuenta que se lee de arriba abajo: quién, cuánto debe, si se le entregó la factura del ciclo. Estilos en `modules/lookup/buscarCuenta.css`, todo bajo `.bc`.

- Barra (`SaludoBarra.jsx`, Comercialización y Reclamos, 2026-12-30): saludo según la hora de Honduras con el primer nombre (17 px, 600; 15 px en el teléfono) y el perfil debajo en 13 px gris. El nombre no se repite a la derecha: ahí quedan solo los iconos. Al entrar sube 5 px mientras aparece (0.42 s, el perfil 0.1 s después) y se repite solo si cambia el saludo; con movimiento reducido no se anima.
- Letra: Figtree en el perfil Comercialización (`.cc.is-comercial` y la ventana de Constancias), pesos 400–600; Geist en el perfil Reclamos. Tinta `#102f4d`, fondo `#f6f9fc`. Hoja blanca, filete `#dce6ee`, radio 14, sombra suave con desplazamiento. Sin encabezados pintados ni tarjetas dentro de la hoja.
- Saldo: "L" (26 px), entero (62 px, 700) y centavos (28 px) en cifras tabulares, azul hondo `#0b3f73`; al día o a favor en verde `#0f7a63`. Barra capital (`#115db3`) / intereses (`#c07c13`) de 10 px y desglose con %.
- Sello "Tercera edad" (2026-12-28, pedido del usuario): timbre de tinta azul `#115db3` con doble borde, girado −4° y con la tinta gastada, en la esquina derecha del saldo a la altura de "Saldo total". No mueve ni toca el monto. Es la única palabra en mayúsculas de la pantalla, porque imita un timbre. En la lista de coincidencias va como texto azul; al pie, de qué fecha es la lista. Solo Comercialización.
- Factura del ciclo: panel derecho de la hoja a toda la altura (debajo en pantallas angostas), fondo tenue según el estado: verde entregada, rojo no entregada, azul en reparto, gris sin repartir u otro departamento. Cada estado tiene su icono propio (nunca uno que parezca "cargando").
- Alcaldía: franja compacta debajo de la hoja; dentro de la hoja si la clave no tiene cuenta en Aguas, con el saldo municipal en grande.
- Varias coincidencias: lista a la izquierda (arriba en el teléfono), la elegida en `#e6f0fd`; pista con teclas `kbd`.
- Teléfono: saldo y factura antes que los botones.
- Movimiento: la barra crece y el monto aparece (≈0.3–0.5 s, salida exponencial), solo sin `prefers-reduced-motion`. Mientras llega otra búsqueda lo anterior queda al 50 % y una línea de 2 px corre bajo el buscador si tarda más de 160 ms.
- Buscador centrado, columna de 680 px, igual con o sin resultado (no salta al escribir): el sello en una sola línea (`SelloLineal.jsx`: puente, gota y río, sin letras; 84 px, 68 en el teléfono, azul `#115db3`) hace de título y debajo va una barra redonda de 60 px, blanca, con filete `#cddbe8` que pasa a azul al enfocar. Sin botón "Buscar": el resultado sale al escribir y Enter también busca. El `h1` queda solo para lectores de pantalla.
- Primera vista: "Búsquedas recientes" es una lista de filetes (clave, nombre, flecha al pasar), sin tarjetas, con "Limpiar" a la derecha. Debajo, el minitutorial "Imprime dos abonados en una hoja": tres pasos con una hoja carta que se va llenando.
- Naranja `#f0701a` = velocidad, y solo eso: un tramo que aparece en el aro del sello al buscar, da una vuelta (1 s) y se va, o sigue girando mientras se espera; en reposo el sello es todo azul. También la línea de espera de la barra y el tiempo de respuesta ("0.04 s", "al instante") dentro de la barra, con texto `#a8480a`. No confundir con el ocre `#c07c13` de los intereses.
- Al entrar, el sello se dibuja (1 s); después el río y la gota se mecen despacio. Sin movimiento con `prefers-reduced-motion`.
- De fondo, el mismo sello grande y quieto, azul al 10 %, fijo debajo del buscador y siempre completo.
- El sello de líneas es solo de esta pantalla: la barra y los documentos llevan el logo oficial.
- Textos en tuteo, como el resto de la app.

### Constancias (2026-12-22)

En el marco de consulta, junto a Buscar clave y con sus mismos colores. Datos a la izquierda (clave de 22 px primero) y a la derecha la hoja carta tal como se imprime, con medidas en `cqw`; debajo de 1100 px la hoja va después de los datos. La hoja impresa imita la de Word: Times, texto justificado a doble espacio, sello recortado en círculo. Verde: sin servicios ni saldo; ocre: la clave no está en ningún padrón; rojo: tiene cuenta, y hay que marcar "Ya lo revisé" para extenderla. "Sí posee agua" (2026-12-30) se lee al revés: verde si hay una cuenta con agua activa en la clave y rojo si no la hay.

Los abonados van en una sola caja (2026-12-25): la conclusión arriba, en color; debajo, renglones blancos separados por un filete, con el número a la izquierda, titular y clave al centro, saldo a la derecha (rojo si debe) y los servicios con su icono. Nunca en frases corridas. Al buscar por número, la misma ficha sale con borde azul y se toca entera. Los botones van encima de la hoja y esa columna queda fija al bajar; el ancho de la hoja sale del alto de la ventana (460 a 580 px) para que quepa entera. Bajo 1100 px, los botones van después de los datos y la hoja al final. Un botón apagado dice qué falta.

De lo ya extendido se ve solo la última, en una franja blanca de 62 px bajo el título, con "Buscar" al final tras un filete. La ventana de búsqueda tiene alto fijo (nada salta al escribir ni al pasar de página), un buscador, el calendario y el orden; los renglones van con la fecha primero y sin tarjetas. Eliminar es gris hasta pasar el cursor y pregunta en el mismo renglón: "Sí, eliminar" en rojo y "No".

## Ingreso líquido (2026-12-21)

El puente es el protagonista: colgante, dibujado plano en blanco sobre cielo azul, con sol, cerros y río; sus torres quedan siempre por debajo de la marca. La marca, con degradado `#fff` a `#86dafb` en las siglas, va en el cielo (arriba a la izquierda; centrada en el teléfono). El formulario no lleva caja: es un panel blanco `#fbfdfe` con el filo líquido, campos de una sola línea que el agua recorre al enfocar y un botón liso `#053e66` que se llena mientras se consulta. El agua queda baja y sube con cada dato escrito. Tinta `#062c44`, agua `#0a7cbd`.

Contraseña temporal (2026-12-29): usa la misma escena, con la marca ya quieta. Título "Crea tu contraseña", dos campos con el ojo de mostrar y tres reglas que se marcan en verde `#1c8a62` al cumplirse; el agua sube con ellas. "Cerrar sesión" va debajo como enlace. Desde el menú de la cuenta, "Cambiar contraseña" es un diálogo blanco de 440px con las mismas piezas (`app/ingreso/CampoClave.jsx`).

### Reclamos de Comercialización (2026-12-29)

Mismo sello, buscador redondo y hoja de Buscar clave (`.bc.rcc`). Sin búsqueda: pestañas Sin cerrar / Cerrados / Todos y un renglón de filete por reclamo, que se abre ahí mismo. Con una cuenta: a la izquierda se anota (Factura o Servicio, motivos en casillas de 46 px, y al lado de Guardar a quién le llega); a la derecha, "Sus reclamos". Estado con punto y palabra: ocre sin atender, azul en curso, verde cerrado. El rayito naranja marca lo que tardó la búsqueda y, en la franja verde, lo que tardó en guardar. Debajo de 1100 px, "Sus reclamos" va después del formulario.

### Reclamos de servicio (2026-12-22, rediseñada el 2026-12-28)

- Usa las piezas de Reclamos de entrega (`rcm-*`: encabezado, vistas, ventanas, aviso con "Deshacer") y suma `servicios.css` (`sv-*`). Letra grande y pocos botones: la encargada usa poco la computadora.
- Cada problema tiene su color y su icono (`--t` por `data-tipo`), iguales en las cifras, la lista y las ventanas. El rojo queda solo para más de 7 días esperando.
- Encabezado: una frase con cuántos problemas, personas y barrios; "N llevan más de 7 días" es el enlace a Atrasados. A la derecha, el campo para registrar y "Solo sé el barrio".
- Siete cifras, una por problema; tocar una filtra. En Resueltos dicen cuánto tarda cada uno.
- Por barrio: un renglón por barrio con pastillas "35 sin agua", los días del más antiguo y "Resolver" (cierra un problema de todo el barrio de una vez). Tocar el nombre o una pastilla muestra a las personas debajo, un renglón cada una con todos sus problemas. Resueltos va igual, por barrio; Atrasados y la búsqueda son listas de personas.
- Ventana de una persona: sus problemas con casilla, "¿Cómo se solucionó?" (Volvió el servicio, Se reparó, No procedía) y "Cerrar también los otros N del barrio". Se cierra uno sin cerrar los demás: arriba dice "Falta 1 de 3".
- Todo cierre ofrece "Deshacer" unos segundos. El aviso de un reclamo no sale en la ventana de otro.
- Marcar varios problemas en una llamada, la hoja impresa con su recorrido, la casilla para imprimir y la barra azul de elegidos siguen igual. Lo que no se puede usar en la prueba de perfil se muestra apagado y se explica.
- La lista va por páginas (8 barrios u 8 personas), nunca "Ver más"; el índice sale solo si hay más de una. Lo que se actualiza solo no mueve la pantalla ni muestra carga.
- Fecha: botón "Calendario" con icono, nunca una lista desplegable. Dentro, el mes con casillas de 44 px, el número azul de reclamos por día, hoy con borde azul y los accesos Hoy, Ayer, todo el mes, todo el año y Todas las fechas. Con fecha puesta, flechas para pasar al periodo vecino y × para quitarla. Vale también para Reclamos de entrega.

## Hojas impresas por departamento (2026-12-24)

- Cinco estilos, para saber de dónde viene una hoja sin leerla. Cambian el color, el dibujo del encabezado, la letra del título y la altura de la pestaña en el borde derecho; lo demás es igual.
  - Administración: azul, puente, Figtree.
  - Comercialización: verde agua, olas a todo el ancho, Nunito.
  - Reclamos: naranja, gota con ondas, Barlow Semi Condensed.
  - Gerencia: morado, tanques, Source Serif 4.
  - Trabajo de campo: verde, terreno con regla arriba, Barlow Condensed.
- Texto y tablas en Source Sans 3. Tablas con filetes, sin fondos ni tarjetas; cifras en una línea; las claves nunca se parten.
- Pie de una línea: empresa, departamento, fecha de impresión y número de hoja.
- Firma solo en ficha técnica, aviso y constancia: línea, nombre y cargo.
- Pantalla Sistema › Impresión (2026-12-25): una superficie blanca con tres columnas separadas por filetes: qué se cambia (212 px), opciones (320 px) y la hoja sobre `#f3f6f9`. Toda opción va igual: rótulo, control de 40 px a todo el ancho y ayuda. Un solo botón azul, "Guardar cambios"; lo secundario son enlaces. Bajo 1040 px de contenedor las partes pasan a una fila arriba; bajo 720 px todo va en una columna.
- "Confidencial" es una pestaña con candado bajo la del departamento, no un sello encima del texto. Nunca en Comercialización.
- Logo de la empresa como marca de agua en Comercialización y Reclamos.
