// Banco privado de anydoc. Convierte cada PDF de .prueba-anydoc/pdf/ tres
// veces, mide la mediana y guarda el resultado en
// .prueba-anydoc/salida/<nombre>.anydoc.md.
// Uso: deno run -A --no-lock pruebas/anydoc-banco.ts
import { fileURLToPath } from "node:url";
import { basename, join } from "node:path";

const raiz = fileURLToPath(new URL("../.prueba-anydoc/", import.meta.url));
const dirPdf = join(raiz, "pdf");
const dirSalida = join(raiz, "salida");
const wasmJs = join(raiz, "anydoc-wasm", "anydoc_wasm.js");
const wasmBin = join(raiz, "anydoc-wasm", "anydoc_wasm_bg.wasm");

await Deno.mkdir(dirSalida, { recursive: true });

const anydoc = await import(new URL(`file://${wasmJs}`).href);
anydoc.initSync({ module: await Deno.readFile(wasmBin) });

const median = (valores: number[]) => {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)];
};

const archivos: string[] = [];
for await (const entrada of Deno.readDir(dirPdf)) {
  if (entrada.isFile && /\.pdf$/i.test(entrada.name)) archivos.push(entrada.name);
}
archivos.sort();

if (!archivos.length) throw new Error(`No hay PDF en ${dirPdf}`);

console.log("| PDF | Mediana (ms) | Tiempos (ms) | Bytes MD | Palabras |");
console.log("| --- | ---: | --- | ---: | ---: |");

for (const archivo of archivos) {
  const bytes = await Deno.readFile(join(dirPdf, archivo));
  const nombre = basename(archivo, ".pdf");
  const tiempos: number[] = [];
  let markdown = "";
  for (let intento = 0; intento < 3; intento++) {
    const inicio = performance.now();
    markdown = anydoc.toMarkdownBytes(bytes, "pdf");
    tiempos.push(performance.now() - inicio);
  }
  const destino = join(dirSalida, `${nombre}.anydoc.md`);
  await Deno.writeTextFile(destino, markdown);
  const palabras = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
  const bytesMd = new TextEncoder().encode(markdown).length;
  console.log(
    `| ${archivo} | ${median(tiempos).toFixed(1)} | ${
      tiempos.map((t) => t.toFixed(1)).join(" / ")
    } | ${bytesMd} | ${palabras} |`,
  );
}
