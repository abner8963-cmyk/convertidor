// Organizar abre los PDF dañados reparándolos con MuPDF (abrirConPdfJsOReparar en app.js).
// Aquí solo se comprueba la pieza de fondo: el archivo con el xref cortado que PDF.js rechaza,
// reparado con MuPDF, se abre con pdf-lib (al guardar) y con PDF.js (al ver las páginas).
import { createRequire } from "node:module";
import { repararConMuPdf } from "../lib/mupdf-pdf.mjs";
import { getDocument, GlobalWorkerOptions } from "../lib/pdf.min.mjs";

const require = createRequire(import.meta.url);
const L = require("../lib/pdf-lib.min.js");
GlobalWorkerOptions.workerSrc = new URL("../lib/pdf.worker.min.mjs", import.meta.url).href;

function comprobar(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

Deno.test("el PDF dañado que Organizar repara lo abren pdf-lib y PDF.js con las mismas páginas", async () => {
  const bytes = await Deno.readFile(new URL("./archivos/xref-cortado.pdf", import.meta.url));

  // Tal como llega a la app: PDF.js no lo puede abrir.
  const rota = getDocument({ data: bytes.slice() });
  let rechazado = false;
  try { await rota.promise; } catch { rechazado = true; }
  try { await rota.destroy(); } catch { /* ya estaba cerrado */ }
  comprobar(rechazado, "PDF.js debería rechazar el original; sin eso la prueba no mide la reparación.");

  const { paginas, bytes: salida } = repararConMuPdf(bytes, 1);
  comprobar(paginas === 2, "MuPDF debería encontrar dos páginas.");

  const doc = await L.PDFDocument.load(salida);
  comprobar(doc.getPageCount() === paginas, "pdf-lib no ve las mismas páginas que MuPDF al guardar.");

  const tarea = getDocument({ data: salida.slice() });
  try {
    const vista = await tarea.promise;
    comprobar(vista.numPages === paginas, "PDF.js no ve las mismas páginas en la copia reparada.");
  } finally { await tarea.destroy(); }
});
