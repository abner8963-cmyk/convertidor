# Plan de Navaja PDF (2026-11-19)

Al empezar: 24 herramientas, una página por herramienta para Google (generar.py), nombre Navaja PDF. Al 2026-12-15: 38 herramientas.

## Fase 1 — Tanda rápida (sin servidor) ✅ HECHA 2026-11-19
1. Recortar PDF (márgenes o una zona; CropBox con pdf-lib)
2. Reparar PDF (qpdf, ya incluido)
3. Llenar formularios PDF (pdf-lib)
4. Sacar las imágenes de un PDF
5. Hojas en blanco en Organizar
6. Dibujo a mano libre en Editar

## Fase 2 — Las más buscadas ✅ HECHA 2026-11-20
7. PDF a Word (texto y párrafos con PDF.js → .docx)
8. Redactar: borrar de verdad (hoy «Tapar» deja el texto dentro)
9. HEIC a JPG (libheif en WASM)

## Fase 3 — Que se sienta app ✅ HECHA 2026-11-21
10. Encadenar herramientas («Seguir con…», como los Workflows de iLovePDF)
11. Abrir desde «Compartir» en el celular (Web Share Target en el manifest)
12. Escanear: girar solo + OCR en el mismo paso

## Fase 4 — Resto de iLovePDF y extras de imagen ✅ HECHA 2026-11-21
13. Comparar dos PDF ✅
14. PDF a Markdown ✅
15. PDF a PowerPoint ✅
16. PDF a Excel ✅
17. PDF a PDF/A (Ghostscript WASM, AGPL) ✅
18. Quitar fondo ✅
19. Mejorar y ampliar foto ✅
20. Marca de agua en imágenes ✅
21. Difuminar caras ✅

## Fase 5 — Con servidor ☁ ✅
22. HTML a PDF desde URL o archivo (Cloudflare Browser Rendering)
23. Pedir firmas a otros (editor compartido con Firmar PDF, cifrado en el dispositivo, clave en el #, borrado a 7 días)
24. Traducir PDF a Word y texto · 25. Resumir PDF a Markdown (IA integrada de Chrome o Cloudflare Workers AI con aviso)
26. Contra abuso con Turnstile, pase de una hora, límites por IP y topes diarios sin escrituras de KV

## Fase 5b — Sin depender de Cloudflare (acordado 2026-12-01)
HTML a PDF sigue con Cloudflare. Traducir, Resumir y Pedir firmas en este orden de respaldo: 1) en el dispositivo sin internet → 2) Space propio en Hugging Face → 3) Cloudflare.
34. Traducir sin internet ✅ (motor Bergamot y modelos de Firefox en vez de Opus-MT; español, inglés, portugués, francés, alemán e italiano)
35. Resumir sin internet: resumen por frases, sin modelo ✅ · modelo local de ~1 GB (wllama): pospuesto
36. Pedir firmas por archivo cifrado (WhatsApp/correo), sin servidor
37. Space de Hugging Face: traducir (NLLB/Opus-MT) y luego resumir, como respaldo antes de Cloudflare

## Fase 6 — Lanzamiento
27. Ícono con navaja (PNG 192/512 para Play Store) · 28. Página de privacidad y contacto
29. Inglés · 30. Dominio navajapdf.me (lo saca el usuario con GitHub Student Pack)
31. Estadísticas sin cookies (Cloudflare) · 32. Donaciones
33. Play Store: TWA con PWABuilder, cuenta 25 USD, prueba cerrada 12 personas × 14 días, assetlinks.json

Pendiente del usuario: probar en el celular Firmar, Editar, OCR, Proteger, herramientas de imagen, Compartir, MuPDF, Traducir y Quitar fondo.

