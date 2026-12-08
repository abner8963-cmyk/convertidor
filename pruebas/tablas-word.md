# Tablas editables de PDF a Word

PDF a Word reutiliza la lista de operaciones de pdf.js que ya se obtiene para el texto y las imágenes. La versión incluida entrega `constructPath` como operaciones, coordenadas y límites. El lector aplica las transformaciones del PDF, conserva los tramos horizontales y verticales y toma el eje de los rectángulos de menos de 2 pt de grosor. Los lados de los rectángulos rellenos también sirven para reconstruir bordes.

Los tramos próximos se juntan con una tolerancia de 2 pt. Se buscan grupos conectados por cruces que formen un perímetro cerrado y tengan al menos dos filas y dos columnas. Un marco suelto y un subrayado quedan fuera. Cuando falta un borde interior, se unen las celdas vecinas si el resultado es rectangular. El centro de cada trozo de texto determina a qué celda pertenece. Los trozos de afuera siguen en sus párrafos y las celdas usan las mismas fuentes, tamaños, negritas y cursivas que el resto del DOCX.

El DOCX escribe `w:tbl` con anchos en twips, altura mínima por fila y combinaciones con `w:gridSpan` y `w:vMerge`. El ancho se reduce si la tabla supera el área de texto. El salto de página se pone en un párrafo vacío si la página comienza con tabla. Solo el botón de PDF a Word activa la detección. El módulo está en el precache de la versión 41.

## Pruebas en navegador

Se usó Chrome 158 headless con Puppeteer en Deno y un servidor local con COOP y COEP en el puerto 8793. Se cargó cada PDF por el selector de archivos en PDF a Word y se guardó el DOCX que produjo el botón. Los tiempos son las medianas de tres pasadas por versión, desde la carga del archivo hasta que apareció el enlace de descarga, con imágenes y saltos de página activados. La referencia sirvió el `app.js` guardado antes del cambio.

Los tres PDF sintéticos se generaron con LibreOffice desde HTML. Para el caso de dos páginas se concatenaron el control sin bordes y la tabla con combinaciones.

| Sintético | Tablas antes → después | Tiempo antes → después (ms) | Comprobación |
| --- | ---: | ---: | --- |
| Rejilla de 3 × 3 | 0 → 1 | 357 → 385 | Nueve celdas en orden, negrita y cursiva, y párrafos antes y después |
| Combinaciones de 3 × 3 | 0 → 1 | 344 → 359 | Una combinación horizontal y una vertical, con tabla al final del documento |
| Tabla al inicio de la segunda página | 0 → 1 | 393 → 408 | Un párrafo vacío con salto antes de la tabla. LibreOffice reabrió el DOCX en dos páginas |
| Control con tabla sin bordes | 0 → 0 | 374 → 350 | XML idéntico byte por byte |

En otra pasada del caso de dos páginas se desactivaron imágenes y saltos. Se conservó la tabla y el XML salió sin salto de página.

D1–D5 siguen el orden de [la comparación anterior](pdf2docx.md). Para comprobar falsos positivos se compararon las regiones detectadas con las páginas originales.

| PDF | Tablas antes → después | Falsos positivos observados | Tiempo antes → después (ms) | Observaciones |
| --- | ---: | ---: | ---: | --- |
| D1 | 0 → 13 | 0 | 2 130 → 2 118 | Incluye fragmentos de tablas que continúan en la página siguiente |
| D2 | 0 → 1 | 0 | 1 418 → 1 565 | Detección parcial. Se convirtieron dos filas cerradas y una fila abierta quedó como texto |
| D3 | 0 → 0 | 0 | 378 → 393 | XML idéntico byte por byte |
| D4 | 0 → 0 | 0 | 798 → 855 | XML idéntico byte por byte |
| D5 | 0 → 5 | 0 | 646 → 663 | Las cinco regiones coinciden visualmente con las rejillas del original |

Se extrajo `word/document.xml` de los nueve DOCX y se comprobó que estuviera bien formado. Las celdas tenían al menos un párrafo y los documentos que terminaban en tabla tenían un párrafo antes de `w:sectPr`. LibreOffice abrió y exportó los nueve DOCX de nuevo a PDF. La comparación visual de los sintéticos confirmó la estructura y mostró diferencias de sombreado, márgenes y posición vertical del texto.

`cd pruebas && deno test -A` pasó las 38 pruebas, incluidas siete de detección, combinaciones, reparto de texto y lectura de trazados.

## Alineación de celdas

Se registraron en Chrome las holguras izquierda y derecha de cada renglón por celda, junto con su texto, para D5, la rejilla, las combinaciones y un sintético adicional con tres alineaciones. Los registros están en `/tmp/navaja-tablas/holguras-trozos.log` y `holguras-final.log`. PDF.js incluye trozos de solo espacio que abarcan el hueco entre columnas. Al excluirlos de la medida, «Structure: incontables…» pasó de (−10,98; −24,37) a (32,15; 32,15) pt y «Reading cronometrado…», de (−9,54; −12,66) a (55,14; 55,14) pt. En la rejilla, «Uno» pasó de (3,85; −3,80) a (3,85; 85,15) pt. «Día 1» ya tenía centrado explícito en el DOCX de referencia.

La medida recorta los espacios de los extremos y usa una tolerancia de centrado de `max(4, 0.2 × (a + b))` pt. La detección lateral admite un margen interior según el tamaño de letra y el ancho de celda. Las líneas casi de borde a borde se abstienen. Las celdas ambiguas heredan la mayoría de su columna, cuando existe. Una primera fila mayormente en negrita frente al cuerpo, o con una combinación horizontal, queda fuera de la votación. Las combinaciones horizontales usan su propia medida.

Se convirtieron D1–D5 y cinco sintéticos con Chrome headless en el puerto 8793. LibreOffice reabrió los diez DOCX. La comparación visual confirmó el centrado de las cinco tablas de D5 y las tres alineaciones del nuevo sintético, incluido el encabezado centrado. La celda sintética que ocupa casi todo el ancho midió (4,75; 4,56) pt, heredó el centrado y se repartió en dos líneas en LibreOffice. D1 conservó 13 tablas y D2 conservó su detección parcial de una tabla. D3, D4 y el control sin bordes conservaron los DOCX completos byte por byte frente a ambas referencias anteriores. `cd pruebas && deno test -A` pasó las 40 pruebas.

## Límites

- La detección requiere bordes vectoriales que delimiten una rejilla cerrada. Las tablas sin bordes, las filas abiertas y las rejillas que solo están dibujadas en una imagen pueden quedarse como texto o imagen. Un gráfico con una rejilla cerrada puede parecer una tabla.
- Las combinaciones se limitan a regiones rectangulares y se detectan por página. Una tabla que continúa en la página siguiente puede producir dos tablas editables.
- La asignación usa el centro del trozo que entrega pdf.js. Si ese trozo abarca varias celdas, se asigna entero a una sola.
- Word puede redistribuir el texto y cambiar la paginación. Los bordes se simplifican y se omiten los rellenos y la alineación vertical del PDF.
