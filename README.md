# Navaja PDF

## Licencia

Copyright (C) 2026 abner8963-cmyk y colaboradores

Navaja PDF se distribuye bajo [AGPL-3.0-or-later](LICENSE). Los componentes de terceros conservan sus licencias.

`lib/pdf-lib.min.js` lleva un único cambio respecto al original: `PDFName.of` acepta también escapes hexadecimales en minúsculas.

Convierte Word, Excel y PowerPoint (y ODT, ODS, ODP, RTF, TXT, CSV) a PDF **dentro del navegador**:
los archivos nunca salen del dispositivo.

Página: https://abner8963-cmyk.github.io/convertidor/ (y una copia en Cloudflare Pages, para las redes
de datos móviles que no llegan a GitHub Pages por IPv4).

## Cómo funciona

- Usa LibreOffice compilado a WebAssembly, del paquete
  [`@matbee/libreoffice-converter`](https://github.com/matbeedotcom/libreoffice-document-converter) 2.7.2
  (licencia MPL-2.0). Sus archivos van en `lo/` sin cambios, salvo uno: en
  `lo/browser.worker.global.js` el límite para arrancar subió de 120 s a 15 min, porque en
  celulares y computadoras lentas el arranque puede pasar de dos minutos.
- `soffice.wasm` y `soffice.data` (247 MB) van comprimidos con gzip y partidos en pedazos de
  20 MB (Cloudflare acepta hasta 25 MiB por archivo) (`lo/partes/`, descritos en `partes.json`). La página los baja una vez (77 MB),
  los descomprime con `DecompressionStream` y los guarda en el almacenamiento del navegador.
- LibreOffice necesita `SharedArrayBuffer`, que exige los encabezados COOP/COEP. En Cloudflare
  los pone `_headers`; GitHub Pages no deja configurarlos, así que ahí los pone `sw.js` (un service worker), que además sirve los
  archivos guardados y deja la página funcionando sin internet.

## EPUB a PDF

MuPDF.js 1.28.6 convierte el libro en un Web Worker del navegador. Permite elegir Carta,
A4, A5 o 6 × 9 pulgadas y letra de 10, 12 o 14 puntos. Busca la portada en el OPF y
convierte el índice de navegación en marcadores del PDF. Puedes cancelar la conversión.
La primera vez se descarga el motor y queda disponible sin conexión.

## Proteger y quitar contraseña

Lo hace [qpdf](https://github.com/qpdf/qpdf) 12.2.0 (Apache-2.0) compilado a WebAssembly, del paquete
[`@neslinesli93/qpdf-wasm`](https://github.com/neslinesli93/qpdf-wasm) 0.3.1 (ISC): `lib/qpdf.js` y
`lib/qpdf.wasm`, sin cambios. Cifra con AES de 256 bits.

## Reconocer texto (OCR)

[Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 con `tesseract.js-core` 7.0.0 (Apache-2.0) y los
idiomas español, inglés, griego antiguo y hebreo (`4.0.0_best_int` de `@tesseract.js-data`), todo en `ocr/`
sin cambios. Se baja la primera vez que se usa (unos 9 MB con español e inglés; los otros idiomas, solo si se eligen) y `sw.js` lo guarda aparte, para que no se vuelva a bajar cuando
la app se actualiza. El PDF original no se redibuja: solo se le escribe encima el texto, invisible.

Algunos PDF traen texto que se ve bien pero al copiarlo sale basura (fuentes TrueType con un ToUnicode
vacío, como los que hacía Mac OS X 10.5). En esos, la app no lee todo el libro: identifica cada dibujo de
letra por su forma (huella de su contorno en la fuente incrustada), lee con OCR solo las hojas que traen
dibujos que aún no conoce (unas 100 en un libro de 2,000) y escribe en cada fuente la tabla código → letra.
Las hojas quedan intactas y el archivo casi no crece. Lo que el OCR no puede leer con los idiomas elegidos
se queda como estaba.

## Pedir firmas

Elige un PDF y crea un archivo «(para firmar).navaja» de hasta 24 MB. Compártelo por
WhatsApp o correo y envía las instrucciones con el código por otro medio. Quien firma
abre el archivo en **Pedir firmas**, escribe el código, coloca la firma y devuelve el
archivo «(firmado).navaja». Ábrelo en la misma herramienta para descargar el PDF.

El navegador guarda nombre, fecha y código en `localStorage` para abrir la respuesta.
Puedes olvidar cada código. Conserva una copia si cambias de navegador o borras sus datos.
El archivo no caduca. Su nombre externo es visible y cualquiera con el código y el archivo
puede leerlo y generar una respuesta.

La versión 1 lleva la marca ASCII `NAVAJA`, versión y tipo (un byte cada uno, tipo 0 para
solicitud y 1 para respuesta), sal aleatoria de 16 bytes y verificador de 16 bytes.
HKDF-SHA-256 deriva del código aleatorio de 100 bits una clave AES de 256 bits y el
verificador. AES-GCM autentica la cabecera y cifra los metadatos (nombre y mensaje) y
el PDF. La respuesta conserva la clave y usa un IV nuevo de 12 bytes.

## Firmar PDF

La firma se dibuja en la página (con el dedo o el ratón) o se saca de una foto, quitándole el papel
de fondo. PDF.js muestra la hoja para tocar el lugar, moverla y cambiarle el tamaño; pdf-lib la pega
como imagen PNG transparente. Es una firma dibujada, no una firma electrónica con certificado. Si se
pide, la firma se guarda solo en el navegador (`localStorage`).

## Editar PDF

Para escribir encima de un PDF (llenar un formato), poner palomitas y cruces, tapar con blanco,
resaltar, y agregar líneas, rectángulos, óvalos e imágenes. PDF.js muestra la hoja y cada cosa se
coloca tocándola; pdf-lib la dibuja en el mismo lugar. No cambia el texto que ya trae el PDF, y lo
tapado con blanco sigue dentro del archivo.

También se puede dibujar a mano libre («✎ Dibujar»): cada trazo queda como un objeto que se mueve,
estira o quita, y se guarda como líneas en el PDF. En «Organizar páginas» se agregan hojas en blanco.

## Recortar PDF

Cambia el recuadro visible de las páginas (CropBox y MediaBox). «Quitar los márgenes blancos» dibuja
cada hoja con PDF.js y busca dónde hay tinta; «a mano» usa la misma zona en las páginas elegidas.
Lo que queda fuera se esconde pero sigue dentro del archivo.

## Reparar PDF

Del mejor intento al último recurso: qpdf lo reescribe si lo lee sin errores; MuPDF.js reconstruye el
índice y guarda una copia limpia; pdf-lib lo lee objeto
por objeto sin hacer caso del índice dañado; si se perdió el final (descarga a medias), se buscan las
páginas sueltas —también dentro de los flujos de objetos comprimidos— y se les arma catálogo y árbol
de páginas nuevos (se quitan las que perdieron su contenido); al final, PDF.js dibuja cada página y
se arma un PDF de imágenes. Ojo: el qpdf compilado para el navegador no reconstruye archivos dañados
(sin manejo de excepciones se detiene en el primer error), por eso siguen MuPDF y el reconstructor propio.

## Llenar formularios

PDF.js dice dónde está cada campo (texto, casilla, opción, lista); se ponen controles HTML encima de
la hoja y pdf-lib escribe los valores en los campos. «Dejarlo fijo» aplana el formulario (pdf-lib
deja referencias a los campos borrados en `Annots`; se limpian). Los XFA dinámicos no se pueden.

## Sacar imágenes

Recorre los recursos de cada página (y de sus Form XObjects). Los JPG salen tal cual (sus bytes);
gris, RGB, CMYK, paleta, 1–16 bits, máscaras y SMask se decodifican y salen en PNG. Las que
no se pueden decodificar así, como JBIG2 y CCITT (escaneos en blanco y negro), las saca MuPDF.js en PNG.

## PDF a Word

PDF.js da cada trozo de texto con su lugar, tamaño y fuente (el nombre de la fuente dice negrita y
cursiva). Se juntan en renglones en el orden del PDF y los renglones en párrafos (hueco, sangría,
cambio de tamaño, renglón corto con punto, título en negrita, viñetas, sangría francesa de listas);
se detectan centrado, justificado, títulos y se quitan encabezados y pies repetidos. Las imágenes
se recortan de la hoja dibujada en el lugar que dice la lista de operaciones. El .docx se escribe a
mano (XML de Word en un .zip sin comprimir). Las tablas con bordes dibujados salen
como tablas editables, también con celdas combinadas (`lib/tablas-word.mjs`). Las tablas sin bordes y las
columnas salen como párrafos.

## Borrar de verdad (Editar PDF)

MuPDF.js quita del archivo el texto, los dibujos cubiertos por completo y la parte de las imágenes que quedan bajo los recuadros
«■ Borrar de verdad», y los deja en negro. El resto de la hoja sigue siendo texto normal.

Si MuPDF falla con ese archivo, se usa el respaldo: la hoja se vuelve imagen (200 ppp) con los recuadros
negros, y se le pone invisible el texto que quedó fuera (para buscar y copiar). Luego se quitan del archivo todos
los objetos que ya nadie usa (la hoja vieja, su texto, fuentes e imágenes) y las referencias a la
hoja vieja (marcadores) pasan a la nueva.

## Fotos HEIC

Las herramientas con salida JPG, PNG o WebP pueden pasar las fotos HEIC/HEIF a JPG (o PNG si tienen transparencia) al
recibirlas, con libheif 1.23 (`lib/libheif.js` + `lib/libheif.wasm`, paquete libheif-js 1.23.5,
LGPL-3.0; se baja la primera vez que se usa). Hay que pasarle el `.wasm` ya bajado (`wasmBinary`):
este build no sabe bajarlo solo.

## Herramientas de imagen

Para comprimir, cambiar tamaño, recortar, convertir (JPG, PNG, WebP) y girar imágenes,
el navegador abre la imagen con `createImageBitmap` (ya derecha, según la orientación EXIF de la
cámara), un `canvas` la transforma y `toBlob` la guarda. Para achicar mucho se reduce a la mitad
varias veces, que se ve mejor que de un solo golpe. Al comprimir, los PNG pasan a PNG de hasta 256
colores (como TinyPNG): si la imagen ya tiene 256 colores o menos se guardan exactos; si no, se
eligen por corte en la mediana con difuminado Floyd-Steinberg, conservando la transparencia, y el
PNG se escribe a mano (zlib con `CompressionStream`). Solo en el nivel «Mucho», el worker carga OxiPNG al comprimir el
primer PNG y conserva su salida cuando reduce el peso sin cambiar los píxeles del PNG indexado.
Si falla el WASM, se usa el PNG indexado. El service worker guarda el optimizador para uso sin
conexión. Volver a guardar una imagen le quita los datos de la cámara (fecha, ubicación). Las fotos
HEIC se abren con libheif.

| Componente | Versión | Licencia | Descarga |
| --- | --- | --- | ---: |
| [OxiPNG de jSquash, WASM y cargador](lib/jsquash/BUILD.md) | `@jsquash/oxipng` 2.3.0 | Apache-2.0 (jSquash), MIT (OxiPNG) | 170,7 kB antes de compresión HTTP |

Los [resultados del banco jSquash](pruebas/jsquash.md) incluyen JPEG, PNG, WebP y el tamaño final de los PDF.

## Comparar PDF y convertir a Markdown, PowerPoint o Excel

- Comparar alinea páginas por su texto y su imagen. Marca palabras agregadas y quitadas y
  superpone las páginas para distinguir cambios de imagen. El reporte PDF incluye ambas vistas.
- Markdown comparte la reconstrucción de párrafos, títulos y fuentes de PDF a Word. Las imágenes
  son opcionales y se entregan con el .md en un ZIP.
- PowerPoint usa una imagen a 160 ppp por página, con un límite de resolución para páginas muy
  grandes. Puede reconstruir texto horizontal como cuadros editables cuando reconoce las fuentes
  y puede retirar el texto del fondo. El tamaño de la presentación se toma de la primera página
  y las demás se ajustan proporcionalmente.
- Excel y Markdown detectan tablas simples por los huecos del texto y por las líneas dibujadas.
  Excel guarda importes y porcentajes como números. Los escaneos deben pasar por OCR para extraer
  texto. Las tablas con celdas combinadas y los diseños de varias columnas pueden requerir ajustes.

## Marca de agua en imágenes

Pone un texto o logo en JPG, PNG, WebP o HEIC, con vista previa y salida del mismo formato.
Para guardar HEIC se usa un codificador WebAssembly de libheif 1.23.6
(LGPL-3.0-or-later) y Kvazaar 2.3.1 (BSD-3-Clause), su único códec HEVC.
También incluye el runtime de Emscripten, musl y componentes de LLVM.
Consulta las [licencias](lib/heic-enc.LICENSE) y la [receta de compilación](lib/heic-enc.BUILD.md).
El navegador carga el codificador al guardar HEIC por primera vez y lo guarda para uso sin conexión.

## PDF a PDF/A y herramientas con modelos de imagen

Cada herramienta nueva tiene su página, se puede abrir desde «Seguir con…» y recibe archivos desde
«Compartir». Los archivos se procesan en un Web Worker. El motor y los modelos se descargan al
iniciar la operación, con una barra de avance, y quedan en Cache Storage para usarlos sin conexión.

| Componente | Versión o revisión | Licencia | Descarga |
| --- | --- | --- | ---: |
| [Ghostscript](https://github.com/ArtifexSoftware/ghostpdl/tree/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63) y [paquete WASM](https://www.npmjs.com/package/@okathira/ghostpdl-wasm/v/1.1.0) | 10.06.0 / 1.1.0 | AGPL-3.0-or-later | 15.57 MB |
| [Perfil sRGB ICC de Artifex](https://github.com/ArtifexSoftware/ghostpdl/blob/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63/iccprofiles/srgb.icc) y [PDFA_def.ps](https://github.com/ArtifexSoftware/ghostpdl/blob/2d6e764c1f4a73520ed6de6dd3fa78ad30cd6a63/lib/PDFA_def.ps) | Misma revisión de Ghostscript | AGPL-3.0-or-later | 4 KB |
| [ONNX Runtime Web](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) | 1.22.0 | MIT y [avisos de terceros](lib/fase4/ONNXRuntime.NOTICES) | 11.28 MB en WASM o 22.27 MB en WebGPU |
| [MODNet de retrato, exportación ONNX de Xenova](https://huggingface.co/Xenova/modnet/tree/fa2fa546052fba4c08921230a26cc69a333fca12) | FP32, `fa2fa54` | Apache-2.0 para [código y pesos](https://github.com/ZHKKKe/MODNet#license) | 25.89 MB |
| [ISNet de IMG.LY](https://github.com/imgly/background-removal-js/blob/main/bundle/models/isnet_quint8) | ONNX quint8 | MIT según IMG.LY, [licencia y procedencia](lib/fase4/ISNet.LICENSE) | 44.35 MB |
| [Real-ESRGAN, exportación ONNX](https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/tree/c6a971706797c7502945a2b4c4274fce4900d4ab) | `realesr-general-x4v3`, opset 17, [pesos v0.2.5.0](https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0) | BSD-3-Clause para [el modelo exportado](https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/blob/c6a971706797c7502945a2b4c4274fce4900d4ab/README.md#license) | 4.87 MB |
| [YuNet de OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/f12e12798e8314f7c074a6656816c048dcc95b7a/models/face_detection_yunet) | ONNX FP32 2023mar | MIT, [licencia del modelo](lib/fase4/YuNet.LICENSE) | 0.23 MB |

Los tamaños son decimales y corresponden a los archivos antes de la compresión HTTP. Las licencias
y avisos se encuentran en [lib/fase4](lib/fase4/). MODNet se distribuye en dos partes e ISNet en tres.
Sus manifiestos ([MODNet](lib/fase4/modnet.partes.json) e [ISNet](lib/fase4/isnet.partes.json)) incluyen el tamaño y SHA-256 de cada parte y del modelo completo. Los pesos se descargan al usar el modo correspondiente.
ONNX Runtime se comparte entre las herramientas de imagen que usan el mismo motor.

- **PDF a PDF/A.** Ofrece 2b (predeterminado), 1b y 3b con conversión RGB. En 1b Ghostscript aplana la
  transparencia a 150 ppp. Se comprueban el identificador XMP y la referencia al perfil de color.
  Para certificar conformidad se necesita un validador independiente. Los PDF protegidos requieren
  quitar la contraseña primero. Consulta el [origen y la receta del WASM](lib/gs.BUILD.md).
- **Quitar fondo.** «Personas» usa MODNet para retratos. «Objetos y todo lo demás» usa ISNet quint8, descarga unos 44 MB de pesos la primera vez y tarda más. Ambos modos admiten lotes, vista previa y PNG con fondo transparente, blanco o de color.
  Guarda PNG con fondo transparente, blanco o de color. Intenta WebGPU con un adaptador de hardware y usa WASM cuando el
  navegador o el modelo no pueden usar la GPU.
- **Mejorar y ampliar foto.** Real-ESRGAN procesa mosaicos superpuestos y recorta los bordes de cada
  mosaico al unirlos. La salida es PNG ×4 o ×2; ×2 reduce la salida del modelo a la mitad.
  Límite de entrada de 1 megapíxel y 1600 px por lado. Se puede cancelar durante el procesamiento.
- **Difuminar caras.** YuNet detecta rostros en lotes. Puedes quitar o dibujar recuadros y ajustar
  la intensidad del difuminado o pixelado antes de guardar. Revisa las caras pequeñas, giradas o
  parcialmente cubiertas. La descarga omite las imágenes que quedaron sin recuadros.

Quitar fondo y Difuminar caras admiten imágenes de hasta 20 megapíxeles y 8192 px por lado.

## Traducir PDF sin internet

Navaja PDF intenta primero el Translator de Chrome. Luego usa en un Web Worker el motor Bergamot
de Firefox. Antes de descargar los modelos de Firefox, muestra cuánto falta bajar. Los modelos
descargados quedan en Cache Storage para volver a usarlos sin conexión. Si los motores locales
no pueden traducir, Cloudflare Workers AI queda disponible con el permiso habitual.

| Componente | Versión o revisión | Licencia | Descarga |
| --- | --- | --- | ---: |
| [Bergamot WASM, cargador y worker](lib/bergamot/BUILD.md) | Firefox v0.6.0 | MPL-2.0 | 5.06 MB |
| [Modelos Firefox base-memory](pruebas/traducir-bergamot.md) | Mozilla base-memory Release | MPL-2.0 | 25.37–26.51 MB por dirección |

Hay traducción directa entre inglés y español, portugués, francés, alemán o italiano, en ambos
sentidos. Entre dos idiomas distintos del inglés se usan dos modelos con inglés como paso
intermedio. El sitio aloja los diez modelos en gzip (258.98 MB en total) y descarga
solo los archivos que faltan para la traducción elegida. Los tamaños son decimales.
El resultado se descarga en Word y texto.

## Resumir PDF sin internet

«Frases importantes» sigue siendo la opción inicial. «Con IA» intenta primero el Summarizer
de Chrome. Si no está disponible, pide permiso para descargar un modelo de Hugging Face.
El texto se procesa en el navegador. Si rechazas la descarga o falla la IA local, queda
Cloudflare como último recurso con tu permiso. Sin conexión puedes volver a «Frases importantes».

| Componente | Versión | Licencia | Descarga |
| --- | --- | --- | ---: |
| [wllama](lib/wllama/BUILD.md) | 4.1.0 | [MIT](lib/wllama/LICENSE) | 10.32 MB |
| [Gemma 3 1B IT de Unsloth](https://huggingface.co/unsloth/gemma-3-1b-it-GGUF) | GGUF Q4_K_M | [Condiciones de Gemma](https://gemma.ai/resources/terms/) | 806 MB |

El modelo se descarga directamente de Hugging Face y no se distribuye en el repo.
El service worker guarda el código al primer uso. wllama guarda el modelo por separado
en el navegador. Si se borran los datos del sitio, habrá que descargarlo otra vez.
La inferencia corre en un worker con WebGPU cuando está disponible o con CPU.
Los documentos largos se resumen por partes. Revisa las cifras y decisiones en el PDF
original, porque la IA puede equivocarse. Ver [mediciones en Chrome](pruebas/resumen-ia.md).

## Seguir con otra herramienta

Usa «Seguir con…» junto a «Descargar» para cargar el PDF o la imagen en otra herramienta de Navaja PDF.
Si el resultado ofrece un ZIP con varias imágenes, el menú de esa fila pasa todas las imágenes
a la herramienta elegida. Navegar hacia atrás conserva los resultados de la
sesión.

## Abrir desde Compartir en Android

En un navegador compatible, instala Navaja PDF desde el menú del navegador. Luego abre el menú
«Compartir» de un PDF, una imagen o un archivo DOCX, XLSX o PPTX y elige Navaja PDF. La app muestra
las herramientas disponibles para cada archivo y permite mandar el lote completo a las que lo
aceptan. El service worker guarda los archivos temporalmente en el navegador y los retira del
almacenamiento al abrirlos en una herramienta. Los archivos permanecen en el dispositivo.

## Escanear documento

Al crear el PDF, «Girar y enderezar automáticamente» prueba cuatro orientaciones sobre una copia
reducida de la hoja y usa los renglones para corregir inclinaciones de hasta 15°. Puedes girar
cada foto con sus flechas o desactivar el ajuste automático. Con «Hacer buscable (OCR)» se añade
una capa invisible de texto en español e inglés para buscar y copiar desde el lector de PDF.
La primera vez que uses cualquiera de las dos opciones se cargan los modelos de OCR de la app.

## Páginas por herramienta (generar.py)

Cada herramienta tiene su dirección (`unir-pdf/`, `comprimir-pdf/`, `word-a-pdf/`…) con su título,
descripción y texto de ayuda, para que aparezca sola en los buscadores. Todas traen la misma app,
así que cambiar de herramienta no recarga la página; los enlaces viejos (`#unir`) siguen sirviendo.

- Fuente: `fuente/cuerpo.html` (el HTML de la app), `app.css` y `app.js`.
- `python3 generar.py` escribe `index.html`, las carpetas de cada herramienta, `sitemap.xml` y `robots.txt`.
  Ahí mismo están el nombre (`NOMBRE`), la dirección principal (`SITIO`) y los textos de cada página.

## Servidor de las herramientas ☁

Las herramientas con la etiqueta «☁ Usa internet» piden permiso antes del primer uso que envía
datos. La aceptación se recuerda por herramienta en el navegador. El sitio estático y el Worker
`navaja-api` son publicaciones separadas. La app usa `https://navaja-api.abner8963.workers.dev`
y en localhost usa `http://127.0.0.1:8787`.

### Publicar el Worker

Desde `servidor/`, corre `deno install`. Configura un widget de Turnstile para el dominio
`navaja-api.abner8963.workers.dev` y pon su clave pública en `TURNSTILE_SITEKEY` en
`wrangler.jsonc`. Con tu cuenta de Cloudflare configurada, registra los secretos y publica:

```sh
deno run -A npm:wrangler@4 secret put TURNSTILE_SECRET
deno run -A npm:wrangler@4 secret put PASE_SECRET
deno run -A npm:wrangler@4 deploy
```

Usa un valor aleatorio para `PASE_SECRET`. Sin él, se usa `TURNSTILE_SECRET` para firmar el pase.
Si falta `TURNSTILE_SECRET`, el Worker omite Turnstile y permite el modo de pruebas.
El pase dura una hora. Turnstile se abre en una ventana separada porque la app usa COEP.
Al terminar, esa ventana vuelve al origen de la app y entrega el token por BroadcastChannel.

Se aplican límites por IP de 10 solicitudes por minuto para HTML, firmas y pases, y 60 para IA.
Los topes diarios son 50 conversiones HTML, 350 operaciones de firmas, 1500 pases y 200 000 unidades de IA
basadas en caracteres y el costo por operación. Los contadores usan Durable Objects con SQLite
y se reinician a medianoche UTC. Las escrituras de KV se reservan para los archivos de firmas.

### Datos y caducidad

- **HTML a PDF.** Envía la URL pública o el contenido del archivo HTML y las opciones. El Worker
  procesa la página en Browser Rendering: las direcciones, con JavaScript; los archivos (hasta 10 MB),
  sin JavaScript y solo con sus recursos incrustados. La app no guarda la entrada ni el PDF después de la conversión.
- **Enlaces antiguos de Pedir firmas.** Solo se usa la API para completar solicitudes anteriores.
  Cloudflare KV conserva los archivos cifrados hasta siete días o hasta que el dueño los borre.
  La clave está en el fragmento del enlace. Las solicitudes nuevas se intercambian por archivo.
- **Traducir y resumir.** Frases importantes selecciona el texto del PDF en el equipo sin un modelo
  de IA. Si se pide otro idioma, el motor de Firefox traduce solo las frases seleccionadas en el
  equipo. Al traducir un PDF completo o elegir Con IA para resumir, primero se intenta la IA
  integrada en el navegador. Después se intenta Firefox para traducir o wllama para resumir.
  Solo si no se completa en el equipo y con permiso,
  Cloudflare Workers AI recibe texto extraído y las opciones de idioma o extensión. Navaja PDF
  no persiste ese texto ni el resultado en el servidor. La pantalla identifica qué motor se usó.

### Probar en local

Desde `servidor/`:

```sh
deno install
deno run -A npm:wrangler@4 dev --local --port 8787 --var MODO_PRUEBAS:1
```

El modo de pruebas simula HTML a PDF y la IA. KV, los Durable Objects y los límites usan el
entorno local de Wrangler. Sirve la app desde la raíz del repo en el puerto 8799 con los
encabezados de `_headers`. Para probar Turnstile, agrega las variables locales
`TURNSTILE_SITEKEY=1x00000000000000000000AA` y
`TURNSTILE_SECRET=1x0000000000000000000000000000000AA` en `servidor/.dev.vars`.
No configures `MODO_PRUEBAS` ni uses esas claves en producción.