## Repos de GitHub para mejorar Navaja (verificados con la API de GitHub el 2026-12-01)
Licencia · estrellas · último cambio. Revisar peso y API antes de usar.
- mozilla/translations — MPL-2.0 · 384 · 2026-11 — traductor sin internet de Firefox (Bergamot), modelos chicos → 34
- huggingface/transformers.js — Apache-2.0 · 16k · 2026-12 — modelos de IA en el navegador (traducir, resumir) → 34/35
- ngxson/wllama — MIT · 1.4k · 2026-11 — llama.cpp en WASM, sin GPU → 35
- mlc-ai/web-llm — Apache-2.0 · 19k · 2026-11 — LLM en el navegador con WebGPU → 35
- scribeocr/scribe.js — AGPL-3.0 · 328 · 2026-12 — OCR sobre Tesseract con mejor capa de texto → pendiente 20
- puffinsoft/jscanify — MIT · 1.8k · 2026-07 — detectar hoja, enderezar perspectiva → Escanear / OCR
- ArtifexSoftware/mupdf.js — AGPL-3.0 · 614 · 2026-07 — MuPDF: reparar, tapar de verdad, extraer texto/imágenes → 18a, 15
- mozilla/pdf.js — Apache-2.0 · 54k — ya en uso; decodificadores JBIG2/CCITT → 18c
- cantoo-scribe/pdf-lib — MIT · 366 · 2026-11 — fork mantenido de pdf-lib (el original no cambia desde 2024)
- GoogleChromeLabs/comlink — Apache-2.0 · 13k · 2026-11 — Web Workers fáciles → 17
- embedpdf/embed-pdf-viewer — Apache-2.0 parcial (revisar) · 4.7k · 2026-12 — PDFium en WASM, visor/miniaturas rápidas → 17
- jamsinclair/jSquash — Apache-2.0 · 752 · 2026-01 — MozJPEG, OxiPNG, WebP, AVIF → Comprimir imagen/PDF
- vbuch/node-signpdf — MIT · 944 · 2026-11 — firma digital con certificado (e.firma) → Firmar
- ArtifexSoftware/pdf2docx — MIT · 3.5k · 2026-05 — PDF a Word en Python (vía Pyodide) → PDF a Word
- pyodide/pyodide — MPL-2.0 · 15k · 2026-12 — Python en el navegador
- dolanmiu/docx — MIT · 6k · 2026-11 — ya en uso para crear .docx
- docling-project/docling — MIT · 71k · 2026-12 — PDF a Markdown/estructura con IA (servidor/Space)
- datalab-to/marker — Apache-2.0 (pesos con restricciones) · 41k — PDF a Markdown de alta calidad (servidor/Space)
- vladmandic/human — MIT · 3.4k · 2025-12 — detección de caras alterna → Difuminar caras
- thekevinscott/UpscalerJS — MIT · 906 · 2026-12 — ampliar fotos con IA → Mejorar foto
- imgly/background-removal-js — AGPL-3.0 · 7.4k · 2025-07 — quitar fondo (alternativa a MODNet)
- vslavik/diff-pdf — GPL-2.0 · 4.4k · 2026-11 — idea de comparación visual → Comparar PDF
- gitbrent/PptxGenJS — MIT · 6.4k — crear .pptx → PDF a PowerPoint
- mixmark-io/turndown — MIT · 11.5k — HTML a Markdown → PDF a Markdown
- MikeKovarik/exifr — MIT · 1.3k · 2024 (sin cambios) — leer EXIF/GPS → quitar metadatos de fotos
- jimmywarting/StreamSaver.js — MIT · 4.4k — guardar archivos enormes sin llenar la memoria
- Stirling-Tools/Stirling-PDF — MIT + partes de pago · 98k — referencia de funciones (servidor Java)
- py-pdf/sample-files — CC-BY-SA-4.0 · 91 · 2026-11 — PDFs de prueba → pendiente 15
- qpdf/qpdf — Apache-2.0 · 5.6k — ya en uso; recompilar con excepciones → 18a
- firecrawl/anydoc — MIT · 24k · 2026-11 — Word/Excel/PowerPoint/OpenDocument/RTF/EPUB/CSV/PDF a Markdown en Rust, con versión WASM local (@firecrawl/anydoc-wasm, ~6.7 MB sin comprimir); NO usar su OCR «hosted» (sube el archivo a Firecrawl) → PDF a Markdown y herramienta nueva «Documentos a Markdown»
- pdfme/pdfme — MIT · 5.2k · 2026-12 — plantillas y formularios PDF en el navegador → Llenar formularios y herramienta nueva «Documentos en serie» (una plantilla + lista de datos)
- ffmpegwasm/ffmpeg.wasm — MIT · 18k · 2026-09 — FFmpeg en el navegador (@ffmpeg/core 0.12.10, paquete de 65 MB sin comprimir: cargarlo solo al usar la herramienta) → herramientas nuevas de audio y video (convertir, recortar, extraer audio, comprimir)

