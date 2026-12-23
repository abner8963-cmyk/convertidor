# Resumen local en español

Prueba del 23 de diciembre de 2026 en Chrome 158 headless con Puppeteer desde Deno,
Ryzen 5 7430U, 16 GB de RAM y seis hilos. Se usó CPU para ambos modelos.
El servidor local envió COOP `same-origin` y COEP `require-corp`.
Las descargas desde Hugging Face funcionaron con CORS, sin proxy ni cambios de cabeceras.

El informe ficticio tiene 2,917 palabras (16,042 caracteres). Incluye doce secciones
similares sobre barrios con distintas cantidades de tomas y avisos. Se revisó si el
resumen distinguía esas cifras locales de las globales, conservaba el presupuesto de
ocho millones de pesos y diferenciaba la meta de pérdidas (18 %) del avance (24 %).
También se buscó la decisión de rechazar el aumento de tarifas y la suspensión de
pagos tras detectar facturas duplicadas.

wllama 4.1.0, GGUF Q4_K_M, contexto de 4,096 tokens y temperatura cero.
Una corrida por modelo en serie, con los pesos guardados. Se dividió el texto en dos
partes de hasta 8,500 caracteres. Para cada una se pidieron cuatro puntos y para la
síntesis final, seis. Se midió el tiempo desde la carga del modelo hasta la última
respuesta y se separó el arranque. La RAM es el pico de la suma de PSS de los
procesos de Chrome, muestreada cada dos segundos en Linux. Incluye el navegador.

| Modelo | Descarga | Arranque | Dos partes y síntesis | RAM máxima |
| --- | ---: | ---: | ---: | ---: |
| [Gemma 3 1B IT](https://huggingface.co/unsloth/gemma-3-1b-it-GGUF) | 806 MB | 1.1 s | 139.5 s | 1.42 GiB |
| [Qwen2.5 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) | 1,117 MB | 2.2 s | 251.6 s | 1.80 GiB |

**Elección.** Gemma fue más rápido, necesitó menos memoria y dio seis viñetas breves.
Conservó el presupuesto y el rechazo de la subida de tarifas, pero confundió cinco
calles con cinco barrios. Omitió la meta, el avance y la suspensión de pagos.
Qwen conservó el presupuesto, repitió la numeración, atribuyó 75 tomas a cada barrio
y llegó al límite de tokens en las tres respuestas. Ninguno fue fiable para comparar
cifras entre barrios. Una sola prueba con secciones repetitivas no mide la calidad
en otros tipos de documentos.

El tiempo de red se excluyó porque hubo interrupciones y se reanudaron las descargas.
La prueba de CPU dejó la selección de capas de wllama por defecto. Chrome se lanzó
con `--disable-gpu` y no ofreció un adaptador WebGPU.

## Prueba de la interfaz

Se generaron dos PDF en español con PostScript y Ghostscript, sin archivos personales.
Se abrió `/resumir-pdf/` con el service worker activo, Summarizer desactivado y la API
bloqueada. Se eligió «Con IA», español y extensión media. Los tiempos incluyen lectura
del PDF, carga de Gemma desde caché, generación y presentación del resultado.

- Cinco páginas con el mismo informe, **151.8 s**. Se mostraron dos partes y una
  síntesis. Conservó el presupuesto y la decisión sobre tarifas. Confundió pérdidas
  del 24 % con una reducción del 24 %.
- Una página con el inicio y el cierre del informe, **26.4 s** tras recargar sin
  conexión. Recuperó las cifras de presupuesto, meta y avance, y los cuatro barrios
  pendientes. En ambos casos se mostró «IA en tu equipo (Gemma)».
- Sin modelo se comprobó el aviso de 806 MB, el avance de la descarga y la cancelación.
  Rechazar la descarga llevó al permiso de Cloudflare. Sin red se ofreció «Frases
  importantes». Cancelar durante la inferencia detuvo la tarea sin pasar al servidor.
