# CLAUDE.md: contexto de Navaja PDF

Estado al 2026-12-23 (service worker `VERSION` 50). Al terminar un cambio importante, actualiza este archivo.
Otros documentos: `README.md` (cómo funciona cada pieza y licencias), `PLAN.md` (fases y lista de repos por probar) y `pruebas/*.md` (mediciones).

> El repo es **público** y GitHub Pages sirve también los `.md`. No escribas aquí claves, datos personales ni nombres de archivos privados.

## 1. Qué es y para quién

**Navaja PDF** es una app web gratuita, en español (es-MX), con 39 herramientas de PDF e imágenes, al estilo de iLovePDF. La diferencia es que **casi todo corre dentro del navegador**: los archivos no se suben, no hay registro y funciona sin internet después del primer uso. Es para cualquier persona que maneja documentos (oficina, escuela, trámites), en computadora o celular, sobre todo con documentos privados.

- Repo: `abner8963-cmyk/convertidor` (el nombre viejo del proyecto era «Convertidor»; las cachés y URLs todavía lo usan).
- Sitio principal: https://convertidor.abner8963.workers.dev/ (Cloudflare)
- Copia: https://abner8963-cmyk.github.io/convertidor/ (GitHub Pages)
- API: https://navaja-api.abner8963.workers.dev (solo para las herramientas ☁; HTML a PDF solo con URL)
- Licencia: AGPL-3.0-or-later.

## 2. Stack y estructura

HTML, CSS y JavaScript sin framework, sin npm y sin empaquetador en el sitio. Las librerías están copiadas en el repo. El único paso de «build» es `python3 generar.py` (solo biblioteca estándar). El servidor es un Cloudflare Worker en JavaScript. Las pruebas usan Deno.

| Ruta | Qué es |
| --- | --- |
| `fuente/cuerpo.html` | **Fuente** del HTML de la app (todas las vistas `#vista-…`). |
| `app.js` | Casi toda la lógica (~6,400 líneas), en secciones numeradas `// ---- N. nombre`. Búscalas con `grep -n '^// -----' app.js`. |
| `app.css` | Estilos. |
| `generar.py` | Genera `index.html`, 49 carpetas de herramienta, `sitemap.xml` y `robots.txt`. Contiene nombre, dominio, títulos y textos de ayuda. |
| `index.html`, `unir-pdf/`, `word-a-pdf/`, … | **Generados: no editar a mano.** Todas traen la app completa; cambian título, descripción y ayuda. |
| `sw.js` | Service worker: modo sin internet, cachés, encabezados COOP/COEP y «Compartir» de Android. |
| `manifest.webmanifest` | PWA instalable y `share_target`. |
| `_headers`, `.assetsignore`, `.nojekyll` | Encabezados de Cloudflare, lo que Cloudflare no publica, y GitHub Pages sin Jekyll. |
| `lo/`, `partes.json` | LibreOffice WASM 2.7.2 (`@matbee/libreoffice-converter`), en partes gzip de ≤20 MB. |
| `ocr/` | Tesseract.js 7, modelos spa/eng/grc/heb, fuente `navaja-ocr.woff` y fontkit. |
| `traducir/` | Cliente y 10 modelos Bergamot de Firefox (259 MB en total, ~25 MB por dirección). |
| `lib/trabajos.mjs`, `trabajos.worker.mjs`, `trabajos-cliente.mjs` | Trabajos pesados en un Web Worker con Comlink y botón Cancelar. |
| `lib/mupdf-pdf.mjs`, `lib/miniaturas.worker.mjs`, `lib/mupdf/` | MuPDF.js 1.28.6: reparar, imágenes CCITT/JBIG2, borrado real y miniaturas de Organizar en un worker si ya está en caché. |
| `lib/epub.worker.mjs`, `lib/epub.mjs`, `lib/zip.mjs` | EPUB a PDF con MuPDF, portada desde el OPF y marcadores. El lector ZIP también se usa para fuentes de PowerPoint. |
| `lib/capa-ocr.mjs` | Capa de texto invisible del OCR (Unicode). |
| `lib/resumen-frases.mjs` | Resumen por frases, sin modelo de IA. |
| `lib/resumen-ia.mjs`, `lib/wllama/` | Resumen local con wllama 4.1.0 en un worker. El navegador guarda Gemma 3 1B IT Q4_K_M (806 MB) aparte del service worker. |
| `lib/tablas-word.mjs` | Tablas con bordes para PDF a Word. |
| `lib/fase4/` | Worker con Ghostscript (PDF/A), ONNX Runtime 1.22, MODNet, ISNet, Real-ESRGAN y YuNet. |
| `lib/` (resto) | pdf-lib 1.17.1 **con parche**, PDF.js 4.10.38, qpdf WASM, libheif, codificador HEIC, Bergamot, jSquash/OxiPNG, Comlink. |
| `servidor/` | Worker `navaja-api`, en `servidor/src/`: `index.js` (rutas, pase, cuotas), `html.js` (y `html-pagina.js`, lo que corre sobre la página; lo usa también `pruebas/html-banco.ts`), `firmas.js`, `ia.js`, `comun.js`, `url-publica.js` (revisa que una URL sea pública). |
| `pruebas/` | Pruebas (`*test*`), bancos de medición (`*-banco.ts`) e informes. |

