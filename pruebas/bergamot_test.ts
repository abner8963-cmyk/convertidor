import { descomprimirAdjunto, rutaBergamot, traducirEnWorker, verificarAdjunto } from "../traducir/cliente.mjs";
import { modelos } from "../traducir/modelos.mjs";

const carpeta = new URL("../traducir/", import.meta.url);

Deno.test("Integridad y tamaño de los 30 gzip de Bergamot", async () => {
  for (const { archivos } of Object.values(modelos)) {
    for (const archivo of Object.values(archivos)) {
      const gzip = await Deno.readFile(new URL(archivo.ruta, carpeta));
      await verificarAdjunto(archivo, gzip);
      if (gzip.byteLength >= 25 * 1024 ** 2) throw new Error(`Archivo demasiado grande: ${archivo.ruta}`);
    }
  }
});

const casos = [
  { de: "es", a: "en", texto: "El gato duerme en el sofá.", esperado: /\bthe cat\b.*\b(?:sofa|couch)\b/i },
  { de: "en", a: "es", texto: "The cat sleeps on the sofa.", esperado: /\bel gato\b.*\bsofá(?:[.\s]|$)/i },
  { de: "pt", a: "es", texto: "O gato dorme no sofá.", esperado: /\bel gato\b.*\bsofá(?:[.\s]|$)/i },
] as const;

for (const { de, a, texto, esperado } of casos) {
  Deno.test(`Bergamot WASM ${de} → ${a}`, async () => {
    const signal = AbortSignal.timeout(300_000);
    const pares = rutaBergamot(de, a);
    if (!pares) throw new Error(`Ruta de traducción ausente: ${de} → ${a}`);
    const datos = [];
    for (const par of pares) {
      const archivos = Object.fromEntries(await Promise.all(
        Object.entries(modelos[par as keyof typeof modelos].archivos).map(async ([tipo, archivo]) => {
          const gzip = await Deno.readFile(new URL(archivo.ruta, carpeta));
          return [tipo, await descomprimirAdjunto(new Response(gzip), signal)];
        }),
      ));
      datos.push({ par, archivos });
    }
    const [resultado] = await traducirEnWorker(datos, [texto], signal);
    if (!esperado.test(resultado)) throw new Error(`Traducción inesperada: ${resultado}`);
  });
}
