// Mide el peso del WASM de anydoc (sin comprimir, gzip -9 y brotli -q 11)
// y el tiempo de initSync (mediana de 3).
// Uso: deno run -A --no-lock pruebas/anydoc-peso.ts
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const raiz = fileURLToPath(new URL("../.prueba-anydoc/", import.meta.url));
const wasmJs = join(raiz, "anydoc-wasm", "anydoc_wasm.js");
const wasmBin = join(raiz, "anydoc-wasm", "anydoc_wasm_bg.wasm");

const median = (valores: number[]) => {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)];
};

async function comprimido(comando: string, args: string[], ruta: string) {
  try {
    const salida = await new Deno.Command(comando, {
      args: [...args, ruta],
      stdout: "piped",
      stderr: "piped",
    }).output();
    if (!salida.success) {
      throw new Error(new TextDecoder().decode(salida.stderr).trim() || `${comando} falló`);
    }
    return salida.stdout.length;
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) return null;
    throw e;
  }
}

const bytes = await Deno.readFile(wasmBin);
const sinComprimir = bytes.length;
const gzip = await comprimido("gzip", ["-9", "-c"], wasmBin);
const brotli = await comprimido("brotli", ["-q", "11", "-c"], wasmBin);

function porcentaje(tam: number | null) {
  if (tam === null) return "—";
  return `${(100 * tam / sinComprimir).toFixed(1)} % (${(100 * (1 - tam / sinComprimir)).toFixed(1)} % menos)`;
}

console.log("| Formato | Bytes | Respecto al original |");
console.log("| --- | ---: | ---: |");
console.log(`| WASM sin comprimir | ${sinComprimir} | 100.0 % |`);
console.log(`| gzip -9 | ${gzip ?? "no disponible"} | ${gzip === null ? "—" : porcentaje(gzip)} |`);
console.log(`| brotli -q 11 | ${brotli ?? "no disponible"} | ${brotli === null ? "—" : porcentaje(brotli)} |`);
if (gzip === null) console.log("\nAviso: no se encontró el comando `gzip`.");
if (brotli === null) console.log("\nAviso: no se encontró el comando `brotli`; solo se midió gzip.");

const tiempos: number[] = [];
for (let i = 0; i < 3; i++) {
  // Una URL distinta fuerza una instancia nueva del módulo JS para medir initSync.
  const url = new URL(`file://${wasmJs}`);
  url.search = `?init=${i}`;
  const anydoc = await import(url.href);
  const inicio = performance.now();
  anydoc.initSync({ module: bytes });
  tiempos.push(performance.now() - inicio);
}

console.log(`\ninitSync (mediana de 3): ${median(tiempos).toFixed(1)} ms`);
console.log(`Tiempos de initSync: ${tiempos.map((t) => t.toFixed(1)).join(" / ")} ms`);