`.prueba-ocr/`, `.prueba-imagen/`, `.prueba-word/` y `.build-*/` son carpetas locales con material privado o temporal, excluidas en `.git/info/exclude` (no en `.gitignore`). En un clon nuevo no existen. **Nunca las subas.**

## 3. Correr y desplegar

### Local

```sh
python3 generar.py      # solo si cambió fuente/cuerpo.html o generar.py
deno run -A --no-lock jsr:@std/http@1/file-server -p 8799 \
  -H "Cross-Origin-Opener-Policy: same-origin" \
  -H "Cross-Origin-Embedder-Policy: require-corp" \
  -H "Cross-Origin-Resource-Policy: same-origin" .
```

Abre http://localhost:8799/. Usa ese puerto: es el único local que acepta la API. En la primera visita la página se recarga sola al registrar el service worker. Si ves código viejo, borra los datos del sitio o usa un perfil nuevo.

API local (solo para las herramientas ☁; en localhost la app la busca en `http://127.0.0.1:8787`):

```sh
cd servidor
deno install
deno run -A npm:wrangler@4 dev --local --port 8787 --var MODO_PRUEBAS:1
```

`MODO_PRUEBAS=1` simula HTML a PDF y la IA. No lo actives en producción.

### Sitio estático: se publica solo con `git push origin main`

- **Cloudflare**: es un **Worker con archivos estáticos**, no un proyecto de Pages. Workers Builds está conectado al repo: rama `main`, raíz `/`, sin comando de build, despliegue con `npx wrangler deploy`. No hay `wrangler` en la raíz del repo.
- **GitHub Pages**: modo «legacy», rama `main`, carpeta `/`.
- **No hay vistas previas por rama**: el único disparador incluye solo `main`. Una rama se prueba en local. No hay rama de staging, así que todo push a `main` va a producción.
- Como no hay build, **los archivos generados se suben al repo**.
- Cloudflare acepta máximo 25 MiB por archivo; los más grandes se parten.
- Para verificar: `curl -s <sitio>/sw.js | grep 'const VERSION'` en los dos sitios.

### API `navaja-api`: se publica aparte, a mano

El push **no** la publica. Desde `servidor/`, con `CLOUDFLARE_API_TOKEN` en el entorno:

```sh
deno run -A npm:wrangler@4 deploy
```

| Variable o binding | Uso | Dónde |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Autorizar el despliegue | Entorno de quien despliega |
| `TURNSTILE_SECRET` | Verificar Turnstile | Secreto del Worker (configurado) |
| `PASE_SECRET` | Firmar el pase; sin él se deriva de `TURNSTILE_SECRET` | Secreto opcional (no configurado) |
| `TURNSTILE_SITEKEY`, `ORIGENES` | Clave pública y sitios permitidos (CORS) | `wrangler.jsonc` |
| `MODO_PRUEBAS` | Simular servicios | Solo local |
| `FIRMAS` / `SOLICITUD`, `CUOTA` / `AI` / `BROWSER` / `LIMITE_*` | KV / Durable Objects / Workers AI / Browser Rendering / límites por IP | `wrangler.jsonc` |

