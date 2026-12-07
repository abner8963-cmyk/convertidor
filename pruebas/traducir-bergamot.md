# Bergamot para Traducir PDF

El motor elegido es el WASM oficial de Firefox v0.6.0 (MPL-2.0), publicado en [Remote Settings](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-wasm/records). El código y la receta del motor viven en [mozilla/translations](https://github.com/mozilla/translations/tree/1de4a085d3a7afb625c51a60aabb5ad298e4059f/inference). Firefox incluye el cargador Emscripten. El [paquete de BrowserMT](https://github.com/browsermt/bergamot-translator/tree/main/wasm/module) es otra distribución MPL-2.0 con su propio worker, publicada como `@browsermt/bergamot-translator` 0.4.9. Se eligió la distribución de Firefox para usar su generación de modelos base-memory.

Los [modelos base-memory Release de Mozilla](../traducir/modelos/BUILD.md) se sirven
desde el mismo origen que la app. El aviso y el avance cuentan los bytes gzip pendientes
y muestran MB decimales.

| Dirección | Versión Firefox | Pesos / vocabulario / lista (MB) | Total (MB) |
| --- | --- | ---: | ---: |
| de → en | 2.0 | 22.40 / 0.41 / 2.63 | 25.44 |
| en → de | 2.1 | 22.99 / 0.41 / 2.31 | 25.72 |
| en → es | 2.1 | 22.70 / 0.41 / 2.27 | 25.37 |
| en → fr | 2.0 | 23.05 / 0.41 / 2.30 | 25.75 |
| en → it | 2.1 | 23.89 / 0.41 / 2.21 | 26.51 |
| en → pt | 2.1 | 23.34 / 0.41 / 2.12 | 25.87 |
| es → en | 2.0 | 23.29 / 0.41 / 2.54 | 26.24 |
| fr → en | 2.0 | 23.18 / 0.41 / 2.65 | 26.23 |
| it → en | 2.0 | 23.30 / 0.41 / 2.53 | 26.24 |
| pt → en | 2.0 | 22.70 / 0.41 / 2.49 | 25.60 |

Las diez direcciones directas requieren **258.98 MB** (258,981,978 bytes).
El archivo más grande pesa **22.79 MiB** y cada
archivo queda por debajo del [límite de 25 MiB de Workers Static Assets](https://developers.cloudflare.com/workers/platform/limits/#static-assets).

Los veinte pares entre idiomas distintos del inglés pasan por inglés. Por ejemplo,
pt → es usa pt → en y en → es. Elegir el mismo idioma conserva el texto.

Los archivos `.gzbin` siguen el criterio de las partes `.gz.00` de LibreOffice.
Llegan como binarios y el cliente los descomprime con `DecompressionStream("gzip")`.
El service worker deja pasar estas solicitudes directamente a la red. El cliente verifica
cada descarga y guarda el gzip en `convertidor-traducir-2` bajo demanda. Los modelos quedan
fuera de la caché general y de la precarga. El texto se procesa dentro del worker de Navaja PDF.

## Prueba en Deno

Desde la raíz, `deno test --cached-only --allow-read pruebas/bergamot_test.ts` verifica
los 30 gzip locales y ejecuta el worker y WASM de la app para es → en, en → es y
pt → es por pivote en inglés. Las pruebas de Bergamot funcionan sin conexión.
