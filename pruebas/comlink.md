# Comlink en Navaja PDF

El punto 4 de «Orden de pruebas» de PLAN.md propone sacar del hilo principal las operaciones pesadas. El README describe los workers existentes y no incluye un pendiente específico de velocidad.

| Herramienta | Trabajo pesado | Worker en esta prueba |
| --- | --- | --- |
| Unir PDF | Leer archivos con pdf-lib, copiar páginas y guardar. | Sí, todo el armado. |
| Comprimir PDF | Analizar flujos, deshacer predictores, redimensionar y recodificar imágenes, aplicar Flate y guardar. | Sí, con `OffscreenCanvas`, `createImageBitmap` y codificación JPEG. Si falta alguna de esas capacidades, usa el canvas de la página. |
| Dividir PDF | Leer el PDF, copiar los grupos de páginas y serializar cada salida. | Sí, incluido el conteo de páginas al abrir. |
| Organizar | PDF.js dibuja cada miniatura. pdf-lib vuelve a leer los originales, copia, gira y guarda páginas, y agrega las hojas en blanco. | El armado final sí. Las miniaturas y la interacción con las hojas siguen en la página. |
| Números de página | Cargar con pdf-lib, incrustar fuente, dibujar en cada página y guardar. | Sí, incluido el conteo inicial. La vista previa de PDF.js se dibuja en la página. |
| Marca de agua en PDF | Incrustar fuente o imagen, dibujar sellos o mosaicos y guardar. | Sí, incluido el conteo inicial. Las imágenes que requieren redibujarse usan `OffscreenCanvas`. La vista previa y la preparación HEIC existente siguen en la página. |
| Comprimir imagen | Decodificar, escalar, cuantizar PNG, codificar y empaquetar el lote con CRC32. | Sí, incluida la creación del ZIP. Las miniaturas y la conversión HEIC de entrada siguen usando la ruta existente. |
| PDF a imágenes, Comparar PDF, PDF a Word/Markdown/PowerPoint/Excel y Sacar imágenes | PDF.js interpreta el PDF en su propio worker, pero el renderizado a canvas y parte de la extracción, el análisis o el empaquetado se hacen en la página. | Posible para los lotes y los ZIP. Las vistas y las lecturas que dependen del canvas de la página requieren adaptar la ruta de renderizado. Fuera de esta prueba. |
| Imágenes a PDF, Girar PDF, Firmar, Editar, Recortar PDF, Llenar formularios y Reparar | Decodificación de imágenes, apertura y guardado con pdf-lib o MuPDF, y renderizado a canvas según la herramienta. | Se puede mover el armado y la exportación. Los editores interactivos necesitan la vista, los controles y las coordenadas en la página. Fuera de esta prueba. |
| Convertir, girar, recortar, redimensionar o poner marca a imágenes y Escanear documento | Decodificación, dibujo, filtros o corrección de perspectiva, codificación y ZIP. | Posible con `OffscreenCanvas` y `createImageBitmap` para el procesamiento por lotes. Las vistas interactivas y la ruta HEIC requieren tratarse por separado. Fuera de esta prueba. |
| Proteger PDF y Quitar contraseña (qpdf) | El WASM de qpdf se instancia y ejecuta en la página. | Podría moverse con su propio cargador WASM. Fuera del alcance de esta prueba. |
| LibreOffice, OCR/Tesseract, fase4 y Bergamot | Sus motores ya disponen de workers. | Conservan su integración. |

Un worker carece de DOM y de `document.createElement("canvas")`. El módulo compartido usa `OffscreenCanvas` y `convertToBlob` en el worker, y un canvas HTML con `toBlob` en el respaldo. Se comprueba la codificación del formato necesario antes de mandar un trabajo de imagen. Los archivos de entrada se pasan como objetos `File` y los resultados binarios se transfieren sin clonar los buffers. El ZIP de Comprimir imagen recibe los buffers por transferencia y los devuelve junto al ZIP para las descargas individuales.

Cada lote tiene su propio worker. **Cancelar** termina el worker y descarta los resultados del lote en curso. El siguiente intento crea otro. En el respaldo, Cancelar puede interrumpir entre pasos cuando se devuelve el control a la página. Una sección síncrona larga, como la cuantización PNG, termina antes de que el navegador pueda atender el clic.

## Verificación

- `cd pruebas && deno test -A`. Las pruebas de Unir, Dividir y Comprimir comparan SHA-256 con las salidas del código anterior tras normalizar las fechas del PDF. También se comprueban el avance por Comlink, la cancelación, un nuevo intento, la transferencia de buffers del ZIP y el respaldo cuando no se puede crear el worker.
- Para Chrome quedan la prueba sin conexión tras precargar la versión 37, la cancelación con archivos grandes en celular y la comparación visual de JPEG/PNG/WebP y de las vistas previas. Los archivos PDF de prueba no ejercitan la recodificación JPEG por canvas.