Los secretos se ponen con `wrangler secret put NOMBRE`. En local van en `servidor/.dev.vars` (ignorado por git). El sitio estático no usa variables de entorno.

Límites vigentes (en el código): por minuto e IP, HTML 10, IA 60, firmas 10, pase 10. Por día en total, HTML 50, IA 200,000 unidades, firmas 350, pases 1,500.

Si cambia el dominio: `SITIO` en `generar.py`, `ORIGENES` en `wrangler.jsonc` y los dominios del widget de Turnstile.

## 4. Funciones terminadas

Hay 38 herramientas publicadas y EPUB a PDF en la rama de prueba. Se probaron en Chrome de escritorio al hacerlas; en el celular falta probar varias (§5).

- **Convertir a PDF**: Office (Word, Excel, PowerPoint, ODT/ODS/ODP, RTF, TXT, CSV), imágenes, EPUB, HTML ☁.
- **Convertir desde PDF**: imágenes, Word (con tablas editables si tienen bordes), Markdown, PowerPoint, Excel, PDF/A (1b, 2b, 3b), sacar imágenes.
- **Organizar**: unir, dividir, organizar (girar, quitar, mover, hojas en blanco; miniaturas con MuPDF si ya está en caché y PDF.js como respaldo; si PDF.js rechaza un PDF dañado, lo repara MuPDF con `abrirConPdfJsOReparar`), recortar, comparar.
- **Editar y firmar**: editar (texto, formas, dibujo, imagen, borrar de verdad), firmar con firma dibujada o de foto, llenar formularios, números de página, marca de agua, pedir firmas por archivo .navaja sin servidor.
- **Optimizar y seguridad**: comprimir, reparar, proteger (AES-256), quitar contraseña.
- **Texto**: OCR (español, inglés, griego antiguo, hebreo; repara PDF con texto roto), escanear documento, traducir, resumir.
- **Imágenes**: comprimir, cambiar tamaño, recortar, convertir (incluye HEIC), girar, marca de agua, quitar fondo (Personas/Objetos), mejorar foto, difuminar caras. YuNet revisa la foto completa y, si el lado largo supera 640 px, también las cuatro esquinas (56 % del ancho y alto).
- **Generales**: «Seguir con…» otra herramienta, recibir archivos desde «Compartir» en Android, instalación como app, Cancelar en las herramientas pesadas.

Traducir intenta en orden: Translator de Chrome → Bergamot en el equipo → Cloudflare con permiso. Resumir usa por defecto «Frases importantes», sin internet; «Con IA» intenta Summarizer de Chrome → wllama (descarga inicial con permiso) → Cloudflare con permiso. Ver `pruebas/resumen-ia.md`.

## 5. A medias, errores conocidos y deuda

**A medias**
- Pedir firmas ya funciona por archivo. Quitar después del 2027-01-01 la compatibilidad con enlaces antiguos y revisar la retirada de la API de firmas.
- Fase 5b (no depender de Cloudflare, por sus límites; decisión del dueño del 2026-12-21, HTML incluido): HTML a PDF con archivo ya no usa Cloudflare; con URL se queda en Cloudflare (decisión del 2026-12-21: Hugging Face pide PRO para Docker y no hay otro servidor posible). Falta quitar Cloudflare de traducir y resumir.
- Sin probar en celular: EPUB a PDF, Firmar, Editar, OCR, Proteger, herramientas de imagen, Compartir, MuPDF, Traducir, Resumir con IA y Quitar fondo.
- Reparar texto roto con griego o hebreo no se ha probado en el navegador.

