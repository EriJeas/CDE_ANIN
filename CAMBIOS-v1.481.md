# v1.481 — Tablas de planificación: resumen gráfico en el HTML, enlazado con la tabla, y porcentaje en cada barra

Cambia solo el **visor**. **Va sobre la v1.480.**

- Archivos que cambian de fondo: `public/js/tablas-plan.js`, `public/js/exporta-anin.js`.
- Lo demás solo cambia el token. Sube los archivos, espera el despliegue y recarga con Ctrl+F5 (token de caché 547).

## 1. El HTML de la tabla abre con un «Resumen gráfico»
**Dónde:** Tablas de planificación → abre una tabla → botón **HTML**. En el archivo, antes de la tabla, sale el resumen.

Lleva lo mismo que el Dashboard de la tabla (sale de la misma función, así los dos dicen lo mismo):
- Las **cifras**: Elementos, valores distintos del primer nivel, y los totales de Área, Perímetro, Volumen, Longitud y de las columnas numéricas (hasta cuatro).
- **Por Modelo** y **Por Categoría** (cada uno solo si hay más de un valor).
- El gráfico del **primer parámetro de la tabla**: su primera pestaña o, si no tiene pestañas, su primer nivel que sea un parámetro (en la tabla de metrados, el código de partida). Va a todo lo ancho.
- «Medir por» cambia los gráficos de elementos a área, volumen, longitud o una columna numérica.

## 2. Gráficos y tabla, enlazados en los dos sentidos
- **Pulsar una barra** filtra las cifras, los otros gráficos **y la tabla**: quedan solo las filas que tienen elementos de ese valor, se recalculan Elementos, las medidas que se suman, las cantidades numéricas y el total, y al abrir una fila solo salen los elementos que corresponden. Se suman filtros de varios gráficos; «Quitar filtros» devuelve todo.
- **Pulsar una fila de la tabla** filtra por ella las cifras y los gráficos (la fila queda marcada; pulsarla otra vez lo quita). Se combina con los filtros de los gráficos.
- Cada gráfico se agranda con ⤢ (Esc lo reduce).
- El buscador y los filtros de columna de la tabla siguen siendo de la tabla: buscan texto en sus filas y elementos, y no mueven los gráficos.
- Al filtrar por un gráfico no se recalculan las columnas de texto (Modelo, Familia, Tipo, ID) ni el Diámetro de las filas: siguen mostrando lo de la fila completa.

## 3. Porcentaje en todos los gráficos
En el Dashboard de las tablas, en el tablero de partidas del Lookahead y en el resumen del HTML:
- Cada barra dice su valor y **su % del total del gráfico**, con un decimal. El subtítulo dice cuál es ese total. Al filtrar, los % se recalculan sobre lo filtrado. Por redondeo, la suma puede dar entre 99.5 y 100.5 %.
- En los gráficos con avance (tablero de partidas) va además «avance N %» (ejecutado sobre el total de la barra).
- Los rótulos largos pasan a dos líneas en vez de cortarse (los nombres de modelo se cortaban justo donde se diferencian).

## 4. Corrección: cerrar Tablas o Lookahead devuelve el modelo como estaba
Al pulsar una fila, estos módulos aíslan sus elementos en el modelo. Al cerrar el módulo, eso se quedaba puesto. Ahora al cerrarlo vuelve el modelo entero y mandan otra vez los filtros del visor.

Se revisó además, por un reporte del 02/12/2026 sobre el federado: el código de filtros, aislar, encuadrar y cargar modelos (`app.js` y los demás) es idéntico al de la v1.475, anterior a los módulos traídos del CDE, salvo el token de caché; y ninguna función de los archivos nuevos pisa a las del visor.

## Pruebas
`node verifica-v1.383.js` incluye `pruebas-v481.js` (16 comprobaciones: código, y en el navegador el resumen del HTML, sus porcentajes, el enlace en los dos sentidos, «Medir por», agrandar, el Dashboard y el cierre del módulo).

`pruebas-v479.js` tiene una comprobación (B5, el color de «Proyectado» al colorear por estado en el Lookahead) que depende de la fecha del día con el modelo de prueba: desde el 03/12/2026 (UTC) falla también sobre la v1.480 sin tocar. No se investigó.

**No probado:** con el modelo real de 3.8 millones de elementos (se midió con datos generados: 2,800 filas y 92,000 elementos, alrededor de un cuarto de segundo por clic); una tabla con parámetros repetidos («cada valor»), donde las cifras recalculadas al filtrar pueden contar dos veces un elemento con varias partidas; la impresión del resumen desde el navegador. El PDF de la tabla no lleva estos gráficos.
