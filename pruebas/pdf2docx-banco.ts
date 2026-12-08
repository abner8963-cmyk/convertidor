import {
  Canvas,
  createCanvas,
  DOMMatrix,
  ImageData,
  Path2D,
} from "npm:@napi-rs/canvas@0.1.80";
import { zipSimple } from "../lib/trabajos.mjs";

const [salida] = Deno.args;
if (!salida) {
  throw new Error("Indica un directorio privado de salida, fuera del repo.");
}
await Deno.mkdir(salida, { recursive: true });

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
const pdfjs = await import("../lib/pdf.min.mjs");
pdfjs.GlobalWorkerOptions.workerSrc =
  new URL("../lib/pdf.worker.min.mjs", import.meta.url).href;

const app = await Deno.readTextFile(new URL("../app.js", import.meta.url));
const inicio = app.indexOf("const FAMILIAS =");
const fin = app.indexOf('$("botonPW").onclick', inicio);
if (inicio < 0 || fin < 0) {
  throw new Error("No se encontró el conversor en app.js.");
}
const guardarImagen = (canvas: Canvas, _formato: string, calidad: number) =>
  canvas.encode("jpeg", Math.round(calidad * 100));
const { leerPaginaWord, quitarPiesWord, docxDe } = new Function(
  "zipSimple",
  "lienzoNuevo",
  "guardarImagen",
  app.slice(inicio, fin) +
    "\nreturn { leerPaginaWord, quitarPiesWord, docxDe };",
)(zipSimple, createCanvas, guardarImagen);

const archivos = [];
for await (const entrada of Deno.readDir(".prueba-word")) {
  if (entrada.isFile && /\.pdf$/i.test(entrada.name)) {
    archivos.push(entrada.name);
  }
}
archivos.sort();
if (archivos.length !== 5) {
  throw new Error("Se esperaban cinco PDF en el banco privado.");
}

for (const [i, nombre] of archivos.entries()) {
  const id = `D${i + 1}`;
  const data = await Deno.readFile(`.prueba-word/${nombre}`);
  const t0 = performance.now();
  const tarea = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
  });
  try {
    const doc = await tarea.promise;
    const paginas = [];
    for (let n = 1; n <= doc.numPages; n++) {
      paginas.push(await leerPaginaWord(pdfjs, await doc.getPage(n), true));
    }
    quitarPiesWord(paginas);
    const bytes = docxDe(paginas, true);
    const ms = Math.round(performance.now() - t0);
    await Deno.writeFile(`${salida}/${id}-actual.docx`, bytes);
    console.log(`${id} páginas=${doc.numPages} ms=${ms}`);
  } catch (error) {
    console.error(id, String(error).replaceAll(nombre, id));
    Deno.exitCode = 1;
  } finally {
    await tarea.destroy();
  }
}
