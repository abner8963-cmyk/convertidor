# Banco de «Quitar fondo»

**Decisión propuesta.** Conservar MODNet como opción rápida y evaluar ISNet quint8 como modo general bajo demanda. En WASM, el modo general añade 44,35 MB de pesos y tarda 18,36 s en caliente de mediana. Reemplazar MODNet trasladaría ese coste a todos los recortes.

Medición en la rama `prueba-quitar-fondo`. La unidad MB equivale a 1 000 000 de bytes y MiB a 1 048 576 bytes.

## Licencias y procedencia

| Componente | Licencia aplicable | Evidencia |
|---|---|---|
| Código de `@imgly/background-removal@1.7.0` | AGPL-3.0 | Licencia incluida en el paquete. Permite el uso comercial con las obligaciones de la AGPL, incluida la disponibilidad del código fuente correspondiente cuando aplique. [Licencia del paquete](https://unpkg.com/@imgly/background-removal@1.7.0/LICENSE.md) |
| Peso `isnet` (FP32) | MIT | Aviso del paquete para el **modelo** ISNET y ficha de modelos de IMG.LY. El SHA-256 completo coincide con el de `onnx/model.onnx` del repositorio de pesos. [Aviso](https://unpkg.com/@imgly/background-removal@1.7.0/ThirdPartyLicenses.json) · [Pesos MIT](https://huggingface.co/imgly/isnet-general-onnx/blob/main/onnx/model.onnx) |
| Peso `isnet_fp16` | MIT | Misma declaración para el modelo. El SHA-256 coincide con `onnx/model_fp16.onnx`. [Aviso](https://unpkg.com/@imgly/background-removal@1.7.0/ThirdPartyLicenses.json) · [Pesos MIT](https://huggingface.co/imgly/isnet-general-onnx/blob/main/onnx/model_fp16.onnx) |
| Peso `isnet_quint8` | MIT según IMG.LY | El aviso identifica ISNET con `type: model` y MIT para el paquete que distribuye esta variante. El binario coincide con el puntero LFS público de IMG.LY y con todos los fragmentos del manifiesto 1.7.0. El aviso agrupa las variantes bajo ISNET. [Aviso](https://unpkg.com/@imgly/background-removal@1.7.0/ThirdPartyLicenses.json) · [Peso cuantizado](https://github.com/imgly/background-removal-js/blob/main/bundle/models/isnet_quint8) |
| ONNX Runtime Web | MIT | Licencia y avisos de dependencias en el paquete y en `lib/fase4`. [Licencia de ORT](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) |

Las tres variantes tienen declaración de licencia permisiva de su distribuidor. MIT permite uso comercial y redistribución conservando el aviso. El proyecto original DIS declara Apache-2.0 para su código y su métrica. Su conjunto de datos DIS5K tiene condiciones no comerciales. Sigue abierta la consulta al autor sobre la licencia del checkpoint original `isnet-general-use.pth`. La declaración comercialmente permisiva encontrada corresponde a los binarios de IMG.LY. Queda pendiente confirmar con IMG.LY la cadena de autorización desde el checkpoint original si se requiere certeza antes de redistribuir. [README de DIS](https://github.com/xuebinqin/DIS#license) · [Términos de DIS5K](https://github.com/xuebinqin/DIS/blob/main/DIS5K-Dataset-Terms-of-Use.pdf) · [Consulta sobre el checkpoint original](https://github.com/xuebinqin/DIS/issues/150)

SHA-256 de los pesos completos medidos.

| Variante | SHA-256 |
|---|---|
| `isnet_quint8` | `d1ca3535c21b53d08fa3b640e5949389f82e764f6376a0502d44982c35cae482` |
| `isnet_fp16` | `2eb4b5dda7ec41c617e59706e5aafa1f978c9a5f983d2518d9f0ae4d6eb04f20` |
| `isnet` | `cc2c9f5c1751b9737cb81e708ff0c5e9542c2205daed22418a4fd2ab5d4c481a` |

Los pesos se descargaron como binarios de Git LFS de IMG.LY. Cada intervalo reconstruido coincidió en longitud y SHA-256 con el manifiesto CDN 1.7.0. Los fragmentos de ORT sí se descargaron del CDN. [Binarios de IMG.LY](https://github.com/imgly/background-removal-js/tree/main/bundle/models) · [Manifiesto](https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/resources.json)

## Descarga y alojamiento

| Recurso | Bytes | MB | MiB | Fragmentos del CDN |
|---|---:|---:|---:|---:|
| MODNet del repo | 25 888 640 | 25,89 | 24,69 | 2 en el repo |
| `isnet_quint8` | 44 348 940 | 44,35 | 42,29 | 11 |
| `isnet_fp16` | 88 152 708 | 88,15 | 84,07 | 22 |
| `isnet` | 176 149 806 | 176,15 | 167,99 | 42 |
| WASM CPU, CDN de IMG.LY 1.7.0 | 11 819 815 | 11,82 | 11,27 | 3 |
| WASM JSEP, CDN de IMG.LY 1.7.0 | 23 013 109 | 23,01 | 21,95 | 6 |
| WASM CPU, paquete npm de ORT 1.21.0 | 12 666 427 | 12,67 | 12,08 | — |
| WASM JSEP, paquete npm de ORT 1.21.0 | 23 914 392 | 23,91 | 22,81 | — |
| WASM CPU, ORT 1.22.0 del repo | 11 210 254 | 11,21 | 10,69 | — |
| WASM JSEP, ORT 1.22.0 del repo | 21 872 216 | 21,87 | 20,86 | — |

Los tamaños son de archivos descargados o locales, sin compresión HTTP. Cada ruta de ejecución usa su propio WASM. JSEP es la compilación usada para WebGPU. Los cargadores `.mjs` del CDN pesan 25 539 B (CPU) y 49 241 B (JSEP). Los del npm de ORT pesan 26 583 B y 53 602 B. El paquete de IMG.LY declara ORT 1.21.0 como dependencia par, y busca el WASM y su cargador por separado en el manifiesto de recursos. Los binarios del CDN difieren de los del tarball de ORT. [Paquete 1.7.0](https://unpkg.com/@imgly/background-removal@1.7.0/package.json) · [Manifiesto 1.7.0](https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/resources.json)

**Autohospedaje viable.** Cloudflare Workers limita cada archivo estático a 25 MiB. Los tres ISNet enteros exceden ese límite y FP32 excede además el tope de 100 MiB por archivo de GitHub. Los fragmentos originales de hasta 4 MiB ya sirven para ambos destinos. Con el esquema local de 20 000 000 B por parte, serían 3, 5 y 9 partes respectivamente. Conviene conservar un manifiesto versionado y verificar los SHA-256, siguiendo el mecanismo de MODNet. Los WASM de la tabla caben enteros. GitHub Pages también limita el sitio publicado a 1 GB. [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Archivos en GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) · [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

El banco utiliza la API directa de ORT 1.22.0 y sus pares JS/WASM existentes. Así se prueba la reutilización de ORT para los modelos ONNX sin depender del cargador de IMG.LY. La API completa de IMG.LY permite apuntar `publicPath` al manifiesto autohospedado. Esa vía requiere validar su combinación de importaciones y cargadores. Mezclar el JS de una versión con el WASM de otra introduce una dependencia de un ABI interno. [Documentación de despliegue de ORT Web](https://onnxruntime.ai/docs/tutorials/web/deploy.html)

## Método

- Chrome headless 158 en Linux, Ryzen 5 7430U, 12 hilos lógicos. Servidor Deno en `127.0.0.1:8794`, con COOP y COEP, y WASM con un hilo, como el worker actual. Los paquetes y pesos se descargaron al temporal. Las inferencias se ejecutaron dentro de Chrome.
- El conjunto privado tiene 10 archivos, de los cuales 8 son imágenes y 2 son PDF. Las imágenes se numeraron por el orden de sus nombres, como I1–I8. Para P1, P2, P3 y P5 se generaron gráficos de prueba de libre reutilización, dedicados al dominio público. P4 es una foto NASA de una persona de cuerpo entero, en dominio público en EE. UU. [NASA, AS11-40-5903](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11_eva_thumbs.html) · [Archivo usado para P4](https://commons.wikimedia.org/wiki/File:Aldrin_Apollo_11_original.jpg)
- MODNet ejecuta las funciones de producción en un worker, a 512 px en el lado mayor con el redondeo local. ISNet usa el tamaño fijo de 1024 × 1024 y la normalización de IMG.LY. Para ISNet se usó el remuestreo de Canvas como aproximación al camino de IMG.LY. [Preprocesamiento de IMG.LY](https://github.com/imgly/background-removal-js/tree/main/packages/web/src)
- Cada combinación de imagen y modelo recibe un contexto y worker nuevos. «Frío» incluye la transferencia sin caché desde localhost del motor y el modelo, verificación, sesión, decodificación, inferencia, composición y PNG. «Caliente» repite la misma imagen conservando el worker y la sesión, como en un lote. La app de hoy crea otra sesión para una operación nueva. La descarga aquí mide el servidor local, por lo que el tiempo por Internet dependerá de la conexión. A 20 Mbit/s, 44,35 MB de pesos suponen unos 18 s solo de transferencia.
- La memoria se aproxima con el pico incremental de RSS de los procesos renderizadores sobre su línea base, muestreado cada 75 ms durante el par frío/caliente. Incluye la sesión y los búferes de imagen, con posibles páginas compartidas en la suma. La memoria del proceso GPU queda fuera. Las miniaturas PNG sobre damero se guardan a 320 × 220 en el temporal y se inspeccionan visualmente.

## Resultados

Cada celda muestra segundos en frío / segundos en caliente / pico incremental en MiB. El guion indica una combinación sin medición. MODNet y quint8 pasaron por las 13 imágenes. FP16 y FP32 se limitaron a I2, P3 y P5 por su coste de descarga.

| Modelo | Imágenes | Peso | Mediana frío / caliente / RSS | Picos RSS |
|---|---:|---:|---:|---:|
| `MODNet` | 13 | 25,89 MB | 2,72 / 1,87 / 306 | 666 MiB |
| `isnet_quint8` | 13 | 44,35 MB | 19,90 / 18,36 / 1001 | 1266 MiB |
| `isnet_fp16` | 3 | 88,15 MB | 23,59 / 21,40 / 1038 | 1048 MiB |
| `isnet` | 3 | 176,15 MB | 23,35 / 20,50 / 1123 | 1126 MiB |

| ID | Tipo | MODNet | ISNet quint8 | ISNet FP16 | ISNet FP32 |
|---|---|---:|---:|---:|---:|
| I1 | Documento | 4,18 / 2,76 / 306 | 19,16 / 15,31 / 1001 | — | — |
| I2 | Ave | 2,45 / 1,63 / 276 | 18,44 / 17,36 / 998 | 26,33 / 21,47 / 1048 | 23,38 / 20,60 / 1126 |
| I3 | Captura | 1,71 / 0,98 / 510 | 17,84 / 16,73 / 1215 | — | — |
| I4 | Cartel | 2,86 / 2,07 / 561 | 19,01 / 17,85 / 1196 | — | — |
| I5 | Grupo de personas | 2,87 / 1,94 / 417 | 19,90 / 19,12 / 1022 | — | — |
| I6 | Grupo de personas | 2,15 / 1,37 / 422 | 20,31 / 18,33 / 1120 | — | — |
| I7 | Cartel | 2,46 / 1,66 / 302 | 21,36 / 18,00 / 1000 | — | — |
| I8 | Paisaje | 2,56 / 1,66 / 285 | 22,73 / 19,25 / 1009 | — | — |
| P1 | Objeto sobre fondo liso | 2,72 / 1,88 / 297 | 20,44 / 18,77 / 975 | — | — |
| P2 | Animal ilustrado | 2,78 / 1,86 / 292 | 19,60 / 18,36 / 979 | — | — |
| P3 | Producto ilustrado | 2,72 / 1,87 / 287 | 22,59 / 18,54 / 979 | 23,42 / 21,35 / 1035 | 23,35 / 20,50 / 1123 |
| P4 | Persona de cuerpo entero | 3,67 / 2,87 / 666 | 20,33 / 19,31 / 1266 | — | — |
| P5 | Logo | 2,72 / 1,88 / 314 | 19,73 / 18,45 / 976 | 23,59 / 21,40 / 1038 | 23,34 / 20,40 / 1114 |

En el banco completo, quint8 tardó 7,3 veces más en frío y 9,8 veces más en caliente que MODNet, comparando medianas. La transferencia local del modelo y el WASM tuvo una mediana de 0,29 s con MODNet y de 0,45 s con quint8. Inferencia y codificación dominan estos tiempos en localhost.

### Calidad visual

| ID | MODNet | ISNet quint8 |
|---|---|---|
| I1 | Casi vacío. | Conserva parte del dibujo y texto, con transparencias irregulares. |
| I2 | Pierde el ave y deja fragmentos de ramas. | Conserva el ave. Quedan una rama y un halo en la parte baja. |
| I3 | Casi vacío. | Recupera fragmentos tenues de la interfaz. La captura queda ilegible. |
| I4 | Aísla algunos adornos. | Recupera más figuras y texto, pero fragmenta el cartel. |
| I5 | Retiene solo el borde de una persona y fragmentos. | Recupera gran parte del grupo, junto con sillas que compiten por el primer plano. |
| I6 | Separa parte del grupo pero deja huecos y cabezas sueltas. | Mantiene sujetos de ambos lados. Deja restos de mesa y semitransparencia en el sujeto derecho. |
| I7 | Aísla la ilustración central. | Retiene la ilustración y bloques de texto dispersos. |
| I8 | Casi vacío. | Elige parte de la vegetación, con restos y huecos en los tallos. |
| P1 | Recorta bien la taza y el hueco del asa. | Mantiene cuerpo y asa con un velo alrededor. |
| P2 | Buena silueta del animal ilustrado. | Silueta igualmente bien definida. |
| P3 | Conserva el envase y una fracción de la sombra. El hombro pierde opacidad. | Conserva el envase, con moteado visible en fondo y sombra. |
| P4 | Conserva la figura entera y deja un resto pequeño en el borde inferior. | Conserva la figura entera y elimina ese resto. |
| P5 | Pierde gran parte del círculo y los trazos interiores. | Conserva el círculo y los trazos, con residuo tenue de fondo y detalle pequeño debilitado. |

FP16 y FP32 conservaron casi la misma silueta del ave de I2, incluida la rama. En P3 eliminaron el moteado de quint8 y dejaron una sombra suave. En P5 limpiaron el residuo del fondo con trazos similares entre sí. El error absoluto medio normalizado entre las miniaturas sobre damero de FP16 y FP32 fue como máximo 0,000025 en la muestra, medido con ImageMagick. La métrica compara ambas composiciones, sin máscara de referencia.

La hoja de contactos de las 13 imágenes está en `/tmp/navaja-fondo/contactos-quitar-fondo.png`. Contiene tres columnas en el orden original, MODNet, ISNet quint8. Los PNG individuales y los datos por ejecución están en `/tmp/navaja-fondo/banco.usTuaM/wasm/`. Los casos con múltiples sujetos, documentos o fondos con mucho detalle muestran la diferencia entre elegir un primer plano y conservar todo el contenido relevante.

### WebGPU por software

Chrome headless expuso SwiftShader como adaptador de software. Se forzó la ruta WebGPU con el ORT JSEP del repo en P3. El worker de producción excluye adaptadores de software. Las cifras caracterizan este entorno y sirven para comparar fallos y coste dentro de la prueba local.

| Modelo | Frío | Caliente | Pico RSS de renderizadores | Resultado |
|---|---:|---:|---:|---|
| MODNet | 69,04 s | 57,35 s | 398 MiB | Recorte similar a WASM. |
| ISNet quint8 | 44,79 s | 41,32 s | 1193 MiB | Conserva el envase y vuelve a dejar moteado. |
| ISNet FP16 | 3,77 s | 0,40 s | 731 MiB | Fallo visual. La miniatura coincide píxel por píxel con el damero vacío. |
| ISNet FP32 | Agotó el tiempo | — | — | Sin recorte tras el límite de 120 s por inferencia. |

La salida de FP16 invalida esos tiempos como medida de un recorte útil. En las ejecuciones válidas de P3, WebGPU por software fue más lento que WASM. Una prueba con GPU física queda pendiente. Los resultados por software están en `/tmp/navaja-fondo/banco.usTuaM/webgpu/`.

## Opciones de integración

Los totales aproximan la descarga de pesos y WASM en frío. Los números entre paréntesis corresponden a los pesos solos cuando ya está en caché el motor de la misma ruta.

| Opción | Primera descarga WASM | Primera descarga WebGPU | Consecuencia |
|---|---:|---:|---|
| Solo MODNet, como hoy | 37,10 MB (25,89 MB) | 47,76 MB (25,89 MB) | Menor coste y latencia. Los objetos se recortan de forma irregular. |
| Sustituir MODNet por un solo modelo `isnet_quint8` | 55,56 MB (44,35 MB) | 66,22 MB (44,35 MB) | Una sola opción. Cada recorte, incluso rápido o sencillo, paga el coste de ISNet. |
| «Personas» con MODNet y «Objetos y todo lo demás» con `isnet_quint8` | 37,10 MB o 55,56 MB según el primer modo. Ambos suman 81,45 MB. | 47,76 MB o 66,22 MB. Ambos suman 92,11 MB. | Carga perezosa. Quien use solo Personas paga el coste actual. Cambiar de modo descarga el otro peso. |
| Un solo ISNet de mayor precisión | FP16 99,36 MB, FP32 187,36 MB | FP16 110,02 MB, FP32 198,02 MB | Menos viable en conexiones lentas. Queda sujeto a soporte del proveedor de ejecución. |

Las cifras WebGPU son tamaños de recursos y presuponen que el proveedor puede ejecutar el modelo. Una caída a WASM puede añadir 11,21 MB del motor CPU si falta en caché. En una integración posterior se podrían mantener los archivos versionados bajo `lib/fase4/`, donde el service worker ya cachea recursos a demanda. La interfaz podría pasar el modo elegido al worker y conservar el flujo actual de vista previa y exportación. En modo directo seguirían usándose los pares `.mjs` y `.wasm` de 1.22.0.

### Recomendación

Mantener **MODNet como modo inicial para «Personas»**. En una siguiente fase, probar `isnet_quint8` como modo explícito **«Objetos y todo lo demás»**, descargado bajo demanda y usando el ORT del repo. Así se conserva la respuesta rápida de la ruta de personas y se gana cobertura en ejemplos como el ave y el logo. El coste de abrir el modo general es **44,35 MB adicionales** con ORT en caché o **55,56 MB** en un primer uso WASM. La mediana de **18,36 s en caliente** y el pico de **1 266 MiB adicionales** justifican un piloto en equipos modestos antes de ofrecerlo por defecto.

Como generalista único, quint8 obligaría a pagar esa latencia incluso donde MODNet ya recorta bien. FP16 limpia defectos visibles en la muestra de producto, pero duplica la descarga de pesos frente a quint8. Descartar FP32 para la integración propuesta. Lleva el primer uso WASM a 187,36 MB y en la muestra dio recortes casi idénticos a FP16. La captura y los carteles muestran que «Objetos y todo lo demás» seguiría buscando elementos salientes y podría cortar contenido que el usuario quisiera conservar.

## Reproducción

El banco está en [quitar-fondo-banco.ts](quitar-fondo-banco.ts). Usa un temporal nuevo debajo de `/tmp/navaja-fondo/`, con `resources.json` de IMG.LY 1.7.0 en la raíz, los fragmentos binarios en `chunks/<name>` según ese manifiesto y las imágenes de prueba libres en `publicas/`. Si un fragmento CDN no está accesible, se puede reconstruir cortando el archivo homónimo de [Git LFS de IMG.LY](https://github.com/imgly/background-removal-js/tree/main/bundle/models) en los intervalos `offsets` del manifiesto (inicio inclusivo, fin exclusivo). Cada fragmento se verifica antes de incorporarlo al modelo.

```bash
deno run -A pruebas/quitar-fondo-banco.ts /tmp/navaja-fondo/banco.XXXXXX /opt/google/chrome/chrome wasm
```

El cuarto argumento permite escoger modelos separados por comas y el quinto escoger IDs. `NAVAJA_REANUDAR=1` reusa las combinaciones completadas del mismo directorio. En el temporal de esta medición quedan los originales libres, sus fuentes SVG, los logs, los PNG y el registro por imagen. El servidor pertenece al proceso Deno del banco y se cierra al terminar el proceso. Para interrumpir una ejecución en segundo plano, usa el PID específico de ese proceso.

## Integración

«Personas» es la opción predeterminada y usa MODNet. «Objetos y todo lo demás» usa ISNet quint8 con una entrada RGB de 1024 × 1024, normalización `(canal - 128) / 256` y alfa de 8 bits reescalado al tamaño original. Ambos modos admiten imágenes de hasta 20 megapíxeles y 8192 px por lado, vista previa y PNG con fondo transparente, blanco o de color.

| Modo | Pesos | Tamaños de las partes (bytes) | Pesos + WASM CPU |
|---|---:|---|---:|
| Personas | 25 888 640 B | 20 000 000 y 5 888 640 | 37,10 MB |
| Objetos y todo lo demás | 44 348 940 B | 20 000 000, 20 000 000 y 4 348 940 | 55,56 MB |

Cada archivo queda por debajo de 25 MiB. El service worker v42 sirve los pesos desde la caché de fase 4 cuando están disponibles. El worker de imágenes guarda cada parte tras verificar su tamaño y SHA-256, y verifica el hash del modelo completo antes de crear la sesión. La descarga se inicia al procesar con el modo elegido.

Los tiempos de abajo son medianas de I2, I6 y P4 en Chrome headless 158 (Ryzen 5 7430U, 12 hilos lógicos, `crossOriginIsolated = true`), con ONNX Runtime Web 1.22.0. Cada sesión procesó un lote de tres imágenes. Los tiempos por imagen incluyen el tensor, la inferencia, la composición y el PNG. La inicialización incluye la carga local de recursos y la creación de la sesión.

| Modelo | 1 hilo | 4 hilos | 12 hilos | Inicialización con 4 hilos |
|---|---:|---:|---:|---:|
| MODNet | 1,67 s | 0,67 s | 0,75 s | 0,82 s |
| ISNet quint8 | 17,93 s | 5,57 s | 5,15 s | 1,30 s |

Se usa WASM con hasta cuatro hilos para limitar el uso de CPU en equipos modestos. Chrome ejecutó los hilos de ORT desde el worker y se comprobó la caída a uno sin aislamiento. MODNet conserva la ruta WebGPU para adaptadores físicos e ISNet usa WASM. Las cifras provienen de escritorio. Queda pendiente medir memoria y tiempos en celulares.

En MODNet, con un hilo, I2, I6 y P4 dieron PNG iguales byte por byte antes y después. Con el tope de cuatro hilos, I6 y P4 siguieron idénticas. En I2 cambiaron 9 de 1 707 200 píxeles. Su alfa pasó de 1 a 0. En el PNG, el rojo sin premultiplicar de esos píxeles pasó de 255 a 0 al quedar transparentes. La diferencia en color premultiplicado y en alfa fue de una unidad. ISNet produjo PNG idénticos en esas tres imágenes con 1, 4 y 12 hilos.

La hoja de contactos de la interfaz está en `/tmp/navaja-fondo/contactos-integrado.png`, en el orden Antes, Personas y Objetos. Las entradas privadas se identifican solo como I1–I8.

En la interfaz real, con Deno en el puerto 8794 y COOP/COEP, se abrieron las 13 vistas previas en cada modo. Se comprobaron las descargas PNG transparentes en Personas y de color sólido en Objetos. El lote I1–I8 tardó 8,51 s en Personas y 52,09 s en Objetos. El lote P1–P5 tardó 4,92 s y 30,51 s, respectivamente. Son tiempos desde el botón hasta la vista previa, con cuatro hilos. El primer lote descargó cada modelo al elegirlo y el segundo reutilizó sus partes desde la caché. Se observó «Cargando ISNet…» al procesar con Objetos. La suite Deno dio 45 pruebas aprobadas.
