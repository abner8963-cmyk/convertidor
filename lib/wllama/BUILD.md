# wllama 4.1.0

[Proyecto](https://github.com/ngxson/wllama) · [npm](https://www.npmjs.com/package/@wllama/wllama/v/4.1.0) · [MIT](LICENSE)

Con `npm pack @wllama/wllama@4.1.0`, extraer el paquete y copiar sin cambios
`esm/index.js`, `esm/wasm/wllama.wasm` y `LICENCE` (como `LICENSE`) a esta carpeta.
El módulo incluye el código del worker. La app indica la ruta local del WASM y desactiva
la descarga automática de la versión de compatibilidad con `setCompat(null)`.

El GGUF se descarga por separado con permiso. Ver [README](../../README.md).