**Errores y límites conocidos**
- Resumir con Gemma puede mezclar cifras y omitir decisiones. En CPU puede tardar varios minutos.
- EPUB a PDF usa `doc.style` y conserva los estilos del libro. MuPDF 1.28.6 no aplicó el mínimo con `max()` en la prueba, así que puede quedar texto pequeño.
- Difuminar caras puede omitir rostros y marcar otras zonas. Revisa los recuadros antes de guardar (medición en `pruebas/caras.md`).
- HTML a PDF: las tablas y el código anchos se encogen para caber (mínimo 50 %) y la hoja larga sale en una sola hoja (`pruebas/html-a-pdf.md`). Siguen: carruseles (solo la parte visible), tablas de más de ~1,350 px y sitios que tardan más de 20 s. Desde VERSION 47 un archivo `.html` ya no usa Cloudflare: se imprime en el navegador («Guardar como PDF», sin JavaScript). Una URL sigue en Cloudflare; si se acaba el servicio o falla, la app explica cómo imprimir la página desde el navegador.
- OCR: malo a 72 ppp (~25 % de error), confunde «IV» con «1V», lee mal el hebreo con puntos vocálicos, y la reparación de texto a veces cambia letras correctas.
- PDF a Word: las tablas sin bordes y las columnas salen como párrafos.
- PDF a Excel y Markdown: solo tablas simples. PowerPoint usa el tamaño de la primera página.
- Formularios XFA dinámicos: no soportados.
- Reparar: un PDF cortado a la mitad puede recuperar páginas sin sus fuentes o imágenes.
- Comprimir PDF casi no reduce escaneos en blanco y negro (JBIG2/CCITT).
- Números y marca de agua: solo letras latinas.
- Office a PDF: simplifica sombras y brillos, porque el LibreOffice WASM se cuelga con ellos. No hay tiempo límite si otro archivo lo cuelga.
- «Tapar» y «Recortar» solo esconden: el contenido sigue en el archivo. Para eliminarlo es «Borrar de verdad».

**Deuda técnica**
- `app.js` es un solo archivo muy grande.
- No hay CI ni pruebas de interfaz en el repo; `deno test` cubre módulos, no las pantallas.
- El repo pesa mucho (~500 MB de historial y ~480 MB de binarios). Cada versión nueva de un binario lo engorda para siempre.
- pdf-lib original no cambia desde 2024.

## 6. Pendientes por prioridad

No empieces ninguno sin que el dueño lo pida: las ideas se anotan, no se construyen solas.

1. Probar en celular lo listado en §5, incluido el consumo de memoria con EPUB grandes. El dueño decidió dejarlo para después de pulir la versión de computadora.
2. HTML a PDF: arreglos en `servidor/src/html-pagina.js` (medidos en `pruebas/html-a-pdf.md`); el servidor `navaja-api` se publica aparte.
3. Calidad con 20–30 archivos reales y mejoras de OCR.
4. Fase 5b: Space de Hugging Face para traducir y resumir (ojo: desde 2026-12 Hugging Face pide PRO para Spaces Gradio y Docker).
5. Repos: la lista de `PLAN.md` quedó revisada el 2026-12-21; ninguno más se integró (informes en `pruebas/caras.md`, `anydoc.md` y `escanear.md`). Mejoras que salieron y faltan: en PDF a Markdown, títulos «1. Ingresos», no perder la primera y última fila de tablas sin bordes y quitar títulos hechos de fórmulas; en Escanear, buscar la hoja por bordes cuando el fondo es claro. ffmpeg.wasm queda para herramientas nuevas de audio y video.
6. Fase 6, lanzamiento: ícono propio, privacidad y contacto, inglés, dominio (pensado `navajapdf.me`), estadísticas sin cookies, donaciones, Play Store (TWA).
7. Más adelante: MuPDF en más herramientas, «Limpiar PDF», quitar datos ocultos de fotos, firma con certificado (e.firma), docling/marker en el Space, web-llm.

## 7. Convenciones y decisiones

**Código**
- Nombres, comentarios, textos y commits en español. Texto de interfaz breve y claro.
- JavaScript moderno sin dependencias nuevas salvo que se justifique por peso, licencia y medición.
- Cada herramienta necesita: vista `#vista-X` en `fuente/cuerpo.html`, tarjeta en la portada, entrada en `PAGINAS` de `generar.py` (y en `NUBE` si usa servidor), lógica en `app.js`, y `RUTAS_PDF`/`RUTAS_IMG` si recibe archivos de «Seguir con…» o «Compartir».
- Corre `python3 generar.py` antes del commit e incluye lo generado.
- **Sube `VERSION` en `sw.js` en cada cambio publicado de la app.** Los módulos propios nuevos van en la lista `APP`. Los binarios pesados van en su propia caché bajo demanda: si cambia el binario, cambia el nombre de esa caché (`CACHE_LO` se repite en `app.js`, `CACHE_FASE4` en `lib/fase4/worker.js` y `CACHE_TRADUCIR` en `traducir/modelos.mjs`: cámbialos juntos).
- Las posiciones sobre la hoja se guardan como fracción de la página visible y se convierten con `aPdf()`/`colocar()`, que respetan Rotate y CropBox. Prueba siempre con una página girada y una recortada.
- Lo pesado va en un worker, con avance, Cancelar y respaldo en la página si el worker no está disponible.

