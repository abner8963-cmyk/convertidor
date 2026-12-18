# Difuminar caras · YuNet frente a Human 3.3.6

Medición local del 17 de diciembre de 2026. En la comparación original, «YuNet actual» corresponde a la versión 43. La verificación de la versión 44 está al final.

**Recomiendo conservar YuNet y evaluar 0.50 como umbral inicial con revisión manual.** En 160 fotos recuperó 193 caras adicionales de 1,591 con IoU ≥ 0.3 frente al 0.65 actual. Supuso 1.89 falsas alarmas por foto frente a 0.80 a IoU ≥ 0.5. Para fotos de grupo ofrecería una búsqueda opcional en cuatro recortes además de la foto completa. Reservaría el umbral 0.35 para una revisión más laboriosa. No integraría Human como detector principal ni como segunda pasada.

**Ninguna configuración garantiza anonimato.** Con 0.50 todavía quedaron 703 caras sin correspondencia a IoU ≥ 0.3. Una caja con esa coincidencia puede dejar ojos o boca visibles. Como comprobación adicional, solo en 82 de 160 fotos una caja cubría al menos el 90 % de cada cara anotada. Conviene conservar la edición manual y revisar al tamaño original antes de exportar. No se evaluó la irreversibilidad del efecto de difuminado.

## Resultados en 640 px

Porcentajes sobre todas las caras válidas. P, R, F1 y falsos positivos (FP) usan IoU ≥ 0.5. **R30** es la exhaustividad a IoU ≥ 0.3. La última columna cuenta caras con ≥90 % de su área dentro de alguna caja, incluso si cubre varias caras o mucho fondo. Penalizar cajas amplias con IoU y premiarlas con cobertura muestra por qué hacen falta ambas medidas.

| Método | P | R | F1 | R30 | FP/foto | Caras cubiertas |
|---|---:|---:|---:|---:|---:|---:|
| YuNet actual, 1 o 4 hilos |82.5|38.0|52.1|43.7|0.80|611|
| YuNet 0.60 |78.0|40.5|53.3|48.3|1.14|661|
| YuNet 0.55 |75.0|43.0|54.7|52.1|1.43|707|
| **YuNet 0.50** |70.1|44.8|54.6|**55.8**|1.89|748|
| YuNet 0.45 |65.3|45.8|53.9|57.8|2.42|770|
| YuNet 0.40 |60.0|47.1|52.8|60.8|3.12|804|
| YuNet 0.35 |54.0|47.9|50.8|63.2|4.06|831|
| YuNet 0.65 con recortes |79.6|54.1|64.4|61.5|1.38|884|
| Recortes + 0.50 |74.5|55.2|63.4|63.7|1.88|912|
| Human base / back |8.4|4.3|5.7|21.6|4.68|587|
| Human front / short |7.2|1.1|2.0|4.3|1.46|236|
| Human base, escala 1 |38.9|20.0|26.4|29.8|3.12|335|
| Human front, escala 1 |29.1|4.6|7.9|6.3|1.11|138|
| Human full |15.9|3.3|5.4|13.0|1.73|278|

El resultado «Recortes + 0.50» es una simulación. A las cinco pasadas se añaden las cajas de la foto completa con confianza entre 0.50 y 0.65 que no se solapan por encima de IoU 0.3 con el resultado. Con 0.35 en esa combinación se alcanza 67.3 % de R30 y 3.66 FP por foto.

Human se midió aquí con WASM. En las 160 fotos a 640 px y los tres casos extra, WebGL devolvió exactamente las mismas cajas y puntuaciones que WASM para base y front sin giro. Con WASM tampoco cambiaron al activar el giro en ninguno de los cinco modelos. Short y front coincidieron en todas las cajas a esta resolución. El margen predeterminado de 1.4 produce cajas cuadradas grandes. Reducirlo a 1 mejora la coincidencia geométrica, pero reduce la cobertura del rostro. YuNet actual seguido de Human base, descartando cajas nuevas con IoU > 0.3 respecto a las de YuNet, pasó de 695 a 721 aciertos R30 y de 128 a 501 FP. Con escala 1 pasó a 731 aciertos y 456 FP. Bajar a 0.50 en una sola pasada consiguió 888 aciertos y 303 FP.

