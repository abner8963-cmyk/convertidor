# Prueba de jSquash en Navaja PDF

## Reproducción

El banco lee ocho imágenes y dos PDF en `.prueba-imagen/`. Las filas I1–I8 corresponden al orden lexicográfico de los nombres locales (orden de JavaScript). Se publican los tamaños, la similitud y los tiempos por archivo y nivel. Poco, Recomendado y Mucho corresponden a `ligera`, `media` y `maxima` en las tablas. El script escribe las tablas en stdout y el avance en stderr.

Se usaron Deno 2.9.8, Python con Pillow 13.0.0 (libjpeg-turbo 3.2.0 y libwebp 1.6.0), `@napi-rs/canvas@0.1.80` para decodificar y dibujar, y distribuciones npm de [jSquash](https://github.com/jamsinclair/jSquash). Las descargas de esta receta son dependencias públicas. Ejecutar desde la raíz del repo:

```bash
paquetes="$(mktemp -d)"
for spec in jpeg:1.6.0 webp:1.5.0 oxipng:2.3.0; do
  nombre="${spec%:*}"
  version="${spec#*:}"
  mkdir "$paquetes/$nombre"
  curl -fsSL "https://registry.npmjs.org/@jsquash/$nombre/-/$nombre-$version.tgz" |
    tar xz -C "$paquetes/$nombre" --strip-components=1
done
deno run -A --no-lock pruebas/jsquash-banco.ts "$paquetes"
```

El argumento opcional `imagenes` o `pdf` permite medir solo ese grupo. Con `imagenes` también se pueden pasar índices, por ejemplo `imagenes 3 7`. Las dimensiones, el escalado por etapas de Comprimir imagen, la cuantización y las reglas de sustitución de imágenes de Comprimir PDF salen del código de Navaja. Se compara la salida cruda de cada codificador de imagen antes de que la app decida conservar el original. Se probaron JPEG, PNG y WebP como formatos de salida sobre las ocho entradas. Hoy Comprimir imagen conserva el formato de las entradas JPG, PNG o WebP, y el banco tiene entradas JPG y PNG.

- **JPEG.** Referencia nativa en libjpeg-turbo con calidad redondeada igual a la de la app, 4:2:0, Huffman optimizado y JPEG secuencial, siguiendo [Blink](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/platform/image-encoders/image_encoder.cc) y [Skia](https://raw.githubusercontent.com/google/skia/main/src/encode/SkJpegEncoderImpl.cpp). MozJPEG usa su configuración por defecto con una búsqueda de calidad entera por imagen. Se acepta un SSIM hasta 0.00005 por debajo de la referencia.
- **PNG.** Se compara el PNG indexado de la app con el mismo PNG pasado por OxiPNG nivel 2. Se mide también OxiPNG nivel 2 directamente sobre el RGBA escalado, sin cuantización. Al decodificar, el script comprueba igualdad RGBA del PNG optimizado con su entrada correspondiente.
- **WebP.** Referencia en libwebp con método 3 y misma calidad, siguiendo [Skia](https://raw.githubusercontent.com/google/skia/main/src/encode/SkWebpEncoderImpl.cpp). Se compara con jSquash WebP sin SIMD, método 6, ajustando la calidad con el mismo criterio de SSIM que en JPEG.
- **PDF.** Se recorren y guardan ambos PDF con `comprimirPdf`. La adaptación de canvas sustituye únicamente el codificador JPEG durante ese recorrido. Cada comparación de SSIM usa los píxeles que llegan al codificador después del escalado. La columna de imágenes recoge sustituciones aceptadas según el umbral de tamaño de la app.

SSIM de luminancia sobre blanco en ventanas de 8×8 cada 24 píxeles. Para JPEG se usa el fondo blanco de Comprimir imagen y el fondo negro del JPEG de canvas para Comprimir PDF. Los tiempos son de una pasada en un Ryzen 5 7430U, en milisegundos, medidos con los WASM ya cargados. Se ejecutaron varios grupos en paralelo, por lo que los tiempos de pared incluyen contención de CPU. Incluyen la codificación y la devolución de bytes. Excluyen decodificación, escalado, cálculo de SSIM y las codificaciones de tanteo. En PNG indexado + OxiPNG incluyen ambas etapas. La referencia es una aproximación nativa. La medición de canvas y la revisión visual en Chrome quedan pendientes.

## Archivos WASM

| Códec | Paquete | WASM de codificación o compresión (bytes) | WASM de decodificación (bytes) |
| --- | --- | ---: | ---: |
| MozJPEG | `@jsquash/jpeg@1.6.0` | 251524 | 166470 |
| OxiPNG | `@jsquash/oxipng@2.3.0` | 164172 (un hilo), 236042 (paralelo) | — |
| WebP | `@jsquash/webp@1.5.0` | 281261 (sin SIMD), 345584 (SIMD) | 137960 |
| AVIF | `@jsquash/avif@2.1.1` | 3485872 (un hilo), 3534665 (paralelo) | 1170930 |

Tamaños en disco sin compresión HTTP. El banco usa los encoders de un hilo y el decodificador nativo del banco. De AVIF solo se registró el tamaño del WASM. Comprimir imagen carece de salida AVIF.

## Recomendación

- **Integrar OxiPNG después de cuantizar.** En los nueve casos con entrada PNG, el ahorro fue de 8,21 % a 16,64 % y el RGBA decodificado coincidió en todos. En conjunto, los PNG indexados pasaron de 2 918 577 a 2 476 434 bytes (15,15 %). El tiempo total de cuantizar y optimizar fue de 1,35 a 8,98 s por imagen en el banco. OxiPNG directo conserva todos los colores y produjo archivos mayores que el PNG indexado en esos nueve casos.
- **Descartar MozJPEG.** En las quince salidas correspondientes a las cinco entradas JPG, el total creció 14,82 % a SSIM comparable. Solo una de las quince alcanzó el 8 % de ahorro. En `fotos.pdf` el tamaño final creció entre 5,00 % y 18,98 % según el nivel. `libro.pdf` ejercitó el guardado y la compresión de flujos, con cero imágenes para recodificar.
- **Descartar WebP de jSquash y AVIF.** WebP ahorró 0,14 % en el conjunto y ninguna fila alcanzó el 8 %. Para AVIF haría falta añadir una opción de salida además de descargar su codificador.

El worker carga OxiPNG de un hilo al comprimir su primer PNG. Se usa el PNG indexado cuando el optimizador falla o devuelve un archivo mayor o igual. Cancelar sigue terminando el worker del lote. El service worker 38 guarda el optimizador al primer uso en su propia caché.


## JPEG

Las celdas de códec muestran bytes / SSIM / ms.

| Imagen | Nivel | Dimensiones | libjpeg-turbo | MozJPEG | Calidad MozJPEG | Ahorro |
| --- | --- | --- | --- | --- | --- | --- |
| I1 (jpg) | ligera | 1650×1275 | 294360 / 0.99944 / 127.4 | 281070 / 0.99941 / 1103.1 | 92 | 4.51 % |
| I1 (jpg) | media | 1650×1275 | 238078 / 0.99850 / 45.8 | 228043 / 0.99850 / 352.0 | 86 | 4.22 % |
| I1 (jpg) | maxima | 1650×1275 | 197602 / 0.99699 / 53.3 | 181437 / 0.99697 / 282.4 | 76 | 8.18 % |
| I2 (jpg) | ligera | 1600×1067 | 194921 / 0.99138 / 44.1 | 305819 / 0.99228 / 405.9 | 90 | -56.89 % |
| I2 (jpg) | media | 1600×1067 | 133801 / 0.98694 / 39.6 | 159061 / 0.98706 / 246.4 | 80 | -18.88 % |
| I2 (jpg) | maxima | 1600×1067 | 99655 / 0.98114 / 65.7 | 102077 / 0.98136 / 222.5 | 70 | -2.43 % |
| I3 (png) | ligera | 6370×1964 | 734117 / 0.96025 / 96.4 | 677060 / 0.96032 / 1673.2 | 89 | 7.77 % |
| I3 (png) | media | 6370×1964 | 575029 / 0.95893 / 139.9 | 535210 / 0.95900 / 2539.8 | 80 | 6.92 % |
| I3 (png) | maxima | 2048×631 | 101236 / 0.92778 / 64.6 | 94840 / 0.92795 / 292.8 | 71 | 6.32 % |
| I4 (png) | ligera | 3091×4000 | 480122 / 0.99858 / 222.4 | 447599 / 0.99855 / 2445.4 | 85 | 6.77 % |
| I4 (png) | media | 3091×4000 | 361990 / 0.99775 / 233.0 | 299801 / 0.99771 / 1613.7 | 76 | 17.18 % |
| I4 (png) | maxima | 1583×2048 | 122921 / 0.99379 / 143.9 | 106622 / 0.99374 / 491.2 | 64 | 13.26 % |
| I5 (jpg) | ligera | 3280×2464 | 1051145 / 0.99209 / 159.9 | 1295121 / 0.99265 / 3345.7 | 90 | -23.21 % |
| I5 (jpg) | media | 3280×2464 | 728124 / 0.98551 / 145.3 | 783368 / 0.98552 / 2057.9 | 81 | -7.59 % |
| I5 (jpg) | maxima | 2048×1538 | 281501 / 0.96732 / 86.2 | 288480 / 0.96843 / 731.6 | 71 | -2.48 % |
| I6 (jpg) | ligera | 4624×2080 | 911381 / 0.98207 / 193.0 | 1146089 / 0.98310 / 4023.2 | 90 | -25.75 % |
| I6 (jpg) | media | 4624×2080 | 541511 / 0.97382 / 93.5 | 610291 / 0.97472 / 2881.5 | 82 | -12.70 % |
| I6 (jpg) | maxima | 2048×921 | 108774 / 0.97217 / 74.4 | 110006 / 0.97217 / 361.9 | 70 | -1.13 % |
| I7 (png) | ligera | 1429×2000 | 250085 / 0.99685 / 96.9 | 261965 / 0.99696 / 1021.6 | 86 | -4.75 % |
| I7 (png) | media | 1429×2000 | 188500 / 0.99489 / 105.8 | 173310 / 0.99492 / 612.8 | 77 | 8.06 % |
| I7 (png) | maxima | 1429×2000 | 150130 / 0.99252 / 99.2 | 139680 / 0.99260 / 465.8 | 66 | 6.96 % |
| I8 (jpg) | ligera | 1920×1281 | 329925 / 0.99593 / 80.2 | 371375 / 0.99601 / 885.1 | 84 | -12.56 % |
| I8 (jpg) | media | 1920×1281 | 268441 / 0.99209 / 76.6 | 333845 / 0.99307 / 762.3 | 81 | -24.36 % |
| I8 (jpg) | maxima | 1920×1281 | 166886 / 0.97137 / 78.0 | 171774 / 0.97152 / 499.6 | 65 | -2.93 % |

## PNG

Las celdas de códec muestran bytes / SSIM / ms.

| Imagen | Nivel | Dimensiones | PNG indexado | Indexado + OxiPNG | Ahorro | OxiPNG sin cuantizar | Ahorro sin cuantizar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I1 (jpg) | ligera | 1650×1275 | 176960 / 1.00000 / 219.0 | 159903 / 1.00000 / 1486.2 | 9.64 % | 159903 / 1.00000 / 737.8 | 9.64 % |
| I1 (jpg) | media | 1650×1275 | 176960 / 1.00000 / 128.1 | 159903 / 1.00000 / 805.2 | 9.64 % | 159903 / 1.00000 / 734.9 | 9.64 % |
| I1 (jpg) | maxima | 1650×1275 | 176960 / 1.00000 / 147.6 | 159903 / 1.00000 / 834.4 | 9.64 % | 159903 / 1.00000 / 777.2 | 9.64 % |
| I2 (jpg) | ligera | 1600×1067 | 907447 / 0.92389 / 237.0 | 842803 / 0.92389 / 1014.6 | 7.12 % | 1864620 / 1.00000 / 2167.7 | -105.48 % |
| I2 (jpg) | media | 1600×1067 | 839078 / 0.90969 / 261.0 | 777765 / 0.90969 / 1007.5 | 7.31 % | 1864620 / 1.00000 / 2165.6 | -122.22 % |
| I2 (jpg) | maxima | 1600×1067 | 700445 / 0.86824 / 592.6 | 646438 / 0.86824 / 1623.0 | 7.71 % | 1864620 / 1.00000 / 2640.1 | -166.21 % |
| I3 (png) | ligera | 6370×1964 | 753536 / 0.99328 / 1011.6 | 637886 / 0.99328 / 4874.2 | 15.35 % | 1004390 / 1.00000 / 7572.3 | -33.29 % |
| I3 (png) | media | 6370×1964 | 751632 / 0.99297 / 1628.6 | 626541 / 0.99297 / 6879.8 | 16.64 % | 1004390 / 1.00000 / 12420.3 | -33.63 % |
| I3 (png) | maxima | 2048×631 | 112964 / 0.99317 / 613.4 | 103686 / 0.99317 / 1348.6 | 8.21 % | 297787 / 1.00000 / 1464.6 | -163.61 % |
| I4 (png) | ligera | 3091×4000 | 338703 / 0.99304 / 1245.0 | 283276 / 0.99304 / 8978.2 | 16.36 % | 686826 / 1.00000 / 9049.7 | -102.78 % |
| I4 (png) | media | 3091×4000 | 339545 / 0.99446 / 1249.7 | 284590 / 0.99446 / 6146.3 | 16.18 % | 686826 / 1.00000 / 11583.0 | -102.28 % |
| I4 (png) | maxima | 1583×2048 | 120956 / 0.99430 / 1335.0 | 101535 / 0.99430 / 3239.1 | 16.06 % | 337509 / 1.00000 / 3157.9 | -179.03 % |
| I5 (jpg) | ligera | 3280×2464 | 3713534 / 0.92391 / 1853.0 | 3385220 / 0.92391 / 8002.2 | 8.84 % | 6811071 / 1.00000 / 16262.3 | -83.41 % |
| I5 (jpg) | media | 3280×2464 | 3436400 / 0.90893 / 1876.1 | 3127374 / 0.90893 / 10304.2 | 8.99 % | 6811071 / 1.00000 / 22714.5 | -98.20 % |
| I5 (jpg) | maxima | 2048×1538 | 1221222 / 0.87917 / 1897.9 | 1121795 / 0.87917 / 5237.8 | 8.14 % | 3684696 / 1.00000 / 7209.6 | -201.72 % |
| I6 (jpg) | ligera | 4624×2080 | 4033871 / 0.93249 / 1536.3 | 3582050 / 0.93249 / 9217.5 | 11.20 % | 7230248 / 1.00000 / 20213.8 | -79.24 % |
| I6 (jpg) | media | 4624×2080 | 3703400 / 0.92191 / 2033.9 | 3279804 / 0.92191 / 11825.1 | 11.44 % | 7230248 / 1.00000 / 27578.2 | -95.23 % |
| I6 (jpg) | maxima | 2048×921 | 646551 / 0.91039 / 768.2 | 580864 / 0.91039 / 2837.2 | 10.16 % | 2020843 / 1.00000 / 4855.0 | -212.56 % |
| I7 (png) | ligera | 1429×2000 | 179369 / 0.99801 / 1281.0 | 158614 / 0.99801 / 3012.6 | 11.57 % | 505819 / 1.00000 / 3702.0 | -182.00 % |
| I7 (png) | media | 1429×2000 | 169994 / 0.99742 / 410.9 | 149139 / 0.99742 / 2147.1 | 12.27 % | 505819 / 1.00000 / 3612.8 | -197.55 % |
| I7 (png) | maxima | 1429×2000 | 151878 / 0.99279 / 433.9 | 131167 / 0.99279 / 2216.7 | 13.64 % | 505819 / 1.00000 / 3540.6 | -233.04 % |
| I8 (jpg) | ligera | 1920×1281 | 1147897 / 0.96141 / 765.3 | 1074840 / 0.96141 / 3195.3 | 6.36 % | 2477624 / 1.00000 / 5394.3 | -115.84 % |
| I8 (jpg) | media | 1920×1281 | 1097402 / 0.95991 / 617.1 | 1025371 / 0.95991 / 2939.6 | 6.56 % | 2477624 / 1.00000 / 5452.6 | -125.77 % |
| I8 (jpg) | maxima | 1920×1281 | 938565 / 0.94218 / 532.0 | 869336 / 0.94218 / 3045.9 | 7.38 % | 2477624 / 1.00000 / 5306.5 | -163.98 % |

## WebP

Las celdas de códec muestran bytes / SSIM / ms.

| Imagen | Nivel | Dimensiones | libwebp | jSquash WebP | Calidad jSquash | Ahorro |
| --- | --- | --- | --- | --- | --- | --- |
| I1 (jpg) | ligera | 1650×1275 | 152254 / 0.99970 / 211.5 | 154074 / 0.99967 / 435.0 | 86 | -1.20 % |
| I1 (jpg) | media | 1650×1275 | 124224 / 0.99916 / 163.1 | 123884 / 0.99930 / 459.6 | 73 | 0.27 % |
| I1 (jpg) | maxima | 1650×1275 | 113052 / 0.99878 / 193.8 | 112096 / 0.99875 / 421.6 | 56 | 0.85 % |
| I2 (jpg) | ligera | 1600×1067 | 119822 / 0.98504 / 184.7 | 116960 / 0.98512 / 445.2 | 85 | 2.39 % |
| I2 (jpg) | media | 1600×1067 | 73818 / 0.97650 / 178.5 | 72186 / 0.97668 / 466.3 | 72 | 2.21 % |
| I2 (jpg) | maxima | 1600×1067 | 59698 / 0.97188 / 227.4 | 58402 / 0.97197 / 411.5 | 55 | 2.17 % |
| I3 (png) | ligera | 6370×1964 | 375746 / 0.99834 / 863.8 | 391474 / 0.99864 / 11639.0 | 87 | -4.19 % |
| I3 (png) | media | 6370×1964 | 284922 / 0.99669 / 2385.5 | 281654 / 0.99665 / 15476.3 | 75 | 1.15 % |
| I3 (png) | maxima | 2048×631 | 64156 / 0.98325 / 273.1 | 64200 / 0.98379 / 1651.7 | 58 | -0.07 % |
| I4 (png) | ligera | 3091×4000 | 240074 / 0.99893 / 875.9 | 235738 / 0.99891 / 2956.3 | 85 | 1.81 % |
| I4 (png) | media | 3091×4000 | 176306 / 0.99816 / 1629.5 | 175122 / 0.99816 / 3869.2 | 75 | 0.67 % |
| I4 (png) | maxima | 1583×2048 | 74012 / 0.99555 / 418.5 | 71852 / 0.99552 / 1314.4 | 56 | 2.92 % |
| I5 (jpg) | ligera | 3280×2464 | 581266 / 0.98187 / 924.8 | 572440 / 0.98185 / 3652.9 | 85 | 1.52 % |
| I5 (jpg) | media | 3280×2464 | 362650 / 0.96926 / 1066.0 | 360918 / 0.96974 / 3882.9 | 71 | 0.48 % |
| I5 (jpg) | maxima | 2048×1538 | 166924 / 0.95012 / 494.6 | 163438 / 0.95022 / 1667.5 | 55 | 2.09 % |
| I6 (jpg) | ligera | 4624×2080 | 421518 / 0.97048 / 1057.2 | 424760 / 0.97063 / 3517.9 | 86 | -0.77 % |
| I6 (jpg) | media | 4624×2080 | 233120 / 0.96143 / 1164.4 | 233726 / 0.96174 / 3968.0 | 75 | -0.26 % |
| I6 (jpg) | maxima | 2048×921 | 60872 / 0.95983 / 383.1 | 59840 / 0.95982 / 776.3 | 55 | 1.70 % |
| I7 (png) | ligera | 1429×2000 | 143502 / 0.99778 / 417.0 | 147100 / 0.99783 / 972.1 | 86 | -2.51 % |
| I7 (png) | media | 1429×2000 | 103300 / 0.99461 / 385.1 | 107500 / 0.99485 / 1024.9 | 76 | -4.07 % |
| I7 (png) | maxima | 1429×2000 | 88960 / 0.99276 / 359.6 | 86818 / 0.99305 / 979.6 | 56 | 2.41 % |
| I8 (jpg) | ligera | 1920×1281 | 257166 / 0.98364 / 420.4 | 263956 / 0.98433 / 1292.3 | 86 | -2.64 % |
| I8 (jpg) | media | 1920×1281 | 158410 / 0.97131 / 370.5 | 154526 / 0.97144 / 1057.7 | 73 | 2.45 % |
| I8 (jpg) | maxima | 1920×1281 | 127698 / 0.96385 / 408.3 | 124572 / 0.96411 / 1040.2 | 57 | 2.45 % |

## PDF

SSIM medio y suma de tiempos del codificador en las imágenes evaluadas. El ahorro compara tamaños finales del PDF.

| Archivo | Nivel | Original (bytes) | libjpeg-turbo (bytes) | MozJPEG (bytes) | Ahorro | Imágenes cambiadas (ref./Moz) | SSIM / ms ref. | SSIM / ms Moz |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fotos.pdf | ligera | 40235932 | 3124661 | 3717749 | -18.98 % | 11/11 de 11 | 0.97357 / 564.2 | 0.97401 / 4211.9 |
| fotos.pdf | media | 40235932 | 2198383 | 2308195 | -5.00 % | 11/11 de 11 | 0.95954 / 536.6 | 0.96047 / 2979.9 |
| fotos.pdf | maxima | 40235932 | 1637165 | 1740034 | -6.28 % | 11/11 de 11 | 0.94432 / 691.4 | 0.94476 / 3388.3 |
| libro.pdf | ligera | 1560997 | 1464676 | 1464676 | 0.00 % | 0/0 de 0 | — | — |
| libro.pdf | media | 1560997 | 1464676 | 1464676 | 0.00 % | 0/0 de 0 | — | — |
| libro.pdf | maxima | 1560997 | 1464676 | 1464676 | 0.00 % | 0/0 de 0 | — | — |

## Verificación en Chrome

- Comparar los JPG y WebP de canvas con las referencias nativas y revisar visualmente las salidas.
- Confirmar en Red que los archivos de `lib/jsquash/` se solicitan al comprimir el primer PNG. Probar otro PNG sin conexión tras ese primer uso, y repetir con la caché del optimizador vacía para comprobar el respaldo.
- Cancelar un lote PNG durante la compresión y volver a intentarlo.
