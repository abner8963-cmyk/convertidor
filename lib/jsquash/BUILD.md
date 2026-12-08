# OxiPNG para Comprimir imagen

Archivos de [`@jsquash/oxipng@2.3.0`](https://www.npmjs.com/package/@jsquash/oxipng/v/2.3.0), del proyecto [jamsinclair/jSquash](https://github.com/jamsinclair/jSquash/tree/main/packages/oxipng). Se usa el build de un hilo de `codec/pkg`. El paquete publica el glue JavaScript con Apache-2.0 y el aviso MIT de OxiPNG (identificado como v3.0.0 en `codec/pkg/README.md`).

Para actualizar los archivos publicados se puede repetir esta extracción desde la raíz del repo:

```bash
temporal="$(mktemp -d)"
curl -fsSL https://registry.npmjs.org/@jsquash/oxipng/-/oxipng-2.3.0.tgz |
  tar xz -C "$temporal" --strip-components=1
cp "$temporal/codec/pkg/squoosh_oxipng.js" lib/jsquash/squoosh_oxipng.mjs
cp "$temporal/codec/pkg/squoosh_oxipng_bg.wasm" lib/jsquash/
cp "$temporal/LICENSE" lib/jsquash/LICENSE
cp "$temporal/codec/LICENSE.codec.md" lib/jsquash/OxiPNG.LICENSE
```

| Archivo | Bytes | SHA-256 |
| --- | ---: | --- |
| `squoosh_oxipng.mjs` | 6307 | `ac29a688c0311c09a809e33d06c9702e84c9242169f81a04589d69a8ad6a782b` |
| `squoosh_oxipng_bg.wasm` | 164172 | `5ea3e53c0b4fc1b4e8d1511d35b89329d9376bec75a9c4d3c054774487e5f9a3` |

El glue se copia byte por byte con extensión `.mjs` para cargarlo como ESM fuera de npm. El worker importa el módulo al comprimir su primer PNG. El service worker guarda el glue y el WASM a medida que se descargan.