Los recortes mejoraron el resultado neto, pero sustituyeron algunas cajas buenas al aplicar NMS. Recuperaron 287 caras antes omitidas y perdieron 3 a R30. Aunque subió la cobertura individual, solo 76 imágenes tuvieron todas sus caras cubiertas al 90 %, frente a 78 con el método actual. Las multitudes pesan mucho en los promedios por cara.

## Tamaño y dificultad

Cada celda da **P / R / F1 / R30** en %. Tamaño por altura anotada en la foto original, antes del reescalado. Las bandas de dificultad son excluyentes, tomadas de la primera lista de WIDER que incluye la cara. Se incluyen también 155 caras válidas fuera de las tres listas. Por ello estos resultados no son el AP oficial de WIDER.

| Estrato | YuNet 0.65 | 0.50 | 0.35 | Recortes | Recortes + 0.50 |
|---|---:|---:|---:|---:|---:|
| <32 px (934) | 74.1 / 15.3 / 25.4 / 21.1 | 54.5 / 23.1 / 32.5 / 36.8 | 36.3 / 26.7 / 30.7 / 46.5 | 74.7 / 36.9 / 49.4 / 45.9 | 67.7 / 38.2 / 48.9 / 48.5 |
| 32–95 px (525) | 84.5 / 66.5 / 74.4 / 73.1 | 79.1 / 72.2 / 75.5 / 81.0 | 68.7 / 74.9 / 71.6 / 85.5 | 84.4 / 76.4 / 80.2 / 82.3 | 81.0 / 77.1 / 79.0 / 83.8 |
| ≥96 px (132) | 89.0 / 85.6 / 87.3 / 86.4 | 83.6 / 88.6 / 86.0 / 90.2 | 78.4 / 90.9 / 84.2 / 92.4 | 79.7 / 86.4 / 82.9 / 89.4 | 76.3 / 87.9 / 81.7 / 90.9 |
| Fácil (376) | 79.0 / 77.9 / 78.4 / 82.2 | 67.0 / 80.6 / 73.2 / 85.4 | 52.2 / 83.5 / 64.2 / 90.2 | 69.8 / 81.1 / 75.0 / 86.4 | 63.7 / 82.2 / 71.8 / 87.8 |
| Media (303) | 62.3 / 60.1 / 61.2 / 67.0 | 44.3 / 68.0 / 53.6 / 78.9 | 28.4 / 70.3 / 40.5 / 82.8 | 58.5 / 74.9 / 65.7 / 80.5 | 50.2 / 75.6 / 60.3 / 82.2 |
| Difícil (757) | 54.9 / 17.2 / 26.2 / 24.2 | 43.6 / 26.8 / 33.2 / 43.3 | 29.1 / 31.0 / 30.1 / 54.8 | 65.7 / 42.9 / 51.9 / 53.5 | 58.5 / 44.5 / 50.6 / 56.7 |
| Fuera (155) | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 | 2.8 / 1.9 / 2.3 / 3.2 | 1.9 / 1.9 / 1.9 / 3.2 |

