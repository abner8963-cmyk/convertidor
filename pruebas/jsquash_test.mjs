import { comprimirImagen, NIVELES_IMG } from "../lib/trabajos.mjs";
import { optimizarPng } from "../lib/jsquash/optimizar.mjs";

Deno.test("Comprimir imagen usa OxiPNG si reduce el PNG y conserva el indexado si falla", async () => {
  const ancho = 128, alto = 128;
  const rgba = new Uint8ClampedArray(ancho * alto * 4);
  for (let i = 0; i < ancho * alto; i++) {
    rgba[i * 4] = i % 3 * 127;
    rgba[i * 4 + 3] = 255;
  }
  const mapa = { width: ancho, height: alto, close() {} };
  const originales = { createImageBitmap: globalThis.createImageBitmap, OffscreenCanvas: globalThis.OffscreenCanvas };
  globalThis.createImageBitmap = () => Promise.resolve(mapa);
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; }
    getContext() {
      return { drawImage() {}, rotate() {}, translate() {}, getImageData: () => ({ data: rgba }) };
    }
  };

  try {
    const archivo = new File([rgba], "prueba.png", { type: "image/png" });
    const nivel = NIVELES_IMG.maxima;
    const base = await comprimirImagen(archivo, nivel, "png");
    // En «Poco» y «Recomendado» no se usa OxiPNG (es unas 3 veces más lento).
    const sinOxi = await comprimirImagen(archivo, NIVELES_IMG.ligera, "png", () => { throw new Error("No debía llamarse"); });
    const sinOxiBase = await comprimirImagen(archivo, NIVELES_IMG.ligera, "png");
    if (sinOxi.bytes.length !== sinOxiBase.bytes.length) throw new Error("«Poco» no debe usar OxiPNG.");
    const reducido = await comprimirImagen(archivo, nivel, "png", optimizarPng);
    if (reducido.tipo !== "image/png" || reducido.bytes.length >= base.bytes.length) {
      throw new Error("El WASM debe reducir la salida indexada de la prueba.");
    }
    const respaldo = await comprimirImagen(archivo, nivel, "png", () => { throw new Error("WASM no disponible"); });
    const mayor = await comprimirImagen(archivo, nivel, "png", (bytes) => new Uint8Array(bytes.length + 1));
    for (const resultado of [respaldo, mayor]) {
      if (resultado.bytes.length !== base.bytes.length || !resultado.bytes.every((byte, i) => byte === base.bytes[i])) {
        throw new Error("Se deben conservar los bytes del PNG indexado.");
      }
    }
  } finally {
    Object.assign(globalThis, originales);
  }
});
