# MuPDF.js 1.28.6

Distribución de Artifex publicada como [mupdf 1.28.6 en npm](https://www.npmjs.com/package/mupdf/v/1.28.6), con licencia AGPL-3.0-or-later. Los archivos provienen del [tarball de npm](https://registry.npmjs.org/mupdf/-/mupdf-1.28.6.tgz). El paquete identifica el repositorio de [código fuente de MuPDF](https://cgit.ghostscript.com/mupdf.git/) y el registro de npm identifica la revisión `da5f5eb890d7b3fb76903160b5f7f48ba1301492`.

Del directorio `package/dist/` se copiaron los dos módulos JavaScript y el binario WebAssembly. Se cambió la extensión de los módulos a `.mjs` y se ajustó la ruta de importación en `mupdf.mjs`. La licencia se copió de `package/LICENSE`.

| Archivo | SHA-256 | Bytes | Bytes con gzip |
| --- | --- | ---: | ---: |
| `mupdf.mjs` | `eed652ad440e86b62c020af240848c6b8355336bea692cd4d79b1ae33f422f78` | 103251 | 21935 |
| `mupdf-wasm.mjs` | `44048fd1374dc17677947d8434338d0620f9e2581ab5f371904a931388dc531b` | 28861 | 8180 |
| `mupdf-wasm.wasm` | `931bc5fd7bda904582289e4f1428d0c89d95a90d2bba0be99a773cdbb446e027` | 10416688 | 4743834 |
| `LICENSE` | `57c8ff33c9c0cfc3ef00e650a1cc910d7ee479a8bc509f6c9209a7c2a11399d6` | 34520 | — |

El navegador solicita 10548800 bytes de MuPDF.js. La suma con `gzip -n -c` por archivo es 4773949 bytes. El módulo de integración de Navaja PDF se carga junto con la biblioteca. La licencia y este documento quedan disponibles en el repositorio.
