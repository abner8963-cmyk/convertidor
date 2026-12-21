// Compara la salida de anydoc con la de la app (PDF a Markdown) para cada PDF
// que tenga ambos archivos en .prueba-anydoc/salida/:
//   <nombre>.anydoc.md  y  <nombre>.app.md
// La salida de la app la guarda el dueño desde Playwright; aquí solo se lee.
// Uso: deno run -A --no-lock pruebas/anydoc-comparar.ts [carpeta_salida]
import { fileURLToPath } from "node:url";
import { basename, join } from "node:path";

const raiz = fileURLToPath(new URL("../.prueba-anydoc/", import.meta.url));
const dirPdf = join(raiz, "pdf");
const dirSalida = Deno.args[0] ? Deno.args[0] : join(raiz, "salida");

const normalizar = (s: string) => s.normalize("NFC").toLowerCase();
const palabrasDe = (s: string) => normalizar(s).match(/[\p{L}\p{N}]+/gu) ?? [];

async function textoPdftotext(pdf: string) {
  const salida = await new Deno.Command("pdftotext", {
    args: ["-layout", pdf, "-"],
    stdout: "piped",
    stderr: "piped",
  }).output();
  if (!salida.success) {
    throw new Error(
      `pdftotext falló con ${pdf}: ${new TextDecoder().decode(salida.stderr).trim()}`,
    );
  }
  return new TextDecoder().decode(salida.stdout);
}

function medir(markdown: string, palabrasRef: string[]) {
  const lineas = markdown.split(/\r?\n/);
  const titulos = lineas.filter((l) => /^#{1,6}\s/.test(l)).length;
  const listas = lineas.filter((l) => /^\s*(?:[-*+]|\d+[.)])\s+/.test(l)).length;
  const filasTabla = lineas.filter((l) => l.includes("|")).length;
  const palabras = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;
  const caracteres = markdown.length;
  const vocabulario = new Set(palabrasDe(markdown));
  const presentes = palabrasRef.filter((w) => vocabulario.has(w)).length;
  const cobertura = palabrasRef.length ? presentes / palabrasRef.length : 0;
  return { titulos, listas, filasTabla, palabras, caracteres, cobertura };
}

const pdfs: string[] = [];
for await (const entrada of Deno.readDir(dirPdf)) {
  if (entrada.isFile && /\.pdf$/i.test(entrada.name)) pdfs.push(entrada.name);
}
pdfs.sort();

const filas: string[][] = [];
const pendientes: string[] = [];
for (const archivo of pdfs) {
  const nombre = basename(archivo, ".pdf");
  const rutaApp = join(dirSalida, `${nombre}.app.md`);
  const rutaAnydoc = join(dirSalida, `${nombre}.anydoc.md`);
  let app: string, anydoc: string;
  try {
    [app, anydoc] = await Promise.all([
      Deno.readTextFile(rutaApp),
      Deno.readTextFile(rutaAnydoc),
    ]);
  } catch {
    pendientes.push(archivo);
    continue;
  }
  const palabrasRef = palabrasDe(await textoPdftotext(join(dirPdf, archivo)));
  for (const [motor, markdown] of [["anydoc", anydoc], ["app", app]] as const) {
    const m = medir(markdown, palabrasRef);
    filas.push([
      archivo,
      motor,
      String(m.titulos),
      String(m.listas),
      String(m.filasTabla),
      String(m.palabras),
      String(m.caracteres),
      `${(100 * m.cobertura).toFixed(1)} %`,
    ]);
  }
}

if (!filas.length) {
  console.error(
    `No hay pares completos en ${dirSalida}: faltan los .app.md o los .anydoc.md.`,
  );
  if (pendientes.length) console.error(`PDF sin ambas salidas: ${pendientes.join(", ")}`);
  Deno.exit(0);
}

console.log(
  "| PDF | Motor | Títulos | Listas | Filas de tabla | Palabras | Caracteres | Cobertura |",
);
console.log("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |");
for (const fila of filas) console.log(`| ${fila.join(" | ")} |`);

if (pendientes.length) {
  console.error(`\nPDF sin ambas salidas (omitidos): ${pendientes.join(", ")}`);
}
