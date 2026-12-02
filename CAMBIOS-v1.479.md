# v1.479 — Un solo Lookahead 4D (con todo lo del «variable»), tablas al día y exportación en HTML, PDF y tablero

Cambia el **visor** y el **servidor**. **Va sobre la v1.478.**

- Archivos nuevos del visor: `public/js/exporta-anin.js`, `public/js/protocolo-formatos.js`, `public/css/cde-modulos.css`.
- Archivos que cambian de fondo: `lookahead-servidor.js` (raíz, junto a `server.js`), `server.js`, `public/js/lookahead.js`, `public/js/tablas-plan.js`, `public/js/tablas-plan-calculo.js`, `public/js/conformidad.js`, `public/conformidad.html`, `public/css/conformidad.css`, `public/index.html`.
- **`lookahead-servidor.js` y `public/js/protocolo-formatos.js` van juntos** (el primero carga el segundo): si falta alguno, el visor abre pero el Lookahead no guarda nada.
- Sube los archivos, espera el despliegue y recarga con Ctrl+F5 (token de caché 545). Las demás páginas y archivos .js solo cambian el token.

## 1. Un solo módulo «Lookahead 4D»
En el CDE hay dos módulos (Lookahead 4D y Lookahead 4D variable). En el visor queda **uno**, el «Lookahead 4D» de siempre, con todo el contenido del variable (CDE v0.36.24). No hay un segundo botón ni una segunda configuración: lo que ya estaba guardado en cada proyecto (parámetros, fechas reales, protocolos, conformidades, fotos) se sigue leyendo.

**Dónde:** barra de módulos → «Lookahead 4D» (doble clic). Interfaz nueva: engranaje → «Componentes a usar» → *Análisis desde modelos*.

Ahora son **diez pestañas**:

| Pestaña | Qué trae de nuevo |
|---|---|
| 1 · Modelos | igual |
| **2 · Matriz** (nueva) | relaciona lo planificado con lo real aunque los correlativos no coincidan: «Por coincidencia de fecha», «Por correlativo» o «Sin matriz»; compara las dos relaciones, lista los patrones del modelo y exporta a Excel |
| 3 · Estructura | cada campo admite varios parámetros («＋ Otro»), emparejado automático por el número final o **manual, juego por juego**, máscara de fecha por parámetro (dd/mm/aa o aa/mm/dd) |
| 4 · Cronograma, 5 · Lookahead, 6 · Metrado | separados en «Sólo planificado», «Sólo real» y «Planificado con real»; filtros «Partidas» (con código y nombre, sin código…) y «Buscar partida»; estado **Proyectado** para lo que solo tiene línea base; semanas hacia atrás; el Metrado suma la columna «Diferencia» |
| 7 · Sectores | igual |
| 8 · Alertas | suma el cuadre contra los módulos y las alertas de equipos con certificado vencido |
| 9 · Seguimiento | curva por tipo de fechas |
| **10 · Protocolos** (nueva) | log de protocolos (estado, resultado, firmas), Excel del log, dossier para imprimir, y la tabla de **equipos y certificados de calibración** |

Abajo, dos líneas de tiempo («Avance» y «Pendiente»), cada una con su video MP4.

**Página del protocolo** (`conformidad.html`, también en celular): además de la conformidad, ahora tiene el **registro de calidad** (18 formatos: listas de verificación y tablas de medición con su tolerancia; el resultado CONFORME / NO CONFORME lo calcula el servidor) y las **firmas por rol** en orden: subcontratista (opcional), contratista, supervisión, ANIN. Cambiar el registro borra las firmas.

**Ajuste propio del visor:** como el registro y las firmas se llenan en otra pestaña, al volver a la ventana del visor o reabrir el módulo se traen los protocolos como están en el proyecto.

**No están** (son de otros módulos del CDE que el visor no tiene): «Crear comunicación» y «Crear alerta temprana» desde una alerta, y «Enviar a Planificación» desde el Cronograma.

## 2. Tablas de planificación (CDE v0.36.24)
- Hasta **8 parámetros de pestañas** por tabla (antes 3).
- Un campo puede **juntar varios parámetros**; con «cada valor» (parámetros repetidos: «Partida», «Partida 02»…) el elemento entra en la fila de cada una de sus partidas, y los subtotales y el total lo cuentan una sola vez.
- La «Longitud total de barra» del acero de refuerzo se suma como longitud.

## 3. Exportar en HTML, PDF y tablero (nuevo, con el formato institucional del Excel)
Todo lleva la cabecera institucional: logotipo, «Autoridad Nacional de Infraestructura», título, proyecto, modelo, fecha y filtros.

**Tablas de planificación** — en la tabla abierta, arriba a la derecha, junto a «CSV» y «Excel»:
- **HTML:** la tabla con todos sus niveles hasta el elemento (hasta 20,000 elementos; con más, solo las filas ya abiertas).
- **PDF:** todos los niveles; el detalle por elemento solo de las filas abiertas en pantalla.
- **Dashboard:** un gráfico por cada nivel de la tabla (y por modelo, categoría, familia si varían), cifras y tabla. «Medir por» cambia entre elementos, área, volumen, longitud y las columnas numéricas de la tabla.

**Lookahead 4D** — en la barra de arriba, junto a «Excel»:
- **HTML** y **PDF:** exportan **la pestaña que se está viendo** (Cronograma, Lookahead, Metrado, Sectores, Seguimiento; también sirve en Modelos, Matriz, Alertas y Protocolos), con sus filtros. Sale lo que se ve: semanas, sectores, estados en color, barras del cronograma con la línea de corte, cifras y curva del seguimiento.
- **Dashboard:** tablero de partidas con todas las actividades con fechas del modelo: partidas, actividades, elementos, avance programado y real al corte, elementos por estado, curva acumulada, avance por sector, por semana y por partida, tipo de fechas, ruta crítica, y la tabla (se reagrupa por partida, sector, semana, estado, protocolo, NOD o modelo).

**Qué se puede hacer con el HTML:** buscar, filtrar por cada columna, abrir y cerrar niveles o semanas, ordenar (en las tablas sin niveles), ocultar columnas, editar celdas, bajar a CSV e imprimir. Es un solo archivo que abre en cualquier navegador, sin conexión.

**Qué se puede hacer con el tablero:** pulsar una barra o una fila filtra todo lo demás (se suman filtros de varios gráficos); cada gráfico se agranda; la curva muestra el avance de cada semana al pasar el cursor; «Guardar HTML» lo baja como archivo y «Imprimir o guardar PDF» lo imprime. Se abre en otra pestaña del navegador; si el navegador bloquea la ventana, se descarga.

## Pruebas
`node verifica-v1.383.js` incluye `pruebas-v479.js` (57 comprobaciones: código, servidor, cálculo y un recorrido completo en el navegador con un modelo de prueba, incluidos los archivos exportados, que se abren y se manipulan). `pruebas-v478.js` conserva sus comprobaciones de código y servidor; su recorrido en el navegador pasó a la v479.

**No probado:** con un modelo real de ANIN ni en el despliegue de Render; la impresión del HTML y de los tableros desde el navegador (solo se revisó en pantalla); el PDF con tablas de miles de filas (está limitado a 6,000 filas por tabla); la edición de la tabla con «＋ Otro» y «cada valor» desde la pantalla de tablas (se probó el cálculo, y que la batería de tablas de la v1.477 pasa con la pantalla nueva); el emparejado manual «juego por juego», el dossier y el Excel del log y de la matriz (vienen tal cual del CDE).
