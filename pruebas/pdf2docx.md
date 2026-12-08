# Prueba de pdf2docx con Pyodide en Navaja PDF

## Viabilidad

**La conversión funciona con Pyodide 314.0.0 y ocupa 40,87 MB comprimidos.** El wheel oficial de PyMuPDF 1.27.2.2 de esa distribución usa CPython 3.14 y la ABI WebAssembly `2026_0`. Pyodide 0.29.4 trae PyMuPDF 1.26.3, por debajo del mínimo 1.26.7 de pdf2docx 0.5.13. El catálogo de Pyodide 314.0.8 ya no trae PyMuPDF. Artifex documenta su compilación experimental y publica PyMuPDF Lite 2.2 en PyPI con un wheel WASM para la ABI anterior `2025_0`. Ese wheel corresponde a otra distribución y otra ABI. La prueba fija 314.0.0. [Catálogo 314.0.0](https://cdn.jsdelivr.net/pyodide/v314.0.0/full/pyodide-lock.json) · [Catálogo 0.29.4](https://cdn.jsdelivr.net/pyodide/v0.29.4/full/pyodide-lock.json) · [Catálogo 314.0.8](https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide-lock.json) · [PyMuPDF en Pyodide](https://pymupdf.readthedocs.io/en/latest/pyodide.html) · [Wheels de PyMuPDF Lite](https://pypi.org/project/pymupdf-lite/2.2/#files)

| Componente cargado | Versión | Bytes comprimidos |
| --- | --- | ---: |
| Pyodide base (módulo, glue, WASM, catálogo y stdlib) | 314.0.0 | 6 467 774 |
| PyMuPDF | 1.27.2.2 | 17 474 067 |
| opencv-python | 4.11.0.86 | 10 676 029 |
| NumPy | 2.4.3 | 2 914 079 |
| lxml | 6.0.2 | 1 637 746 |
| fonttools | 4.62.1 | 1 152 647 |
| python-docx | 1.2.0 | 252 987 |
| pdf2docx | 0.5.13 | 123 863 |
| fire, termcolor, typing-extensions | 0.7.1, 3.4.0, 4.16.0 | 173 136 |
| **Total** | | **40 872 328** |

Tamaños de los wheels y del ZIP de la biblioteca estándar tal como se distribuyen. Para JS, WASM y catálogo se estimó gzip nivel 6. La suma equivale a 38,98 MiB. Sin compresión HTTP adicional, los mismos archivos ocupan 47 949 949 bytes. PyMuPDF y OpenCV concentran el 69 % del total comprimido.

- Se cargaron los wheels oficiales de NumPy, lxml, fonttools, PyMuPDF y OpenCV con `loadPackage`. Se cargaron explícitamente los wheels puros de pdf2docx, python-docx, typing-extensions, fire y termcolor. Se ejercitó una conversión en memoria y se comprobó que el DOCX contiene el texto esperado.
- `opencv-python-headless` carece de wheel WASM en PyPI. El paquete `opencv-python` de Pyodide aporta `cv2` y sirve con la carga explícita de wheels, que evita resolver la dependencia por el nombre publicado en los metadatos de pdf2docx. El código importa `cv2` al cargar su módulo de algoritmos y lo usa para contornos, segmentación y transformación de imágenes. Retirarlo requeriría adaptar ese código y volver a medir la recuperación de figuras. [Dependencias de pdf2docx](https://github.com/ArtifexSoftware/pdf2docx/blob/master/requirements.txt) · [Wheels de OpenCV headless](https://pypi.org/project/opencv-python-headless/#files)
- La conversión se ejecutó con `multi_processing=False`. En el navegador se necesitaría un worker JS para mantener disponible la interfaz. [Código del conversor](https://github.com/ArtifexSoftware/pdf2docx/blob/master/pdf2docx/converter.py)
- En Node v26.13.1 sobre Ryzen 5 7430U, con artefactos en disco, el runtime arrancó en 4,82–5,41 s y los paquetes terminaron de cargar a los 8,78–9,07 s desde el inicio. En la pasada con comprobación de salida, importar y convertir el ejemplo dejó el primer DOCX comprobado a los 13,85 s. El tramo incluye la primera importación y la reapertura del DOCX. En Chrome se sumarían las condiciones de red y cambiarían los tiempos de compilación y arranque. Como referencia, transferir 40,87 MB a 20 Mbit/s tarda unos 16 s antes de contar latencia.

## Calidad en el banco privado

D1–D5 corresponden al orden lexicográfico de JavaScript de los cinco PDF locales. Se ejecutó pdf2docx sobre WebAssembly en Node y se ejecutaron `leerPaginaWord`, `quitarPiesWord` y `docxDe` de Navaja en Deno 2.9.8 con el PDF.js del repo. Se mantuvieron activadas las imágenes y los saltos de página de Navaja. `@napi-rs/canvas@0.1.80` sustituyó el canvas de Chrome, con fuentes de sistema y `disableFontFace`. PDF.js emitió avisos de fuentes durante el banco, especialmente en D2. La comparación de texto y estructura lee el XML de los DOCX. El renderizado, la colocación exacta de figuras y el aspecto en Word quedan sin revisión visual.

Cada par se lee **Navaja / pdf2docx**.

| PDF | Páginas | Secuencias de texto (%) | Orden (%) | Párrafos de cuerpo (mediana de palabras) | Tablas (de varias filas y columnas) | Dibujos DOCX | Tiempo (ms) |
| --- | ---: | ---: | ---: | --- | --- | ---: | ---: |
| D1 | 29 | 89,6 / 85,3 | 99,7 / 99,8 | 358 (10) / 165 (23) | 0 (0) / 43 (42) | 1 / 12 | 1 094 / 40 172 |
| D2 | 12 | 90,2 / 92,1 | 99,9 / 99,9 | 185 (12) / 120 (15) | 0 (0) / 28 (6) | 1 / 74 | 711 / 11 661 |
| D3 | 1 | 100 / 100 | 100 / 100 | 2 (19) / 2 (19) | 0 (0) / 0 (0) | 0 / 0 | 6 / 80 |
| D4 | 10 | 93,6 / 90,6 | 100 / 99,7 | 207 (5) / 63 (5) | 0 (0) / 43 (27) | 0 / 0 | 155 / 7 980 |
| D5 | 5 | 99,7 / 95,7 | 100 / 99,4 | 91 (8) / 26 (13) | 0 (0) / 16 (5) | 0 / 0 | 113 / 3 695 |

- **Texto y orden.** El porcentaje de secuencias mide qué fracción de los grupos de cuatro palabras consecutivas de `pdftotext` aparece en el DOCX, con frecuencias, sin distinguir mayúsculas y omitiendo puntuación. El orden mide la subsecuencia creciente más larga entre grupos únicos presentes en ambas salidas. Poppler sirve de referencia aproximada. El orden casi empata en D1 y D2 y ninguno de los dos DOCX declara columnas de Word. La puntuación por secuencias también responde a pérdida de texto y al cambio del recorrido de las celdas. En D2, pdf2docx registró 19 avisos por líneas solapadas que decidió omitir.
- **Párrafos y listas.** Se contaron los párrafos con texto que cuelgan directamente del cuerpo, excluyendo los de las celdas. Ambos métodos agrupan renglones en la carta (D3). En D1 y D2, pdf2docx deja párrafos de cuerpo más largos. Parte de la reducción total de párrafos se explica por el traslado de texto a celdas. Ningún DOCX escribe numeración de párrafo `w:numPr`.
- **Tablas e imágenes.** `w:tbl` confirma que las celdas se pueden editar. El recuento incluye retículas usadas para maquetación. En D2, 22 de las 28 tablas tienen una sola fila. `w:drawing` cuenta objetos gráficos, incluidos los fragmentos que pdf2docx rasteriza a partir de trazos vectoriales. D2 contiene 23 entradas en `pdfimages -list`, que también cuenta máscaras. Los 74 dibujos de Word requieren revisión visual para distinguir figuras recuperadas de fragmentos.
- **Tiempo.** Una pasada por conversor. Incluye abrir el PDF, recorrer páginas y armar el DOCX. Excluye descarga, arranque del runtime y escritura del resultado en el disco anfitrión. Las pasadas coincidieron durante parte de D1, por lo que esa fila puede incluir contención de CPU.

| PDF | Tramos en negrita / cursiva por motor | Tamaño más frecuente por motor (pt) | Coincidencias de texto marginal repetido |
| --- | --- | --- | ---: |
| D1 | 147 / 61 → 219 / 363 | 10 → 10,5 | 6 → 17 |
| D2 | 33 / 13 → 86 / 31 | 11 → 11 | 14 → 25 |
| D3 | 0 / 0 → 0 / 0 | 10 → 10 | 0 → 0 |
| D4 | 45 / 0 → 90 / 0 | 9 → 9 | 0 → 0 |
| D5 | 60 / 26 → 63 / 26 | 11 → 11 | 0 → 0 |

Las flechas van de Navaja a pdf2docx. Los tramos cuentan marcas explícitas activas, y el tamaño se calcula por marca `w:sz`. Con distinta segmentación, más marcas pueden corresponder al mismo texto. Para los márgenes se buscaron coincidencias en párrafos de cuerpo con líneas breves de las primeras o últimas dos líneas del texto de cada página de Poppler, repetidas en al menos tres páginas y un cuarto de las páginas del PDF. Ningún resultado escribe partes de encabezado o pie de Word. Navaja aplica una heurística de supresión, y en D1 y D2 retiene menos coincidencias.

## Recomendación

**Conservar el conversor actual.** Los 40,87 MB caben en el límite de 60 MB. La mejora en celdas editables y recuperación de gráficos viene con más texto marginal repetido, menor continuidad de texto en tres documentos y conversiones entre 13 y 52 veces más lentas en este banco. La carta ya sale con el mismo orden, tamaño y número de párrafos. El paso de integración queda descartado con estos resultados.

Para ganar fidelidad con el MuPDF.js que Navaja ya carga para otras herramientas:

1. **Tablas editables primero.** Reutilizar la detección por líneas y huecos de Markdown y Excel, y emitir `w:tbl` desde `docxDe`. Con MuPDF.js se pueden seguir trazos horizontales y verticales mediante `Device.strokePath`, normalizarlos al espacio de la página y cruzarlos para delimitar celdas. Pasar los tramos de texto con formato a cada celda según su caja. Excluir del flujo los tramos ya asignados solo cuando la retícula tenga evidencia suficiente. En tablas sin bordes, exigir varias filas con cortes alineados para reducir falsos positivos como las tablas de una fila de D2.
2. **Orden de lectura y formato por región.** Usar `Page.toStructuredText().walk()` para obtener cajas, línea base, tamaño y atributos de fuente. Separar títulos a todo ancho de las regiones de dos columnas, y ordenar y agrupar párrafos dentro de cada región. Estimar sangría e interlineado por columna. Mantener la detección de márgenes repetidos antes de combinar las páginas.
3. **Imágenes vinculadas al flujo.** Capturar caja y transformación de `Device.fillImage`, y reutilizar la extracción local de MuPDF donde sea posible. Conservar máscaras y transparencia al emitir PNG. Insertar figuras y pies dentro de su región, y recortar solo la región de un dibujo vectorial si hace falta rasterizarlo. La diferencia de D2 aconseja agrupar fragmentos contiguos y comprobarlos visualmente en Chrome antes de integrarlos.

## Reproducción del conversor de Navaja

Ejecutar desde la raíz. El script lee las cinco entradas y guarda únicamente salidas D1–D5 en el directorio temporal indicado.

```bash
salida="$(mktemp -d)"
DENO_DIR="$salida/deno" deno run -A --no-lock pruebas/pdf2docx-banco.ts "$salida"
```

Para repetir la referencia WASM, extraer el [paquete npm de Pyodide 314.0.0](https://registry.npmjs.org/pyodide/-/pyodide-314.0.0.tgz), colocar junto al runtime los wheels de `pymupdf`, `opencv-python`, `numpy`, `lxml` y `fonttools` enumerados en su catálogo oficial y descargar de PyPI los cinco wheels puros de las versiones de la tabla. En Node, arrancar con `loadPyodide({ indexURL })` apuntando al directorio local, llamar a `loadPackage(["pymupdf", "opencv-python", "lxml", "fonttools", ...rutasAbsolutasDeWheelsPuros])` y escribir cada entrada en el FS virtual. Ejecutar `Converter("/input.pdf").convert("/output.docx", multi_processing=False)`, cerrar el conversor y leer el DOCX virtual. La medición usa un solo runtime para el lote.