**Forma de trabajo**
- Una mejora a la vez, en rama `prueba-…`, midiendo antes y después. Solo se integra si gana.
- Revisar el diff, correr las pruebas, probar en Chrome y publicar en `main` solo con el visto bueno del dueño. Después, verificar los dos sitios.
- Verifica que un repo, su licencia y su actividad existan (`gh api repos/X`) antes de proponerlo.

**Trabajo desde varios lugares**

La app se modifica desde la computadora del dueño y también desde otras sesiones de Claude. Lo único que comparten es este repo.
- Antes de editar: `git fetch` y `git pull --ff-only` en `main`; revisa con `git log` qué cambió.
- Un cambio por rama (`prueba-…`), y avisa al dueño en qué herramienta trabajas. No hagas dos cambios a la vez sobre la misma sección de `app.js`.
- **No hagas push a `main` sin el visto bueno del dueño**: se publica de inmediato. Nunca uses `push --force` en `main`.
- Antes de integrar, trae `main` a tu rama y vuelve a correr las pruebas.
- Si chocan páginas generadas o `sitemap.xml`, no los resuelvas a mano: arregla `fuente/cuerpo.html` o `generar.py` y corre `python3 generar.py`.
- Si choca `VERSION` en `sw.js`, usa un número mayor que el de las dos ramas.
- Los archivos privados de prueba y `CLOUDFLARE_API_TOKEN` solo están en la computadora del dueño. No los pidas ni los subas. Si cambias `servidor/`, avisa que falta publicar `navaja-api` desde ahí.
- Si no puedes probar algo en tu entorno (Chrome, LibreOffice, celular), dilo.
- Al terminar un cambio importante, actualiza en el mismo commit este archivo: estado, §4, §5 y §6.

**Decisiones y por qué**
- **Todo local por defecto**: la privacidad es el sentido de la app. Lo que sale del equipo lleva «☁» y pide permiso.
- **No depender de Cloudflare** (2026-12-21): tiene límites. Orden: equipo → Space de Hugging Face (solo si no pide PRO) → Cloudflare → explicar cómo hacerlo con el navegador. HTML a PDF por URL se queda en Cloudflare: necesita un navegador real en un servidor, Hugging Face ya pide PRO para Docker y el dueño descartó Oracle, Google Cloud, Render/Koyeb y pagar.
- **Dos sitios**: algunas redes móviles no llegan a GitHub Pages por IPv4; Cloudflare sí responde.
- **COOP/COEP**: LibreOffice y los hilos de ONNX necesitan `SharedArrayBuffer`. Por eso Turnstile se abre en otra ventana y el código se sirve desde el mismo origen. El GGUF de Hugging Face se descarga con CORS.
- **AGPL-3.0**: permite usar Ghostscript y MuPDF. El codificador HEIC usa Kvazaar (BSD) y no x265 (GPL).
- **Una página por herramienta**: para aparecer en buscadores.
- **Modelos de traducción en el repo**: el CDN de Mozilla responde 406 a navegadores que no son Firefox.
- **pdf-lib parcheado**: acepta escapes hexadecimales en minúsculas; sin eso se perdía texto. No lo reemplaces sin conservar el arreglo.
- **qpdf WASM no repara** (compilado sin excepciones); por eso Reparar sigue con MuPDF, reconstructor propio y, al final, imágenes.
- **Durable Objects para cuotas**: evita gastar las escrituras de KV del plan gratis.
- **Firmas cifradas en el navegador**: archivos .navaja de hasta 24 MB, HKDF y AES-GCM. El código aleatorio de 100 bits se manda aparte y se guarda en `navajaSolicitudes` para abrir la respuesta. Solo los enlaces antiguos caducan a los 7 días.
- **Llama 3.3 70B para resumir en Cloudflare**: el modelo de 8B confundía datos.
- **Medido y descartado**: Scribe.js (peor español a 150/300 ppp y +16.6 MB), MozJPEG (archivos 15 % más grandes), WebP de jSquash (ganancia mínima), pdf2docx (41 MB y 13–52 veces más lento). OxiPNG quedó solo en «Mucho» porque tarda unas 3 veces más.

