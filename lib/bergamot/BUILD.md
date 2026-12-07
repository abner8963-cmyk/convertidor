# Bergamot WASM para Navaja PDF

- Motor oficial de Firefox v0.6.0, compilado de
  [mozilla/translations en `1de4a085d3a7afb625c51a60aabb5ad298e4059f`](https://github.com/mozilla/translations/tree/1de4a085d3a7afb625c51a60aabb5ad298e4059f/inference).
  El registro [translations-wasm](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-wasm/records)
  identifica este binario con la versión de registro 3.0.
- `bergamot-translator.wasm` es el [adjunto oficial](https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-wasm/05082c31-aee8-4249-9e01-c1865afd7520.wasm)
  sin cambios, de 4 960 506 bytes. Su SHA-256 es
  `a3a89d9ad0a4ed8f27bf3e403701b23f5709816f6376438503f2fa5b0182c2dc`.
- `bergamot-translator.mjs` viene del [cargador de Firefox](https://github.com/mozilla-firefox/firefox/blob/2c8de06acae0a9edcbd1e0e49f951a0cbfe427a2/toolkit/components/translations/bergamot-translator/bergamot-translator.js).
  Se agregó la exportación de `loadBergamot` y se reemplazó el `this` implícito por `globalThis`
  al enlazar las exportaciones WASM, para poder ejecutarlo como módulo ES.
- `worker.mjs` adapta las llamadas de [Firefox](https://github.com/mozilla-firefox/firefox/blob/2c8de06acae0a9edcbd1e0e49f951a0cbfe427a2/toolkit/components/translations/content/translations-engine.worker.js)
  para manejar lotes de texto plano directos o por pivote en un Web Worker.
- La receta original es [inference/scripts/build-wasm.py](https://github.com/mozilla/translations/blob/1de4a085d3a7afb625c51a60aabb5ad298e4059f/inference/scripts/build-wasm.py).
  Se puede recuperar el binario publicado desde el enlace de arriba y verificarlo con
  `sha256sum bergamot-translator.wasm`. La licencia de Mozilla acompaña estos archivos.

El [manifiesto de modelos](../../traducir/modelos.mjs) fija las direcciones, versiones, tamaños y
SHA-256 de los adjuntos oficiales. Véase la [investigación](../../pruebas/traducir-bergamot.md)
para el desglose por dirección y las pruebas.