| Estrato | Base / back | Front / short | Full | Base ×1 | Front ×1 |
|---|---:|---:|---:|---:|---:|
| <32 px (934) | 0.0 / 0.0 / 0.0 / 1.8 | — / 0.0 / 0.0 / 0.0 | — / 0.0 / 0.0 / 0.2 | 14.1 / 1.2 / 2.2 / 5.4 | — / 0.0 / 0.0 / 0.0 |
| 32–95 px (525) | 7.3 / 7.4 / 7.4 / 41.7 | — / 0.0 / 0.0 / 0.0 | 12.3 / 3.6 / 5.6 / 21.3 | 34.9 / 38.9 / 36.8 / 58.5 | 100.0 / 0.2 / 0.4 / 1.1 |
| ≥96 px (132) | 11.3 / 22.7 / 15.1 / 81.8 | 7.2 / 13.6 / 9.4 / 51.5 | 19.1 / 25.0 / 21.6 / 70.5 | 66.9 / 78.0 / 72.0 / 88.6 | 28.8 / 54.5 / 37.7 / 72.0 |
| Fácil (376) | 9.7 / 15.7 / 12.0 / 67.6 | 7.7 / 4.8 / 5.9 / 18.1 | 18.2 / 13.8 / 15.7 / 50.3 | 43.1 / 64.4 / 51.7 / 75.3 | 31.2 / 19.4 / 23.9 / 26.9 |
| Media (303) | 2.0 / 3.3 / 2.5 / 24.8 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 5.6 | 15.1 / 21.8 / 17.9 / 48.2 | 0.0 / 0.0 / 0.0 / 0.0 |
| Difícil (757) | 0.0 / 0.0 / 0.0 / 2.0 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.1 | 2.8 / 1.3 / 1.8 / 5.9 | 0.0 / 0.0 / 0.0 / 0.0 |
| Fuera (155) | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 / 0.0 / 0.0 / 0.0 |

Asignación por imagen en orden descendente de confianza a la referencia libre de máxima IoU, repetida para cada corte. Una predicción sin pareja que coincide con una anotación inválida se ignora. Los aciertos heredan el tamaño de la referencia y los FP se asignan por altura predicha. Como un FP carece de dificultad, cada banda cuenta los FP de las fotos donde aparece esa banda y excluye aciertos de otras bandas. Puede contar el mismo FP en varias filas. El guion indica precisión indefinida.

## Protocolo