## 8. Cómo probar

### Automáticas

```sh
deno test -A --no-lock pruebas/      # 56 pruebas; todas pasan al 2026-12-23
```

Cubren archivos .navaja, EPUB (portada y marcadores), Bergamot, capa OCR (necesita `pdftotext`), Comlink, OxiPNG, MuPDF, modelos de fondo, resumen por frases y tablas de Word. Los `*-banco.ts` son mediciones; algunos necesitan archivos privados.

### En el navegador

Sirve la app en :8799 y usa Chrome con perfil nuevo. Para automatizar, `npm:puppeteer-core` desde Deno con `google-chrome-stable`. La última revisión (2026-12-15) abrió las 49 páginas sin errores y convirtió un TXT con LibreOffice en 82 s, incluida la primera preparación. Espera unos 5 s tras la primera carga por la recarga del service worker. En los editores, si la hoja queda fuera de la vista, los clics simulados no llegan: desplázala primero.

| Función | Prueba y resultado esperado |
| --- | --- |
| EPUB a PDF | EPUB con portada en SVG e índice. Verificar portada única, destinos, Cancelar y segunda conversión sin red. |
| Office a PDF | `.docx`, `.xlsx` y un `.pptx` con sombras y fuentes incrustadas. Deben terminar y verse completos. |
| Unir, Dividir, Organizar | Unir dos PDF; dividir con `1-3, 5, 8-`; girar, quitar y mover. Revisar número y orden de páginas, y probar Cancelar. |
| Comprimir PDF | PDF con fotos en los tres niveles. Pesa menos y el texto se sigue copiando. |
| Firmar, Editar, Números, Marca | Hoja normal, girada 90° y con CropBox. El PDF coincide con la vista. Al revisar con `pdftoppm`, usar `-cropbox`. |
| Borrar de verdad | `pruebas/archivos/recuadro.pdf`. `pdftotext` ya no muestra lo tapado y sí lo demás. |
| Reparar | `pruebas/archivos/xref-cortado.pdf`. Abre con sus dos páginas. |
| Sacar imágenes | `pruebas/archivos/fax-ccitt.pdf`. Sale un PNG. |
| Proteger, Quitar contraseña | Proteger, abrir con la clave (`pdfinfo -upw`), quitarla y abrir sin ella. |
| Formularios | PDF con texto, casillas y listas, con y sin «Dejarlo fijo». |
| PDF a Word, Excel, PowerPoint, Markdown | PDF con títulos, imagen y tabla con bordes. Abrir el resultado en LibreOffice. |
| PDF/A | Convertir a 2b y validar con veraPDF. |
| OCR, Escanear | Escaneo a 150 ppp o más y foto de una hoja. Buscar texto en el PDF y revisar el `.txt`. |
| Traducir | PDF corto inglés → español; luego cortar la red y repetir. En Chrome automatizado el Translator falla y fuerza Bergamot. |
| Resumir | «Frases importantes» sin red; «Con IA» sin Summarizer pide permiso para descargar la IA. Repetir sin red y probar Cancelar. Si se rechaza la descarga, verificar el aviso de Cloudflare. |
| Imágenes | JPG con orientación EXIF, PNG transparente, WebP y HEIC. Revisar orientación, transparencia y peso. |
| Quitar fondo, Mejorar, Caras | Persona y objeto; foto de ≤1 MP; foto de grupo. La primera vez baja los modelos. |
| HTML a PDF por URL | Con la API local en `MODO_PRUEBAS`. En producción, Turnstile necesita una persona. |
| Pedir firmas | En dos perfiles de Chrome, crear, firmar y devolver el .navaja. Abrir la respuesta con el historial y también con el código manual. |
| Sin internet | Usar la herramienta una vez, cortar la red, recargar y repetir. |
| Compartir (Android) | Instalar la app y compartirle un PDF o una foto. |
