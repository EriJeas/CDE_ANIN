# v1.482 — Interferencias integrales: «Quitar del resultado» (también en el HTML) y un buscador que dice dónde encontró

Cambia solo el **visor**. **Va sobre la v1.481.**

- Archivos que cambian de fondo: `public/js/analisis-interferencias.js`, `public/js/analisis-interferencias-informe.js`, `public/js/tablero-html.js`.
- Lo demás solo cambia el token. Sube los archivos, espera el despliegue y recarga con Ctrl+F5 (token de caché 548).

## 1. «Quitar del resultado»
**Dónde:** Interferencias integrales → Resultado → tarjeta **«Quitar del resultado»**, en el hueco que quedaba junto a los gráficos (después de «Pares de tipo»).

- Escribe un texto y pulsa **«Quitar lo que contiene esto»** (o Enter). Salen del resultado todas las interferencias en las que el **nombre, la familia o el tipo** de cualquiera de sus dos elementos contiene ese texto. No distingue tildes ni mayúsculas. Es la misma regla de «Qué entra», pero sobre lo ya calculado: **no vuelve a analizar**.
- Puedes sumar varios textos. Cada uno queda como una etiqueta con su ×; «mostrar todo de nuevo» los borra todos. La tarjeta dice cuántas interferencias quitó.
- Vale para todo lo que sale del resultado: cifras, matriz, gráficos, lista, Excel, HTML y PDF. Se combina con los filtros del tablero.
- «Quitar todos» (los filtros del tablero) **no** borra lo quitado: son dos cosas distintas.
- No se guarda con el análisis: al volver a abrir un resultado guardado, sale completo.
- No mira la categoría. Para dejar fuera una categoría entera sigue estando «Qué entra» (antes de analizar) o el filtro por categoría.

## 2. Lo mismo en el HTML exportado
**Dónde:** Resultado → exportar **HTML**. En el archivo, la tarjeta «Quitar del resultado» va junto a los gráficos.

- El HTML sale **ya sin lo que quitaste** en el visor, y lo dice en su cabecera («Exportado con filtros: Quitado del resultado…»).
- Dentro del archivo se puede quitar más, con la misma regla; cifras, matrices, gráficos y lista se recalculan. «Mostrar todo de nuevo» devuelve lo quitado en el archivo (lo que ya venía quitado desde el visor no está en el archivo).

## 3. El buscador de la lista: por qué salían filas «sin relación»
El buscador de la lista busca en el nombre, la categoría, la familia, el **tipo**, el nivel y el modelo de los dos elementos. Pero la fila solo mostraba nombre, categoría y familia: si la palabra estaba en el tipo (o en el nombre del modelo), la fila salía sin que se viera por qué.

- Cada elemento de la lista dice ahora también su **tipo** (cuando no repite la familia ni el nombre).
- Al buscar, lo encontrado sale **resaltado** en la fila.
- Si la coincidencia está en el modelo, o en el nivel de un elemento cuando la columna Nivel muestra el del otro, la fila lo enseña debajo («Modelo: …», «Nivel: …»).
- La búsqueda es la misma de antes: no se cambió qué filas salen, sino que ahora se ve el motivo.

## Pruebas
`node verifica-v1.383.js` incluye `pruebas-v482.js` (16 comprobaciones: código, la regla, y en el navegador la tarjeta en pantalla y en el HTML exportado, y el resaltado del buscador).

**No probado:** con un modelo real (se probó con el modelo de prueba); el contenido del PDF y del Excel con textos quitados (usan la misma lista filtrada, pero no se abrieron en la prueba); los otros tableros que usan el mismo motor de HTML no cambian porque no piden la opción, pero no se volvió a exportar cada uno a mano (sí pasan sus baterías).