- [WIDER FACE, validación](https://huggingface.co/datasets/CUHK-CSE/wider_face), copia de CUHK-CSE etiquetada CC BY-NC-ND 4.0. Uso local de evaluación, sin redistribuir fotos ni derivados. [Cajas, atributos y listas de dificultad](https://github.com/biubug6/Pytorch_Retinaface/tree/master/widerface_evaluate/ground_truth) en archivos MAT. Muestreo aleatorio con semilla 336 entre fotos con alguna caja válida. Hay 71 fotos con al menos cuatro anotaciones y 58 caras válidas con iluminación extrema. Se excluyeron 15 cajas inválidas. Las caras pequeñas dominan la muestra. Los umbrales se exploraron en esta misma muestra y deben validarse aparte antes de cambiar la app.
- En `app.js`, `caras4.ejecutar("caras", {}, …)` manda archivos al worker de módulo. El banco usa ese mensaje y el archivo real. `imagenes()` respeta EXIF y selecciona ORT Web 1.22 WASM con un hilo para caras. `detectar()` ajusta el lado largo a 640, alinea arriba a la izquierda en 640 × 640, usa BGR sin normalizar, pasos 8/16/32, puntuación √(cls × obj), corte 0.65, ampliación 1.2, recorte a los bordes y NMS por IoU > 0.3. Se evalúan las cajas que llegan al editor.
- Solo en la respuesta HTTP del banco se varían hilos, corte o recortes. Para 0.40–0.60 se filtran las cajas de 0.35 después de NMS. Es equivalente porque las de menor puntuación nunca suprimen las anteriores. La variante de cinco pasadas usa cuatro hilos, cuatro esquinas del 56 % del ancho y alto, la misma sesión y NMS final tras volver a coordenadas globales.
- [README de Human](https://github.com/vladmandic/human), [wiki de modelos](https://github.com/vladmandic/human/wiki/Models) y [configuración 3.3.6](https://unpkg.com/@vladmandic/human@3.3.6/src/config.ts). Solo `face.detector`, sin filtros, gestos, malla, atención, iris, descripción, emociones, verificación, cuerpo, manos, objetos ni segmentación. Sin reutilizar detecciones entre fotos. Se elevó el máximo de 1 a 500, con confianza 0.2 y NMS 0.1 propios de Human. Se usó `face.box` en píxeles. Base y back usan 256 × 256 y comparten el mismo binario (SHA-256 empieza por `dc9a97fdc50bc432`). Front usa 128 × 128. También se cargaron como detectores los grafos de MediaPipe `facemesh-detection-full` (192 × 192) y `facemesh-detection-short` (128 × 128), sin calcular una malla. La opción `rotation` corrige el recorte tras detectar en `src/face/facemesh.ts`. No busca caras girando el original. FaceBoxes aparece en el repositorio de modelos pero no está conectado a esta ruta de 3.3.6.

## Casos útiles para la app

- En la foto adicional de grupo (160), con nueve caras, YuNet actual, 0.35 y recortes emparejaron seis a R30. Human base encontró cuatro y front ninguna. En la imagen 94, YuNet localizó las tres caras, incluido el perfil izquierdo. Human base encuadró el perfil y el rostro del centro, front ninguno.
- En la 161, con la cabeza inclinada, YuNet encontró la cara. La caja de Human base quedó por debajo de IoU 0.3 y la de front superó el corte. En la 162, un JPEG guardado de lado y marcado con orientación EXIF 6, los dos BlazeFace y YuNet acertaron. Chrome lo abrió como 1024 × 1536. Esto prueba los metadatos, no una foto lateral sin EXIF.
- [Credencial provisional alemana de muestra](https://commons.wikimedia.org/wiki/File:Muster_des_vorlaeufigen_Personalausweises_VS.jpg), documento oficial marcado como dominio público en Commons. Es un facsímil público, sin constancia de escáner físico. A 640 px YuNet, YuNet 0.35, base y front marcaron solo el retrato. Los recortes añadieron seis cajas falsas sobre caracteres de la derecha. No se generaliza a otros documentos.
- Solo las fotos 0–159 entran en los promedios. En `.build-human/salidas/` están las referencias en cian y las predicciones en rojo, sobre los originales orientados. Ejemplos 55 (patinaje), 94 (perfil), 116 (grupo) y 163 (credencial).

## Velocidad y memoria

Chrome estable 158.0.8127.36 en Linux, Puppeteer Core 25.18.1, Deno 2.9.9, Ryzen 5 7430U, 12 procesadores lógicos. Perfil temporal, headless moderno, COOP/COEP/CORP y caché HTTP deshabilitada. El backend automático fue WebGL con ANGLE/SwiftShader por software. Los resultados de este equipo no predicen la velocidad con GPU física ni en móvil.

Tiempos en ms. Cada columna muestra **carga / primera imagen / mediana / p90**. La carga va desde la creación del worker hasta su primer aviso de imagen, o desde la importación de Human hasta terminar `load()`. Es arranque local, sin latencia de Internet. La compilación diferida entra en la primera imagen. Se usan las otras 159 imágenes a 640 y las otras 23 a 1600 para los percentiles por rango más próximo, salvo donde se indica una muestra menor. Una corrida por variante, con posible contención entre procesos de Chrome en las tandas adicionales. Son cifras orientativas.

Se generaron entradas PNG idénticas para ambos a partir de los mismos JPEG por tamaño, fuera del cronómetro. Se incluyen decodificación, lienzo, inferencia y cajas. Se cronometró el worker entre avisos consecutivos, con liberación de la sesión incluida en el último. Los 1600 px son de entrada a la herramienta. El modelo de YuNet sigue recibiendo 640. No se cronometró la interfaz ni el difuminado.

| Método | 640 px | 1600 px |
|---|---:|---:|
| YuNet 1 hilo | 397.8 / 165.9 / 99.0 / 109.3 | 376.4 / 183.5 / 139.7 / 146.0 |
| YuNet 4 hilos | 423.3 / 124.7 / 59.4 / 74.4 | 449.8 / 177.2 / 108.1 / 116.9 |
| YuNet 0.35, 1 hilo | 382.1 / 151.4 / 96.2 / 105.0 | 381.2 / 186.0 / 143.4 / 150.8 |
| YuNet con recortes, 4 hilos | 379.4 / 333.7 / 232.7 / 263.1 | 477.0 / 454.7 / 334.5 / 416.7 |
| WebGL base | 197.1 / 2804.8 / 787.6 / 989.6 | 251.0 / 2658.1 / 1040.5 / 1316.1 |
| WebGL base con giro (12 fotos) | 718.3 / 5193.3 / 2136.9 / 2412.4 | 180.2 / 2308.6 / 990.7 / 1199.8 |
| WebGL front | 167.9 / 2481.7 / 467.5 / 858.1 | 1124.0 / 2944.8 / 479.0 / 627.8 |
| WebGL front con giro (12 fotos) | 309.7 / 6473.4 / 842.3 / 1178.2 | 181.6 / 2709.5 / 533.1 / 658.7 |
| WebGL back (12 fotos) | 234.7 / 5693.1 / 1328.6 / 2436.2 | 199.5 / 2300.7 / 1045.0 / 1236.3 |
| WebGL back con giro (12 fotos) | 480.4 / 6549.7 / 1971.3 / 2460.4 | 244.4 / 2272.6 / 978.3 / 1327.5 |
| WASM base | 244.3 / 140.4 / 58.4 / 106.3 | 240.7 / 257.1 / 186.7 / 228.2 |
| WASM base con giro | 223.4 / 146.0 / 78.9 / 207.8 | 233.7 / 347.8 / 311.4 / 606.7 |
| WASM back | 225.8 / 126.0 / 60.3 / 103.7 | 250.7 / 287.5 / 165.8 / 251.9 |
| WASM back con giro | 226.1 / 142.8 / 82.9 / 198.8 | 230.7 / 331.4 / 299.5 / 694.1 |
| WASM front | 232.8 / 95.6 / 37.4 / 46.2 | 221.1 / 225.9 / 131.6 / 165.8 |
| WASM front con giro | 231.0 / 126.8 / 46.2 / 70.2 | 270.2 / 310.8 / 179.6 / 329.9 |
| WASM full | 423.6 / 821.0 / 182.0 / 463.5 | 322.9 / 425.1 / 196.9 / 255.0 |
| WASM full con giro | 378.0 / 195.2 / 174.8 / 513.7 | 298.6 / 416.4 / 299.3 / 526.3 |
| WASM short | 662.5 / 592.4 / 133.3 / 338.4 | 333.6 / 298.5 / 176.3 / 252.8 |
| WASM short con giro | 400.7 / 463.7 / 60.0 / 136.1 | 264.2 / 500.3 / 185.6 / 367.2 |
| WASM base ×1 | 249.6 / 148.4 / 61.3 / 110.9 | 247.7 / 274.0 / 164.5 / 217.4 |
| WASM front ×1 | 239.0 / 96.8 / 39.6 / 47.6 | 240.3 / 208.1 / 152.4 / 181.7 |

Con un hilo y con cuatro se obtuvieron exactamente las mismas cajas y puntuaciones de YuNet a 640. El worker de producción fija un hilo aunque haya aislamiento. Las variantes de cuatro solicitan `min(4, hardwareConcurrency)`. No se contó la ocupación simultánea de los núcleos. El primer intento de cinco pasadas a un hilo terminó con señal 15 sin entregar resultados. Se repitió con cuatro. Las corridas completas terminaron sin errores por foto.

`performance.memory.usedJSHeapSize` al terminar dio alrededor de 33 MiB para Human base WASM a 640 y 65 MiB a 1600. La página de YuNet mostró menos de 1 MiB porque el trabajo ocurre en otro hilo. Esta API excluye memoria del worker y no refleja bien texturas, memoria lineal WASM ni picos. No sirve para ordenar el consumo total.

## Peso y licencias

Bytes en disco y suma de gzip por archivo a nivel 9, sin mapas, ejemplos ni otros modelos. El módulo ESM ya incorpora TF.js. Con WebGL y el modelo base, Human sumaría **2,685,841 bytes (805,310 gzip)**. Eliminar solo YuNet ahorraría 203,132 gzip, pues otras herramientas usan ORT.

| Recurso | Bytes | gzip |
|---|---:|---:|
| YuNet |232589|203132|
| ORT WASM compartido, JS + MJS + WASM sin JSEP |11279369|2894868|
| human.esm.js con TF.js 4.22.0 |2067875|469333|
| blazeface JSON + BIN |617966|335977|
| blazeface-back |617971|335987|
| blazeface-front |453767|248282|
| facemesh-detection-full |1214626|544403|
| facemesh-detection-short |274047|193800|
| TF.js WASM SIMD con hilos |435643|140860|
| TF.js WASM, las tres variantes juntas |1171360|395006|

- [Human](https://unpkg.com/@vladmandic/human@3.3.6/LICENSE) y [repositorio de modelos](https://github.com/vladmandic/human-models/blob/main/LICENSE) indican MIT. [TF.js](https://github.com/tensorflow/tfjs/blob/master/LICENSE) usa Apache-2.0. YuNet y ONNX Runtime incluyen licencias MIT locales en `lib/fase4/`.
- Para base, back y front, la wiki identifica BlazeFace de MediaPipe. Para full y short, los JSON identifican igualmente a Google MediaPipe como origen y a Vlad Mandic como conversor. [MediaPipe](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) publica el proyecto bajo Apache-2.0. La [wiki](https://github.com/vladmandic/human/wiki/Models) remite cada modelo a su licencia original. No encontré una licencia de pesos individual vinculada inequívocamente a cada binario convertido. Antes de redistribuirlos verificaría esa cadena y conservaría licencias, atribuciones y avisos aplicables. La licencia MIT del código por sí sola no resuelve la de los pesos.

## Repetir en local

El banco acepta nombres de métodos como argumentos para repetir una selección. Por ejemplo, `Y Y4 Y35 Y5 base_0 front_1_wasm`. En Human, el primer número activa (1) o desactiva (0) la rotación. El sufijo `_wasm` fuerza ese backend y `_wasm_1` además fija la escala a 1.

Desde la raíz, con Python 3, SciPy, Pillow, Deno y Chrome. Los recursos se guardan únicamente en la carpeta local ignorada. El extractor de la muestra requiere el ZIP de validación y los MAT, sin extraer toda la colección.

```sh
mkdir -p .build-human/salidas
cd .build-human
curl -fLsS https://registry.npmjs.org/@vladmandic/human/-/human-3.3.6.tgz -o human.tgz
tar xf human.tgz
modelos=https://raw.githubusercontent.com/vladmandic/human-models/bc66dc53bac03c96d35a7e6daaf717e72f3985f5/models
for m in blazeface-back blazeface-front facemesh-detection-full facemesh-detection-short; do
  for ext in json bin; do
    curl -fLsS "$modelos/$m.$ext" -o "package/models/$m.$ext"
  done
done
mkdir -p wasm
curl -fLsS https://registry.npmjs.org/@tensorflow/tfjs-backend-wasm/-/tfjs-backend-wasm-4.22.0.tgz |
  tar xz -C wasm --strip-components=2 --wildcards 'package/dist/*.wasm'
curl -fLsS https://huggingface.co/datasets/CUHK-CSE/wider_face/resolve/main/data/WIDER_val.zip -o WIDER_val.zip
for d in easy medium hard; do
  curl -fLsS "https://raw.githubusercontent.com/biubug6/Pytorch_Retinaface/master/widerface_evaluate/ground_truth/wider_${d}_val.mat" -o "$d.mat"
done
curl -fLsS https://upload.wikimedia.org/wikipedia/commons/e/e0/Muster_des_vorlaeufigen_Personalausweises_VS.jpg -o 163.jpg
python3 - <<'PY'
from scipy.io import loadmat
from PIL import Image
import zipfile,json,random,io
ms=[loadmat(d+'.mat') for d in ('easy','medium','hard')]
m=ms[0]
fotos=[]
for i,e in enumerate(m['event_list'][:,0]):
 for j,f in enumerate(m['file_list'][i,0][:,0]):
  def campo(k):return m[k+'_list'][i,0][j,0]
  cajas=[]
  for n,b in enumerate(campo('face_bbx')):
   if min(b[2:])<=0:continue
   d=next((k for k,a in enumerate(ms) if n+1 in a['gt_list'][i,0][j,0]),3)
   cajas.append([*map(int,b),d,int(campo('invalid_label')[n,0]),int(campo('pose_label')[n,0]),int(campo('illumination_label')[n,0])])
  if any(not b[5] for b in cajas): fotos.append(dict(ruta='WIDER_val/images/'+e[0]+'/'+f[0]+'.jpg',gt=cajas))
random.Random(336).shuffle(fotos)
lote=fotos[:160]
for condicion in [lambda b:len(b)>=6 and min(x[3] for x in b)>45,lambda b:len(b)==1 and b[0][6] and b[0][3]>120,lambda b:len(b)==1 and b[0][3]>200 and not b[0][6]]:
 lote.append(next(x for x in fotos[160:] if condicion(x['gt'])))
z=zipfile.ZipFile('WIDER_val.zip')
for i,a in enumerate(lote):
 data=z.read(a['ruta'])
 im=Image.open(io.BytesIO(data))
 a['w'],a['h']=im.size
 if i==162:
  ex=Image.Exif();ex[274]=6
  im.transpose(Image.Transpose.ROTATE_90).save(str(i)+'.jpg',quality=98,exif=ex)
 else:open(str(i)+'.jpg','wb').write(data)
json.dump(lote,open('datos.json','w'))
PY
cd ..
deno run -A --no-lock pruebas/caras-banco.ts
deno run -A --no-lock pruebas/caras-banco.ts credencial
deno run -A --no-lock pruebas/caras-banco.ts resumen
cd .build-human
python3 - <<'PY'
from PIL import Image,ImageOps,ImageDraw
import json,glob,os
fotos=json.load(open('datos.json'))
os.makedirs('salidas',exist_ok=True)
for ruta in glob.glob('*-640.json'):
 filas=json.load(open(ruta))['filas']
 for j,fila in enumerate(filas):
  i=163 if ruta.startswith('credencial-') else j
  if i not in [0,1,5,7,11,31,55,90,94,116,131,144,160,161,162,163]:continue
  im=ImageOps.exif_transpose(Image.open(str(i)+'.jpg')).convert('RGB')
  w,h=im.size
  d=ImageDraw.Draw(im)
  if i<163:
   for x,y,a,b,_,inv,*_ in fotos[i]['gt']:
    if not inv:d.rectangle((x,y,x+a,y+b),outline='cyan',width=2)
  for x,y,a,b,s in fila['cajas']:
   if a>0 and b>0:d.rectangle((x*w,y*h,(x+a)*w,(y+b)*h),outline='#ff3060',width=3)
  im.save('salidas/'+str(i)+'-'+ruta[:-5]+'.jpg',quality=93)
PY
cd ..
```

## Aplicado en la app (VERSION 44)

`deno run -A --no-lock pruebas/caras-banco.ts Y` mide el worker sin modificar y muestra los resultados en consola. Se usaron las mismas 160 fotos (1,591 caras válidas) a cada tamaño en Chrome con aislamiento y cuatro hilos solicitados. Se mantuvieron el umbral 0.65 y el NMS global por puntuación con IoU 0.3.

| Lado largo | Pasadas | Aciertos con IoU ≥ 0.3 | R30 | FP/foto con IoU ≥ 0.5 | Mediana | p90 |
|---|---:|---:|---:|---:|---:|---:|
| 640 px | 1 | 695 | 43.7 % | 0.80 | 67.6 ms | 100.1 ms |
| 1600 px | 5 | 1,010 | 63.5 % | 1.37 | 277.4 ms | 420.6 ms |

Los tiempos por foto excluyen la primera. Hasta 640 px se conserva la pasada única. Por encima se añaden las cuatro esquinas del 56 %. El 61.5 % del ensayo original se obtuvo forzando recortes a 640 px. Aquí también cambia la resolución de entrada, así que la diferencia entre filas no aísla el efecto de los recortes.