### Orden de pruebas (solo los que mejoran herramientas existentes; de mayor a menor mejora)
1. mupdf.js — Reparar, Editar (tapar de verdad), Sacar imágenes (incl. JBIG2/CCITT), extracción de texto para PDF a Word/Markdown/Traducir → ✅ integrado en Reparar, Borrar de verdad y Sacar imágenes; falta probar la extracción de texto
2. scribe.js + jscanify — OCR, Leer texto, Escanear documento → scribe.js medido y descartado (peor español a 150/300 ppp, +16.6 MB); se agregaron griego y hebreo con Tesseract; jscanify medido 2026-12-21 y descartado (pruebas/escanear.md: no gana en fotos reales, +2.7 MiB de OpenCV; solo gana con mesa casi blanca)
3. mozilla/translations — Traducir PDF sin internet → ✅ integrado
4. comlink — velocidad y botón cancelar en todas las herramientas pesadas → ✅ integrado en Unir, Dividir, Organizar, Números, Marca de agua, Comprimir PDF y Comprimir imagen; faltan las demás
5. jSquash — Comprimir imagen y Comprimir PDF → ✅ solo OxiPNG, en el nivel «Mucho»; MozJPEG y WebP descartados (pruebas/jsquash.md)
6. wllama — Resumir PDF sin internet → pospuesto; en su lugar, resumen por frases ✅
7. pdf2docx + Pyodide — PDF a Word (pesado; probar si vale la descarga) → medido y descartado (41 MB, 13–52 veces más lento); tablas con bordes hechas con código propio ✅ (pruebas/tablas-word.md)
8. background-removal-js — Quitar fondo (comparar contra MODNet) → ✅ su modelo ISNet quedó como opción «Objetos»; MODNet sigue en «Personas» (pruebas/quitar-fondo.md)
9. cantoo pdf-lib — menos errores en Unir/Dividir/Organizar/Editar → medido 2026-12-17 y no integrado
10. EmbedPDF — miniaturas y vistas más rápidas → no integrado (+4.4 MB); de esta prueba salieron las miniaturas de Organizar con MuPDF ✅ (VERSION 45)
11. UpscalerJS — Mejorar foto (comparar contra Real-ESRGAN) → no integrado (no mejora a bicúbico de forma clara)
12. human — Difuminar caras (comparar contra YuNet) → no integrado; salió la búsqueda de YuNet por recortes ✅ (pruebas/caras.md, VERSION 44)
13. PptxGenJS / turndown — PDF a PowerPoint / Markdown → descartados 2026-12-21: la app ya escribe un .pptx válido que LibreOffice abre bien, y PDF a Markdown no pasa por HTML
14. StreamSaver — guardar archivos enormes en el celular → descartado 2026-12-21: las salidas ya están completas en memoria antes de guardarse, así que no baja el pico de RAM; sin cambios desde 2022
15. anydoc (WASM) — PDF a Markdown (comparar contra lo actual); si gana, también herramienta nueva «Word/Excel/PowerPoint/EPUB a Markdown» (agregado 2026-12-17) → medido 2026-12-21 y no integrado (pruebas/anydoc.md: no gana en calidad, +2.9 MB, 7 veces más lento en 98 págs.); la herramienta nueva queda sin medir
16. pdfme — Llenar formularios (comparar contra pdf-lib actual); si gana, también herramienta nueva «Documentos en serie» (agregado 2026-12-17) → revisado 2026-12-21: no llena campos reales (escribe encima con plantilla; para campos usa su copia de pdf-lib); solo sirve para la herramienta nueva «Documentos en serie»
17. ffmpeg.wasm — herramientas nuevas de audio y video (Navaja hoy no tiene); medir peso, velocidad y memoria en el celular antes de integrar (agregado 2026-12-17) → para después, cuando se agreguen audio y video (núcleo GPL-2.0+, ~32 MB)
Banco de pruebas para todas: py-pdf/sample-files + los archivos reales del pendiente 15.

### Para después (también se pueden integrar; herramientas nuevas, servidor o respaldo)
1. node-signpdf — Firmar con certificado (e.firma): firma digital válida, no solo dibujo (herramienta nueva o modo nuevo de Firmar)
2. docling — PDF a Word/Markdown con IA en el Space de Hugging Face (respaldo de mejor calidad)
3. marker — igual que docling; comparar ambos en el Space (pesos con restricciones comerciales: revisar)
4. exifr — herramienta nueva «Quitar datos ocultos de fotos» (GPS, cámara, fecha)
5. web-llm — Resumir más rápido en equipos con WebGPU (complemento de wllama)
6. qpdf con excepciones — solo si MuPDF.js no repara lo suficiente
7. decodificadores JBIG2/CCITT de pdf.js — solo si MuPDF.js no saca bien esas imágenes
8. diff-pdf — idea para una vista de diferencias en Comparar PDF
9. MuPDF en más herramientas (ya se baja, no suma peso): PDF a Word/Markdown/Excel/PowerPoint (texto con posición y fuentes), Comprimir PDF (recomprimir imágenes), texto para Traducir/Resumir, Unir/Dividir/Organizar sin perder marcadores y enlaces, Llenar formulario, PDF a imágenes/miniaturas/Comparar, Proteger AES-256, herramienta nueva «Limpiar PDF» (metadatos, JavaScript, adjuntos). Confirmar antes que mupdf.js trae cada función.
