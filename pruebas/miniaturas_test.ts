import { dibujarPagina, tamMiniatura } from "../lib/miniaturas.worker.mjs";
import { Document } from "../lib/mupdf/mupdf.mjs";
import { getDocument, GlobalWorkerOptions } from "../lib/pdf.min.mjs";

function comprobar(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

Deno.test("la miniatura respeta giro y recorte como PDF.js", async () => {
  const bytes = await Deno.readFile(new URL("./archivos/recuadro.pdf", import.meta.url));
  GlobalWorkerOptions.workerSrc = new URL("../lib/pdf.worker.min.mjs", import.meta.url).href;
  const tarea = getDocument({ data: bytes.slice(), useSystemFonts: true });
  const vista = await tarea.promise;
  const doc = Document.openDocument(bytes, "application/pdf");
  try {
    comprobar(doc.countPages() === 2, "El PDF de prueba debe tener dos páginas.");
    for (let i = 0; i < doc.countPages(); i++) {
      const pagina = doc.loadPage(i);
      let medidas: ReturnType<typeof tamMiniatura>;
      try { medidas = tamMiniatura(pagina.getBounds()); }
      finally { pagina.destroy(); }
      const p = await vista.getPage(i + 1);
      const base1 = p.getViewport({ scale: 1 });
      const v = p.getViewport({ scale: 240 / Math.max(base1.width, base1.height) });
      comprobar(medidas.ancho === Math.round(v.width) && medidas.alto === Math.round(v.height),
        `Tamaño distinto al de PDF.js en la página ${i + 1}: ${medidas.ancho}x${medidas.alto} frente a ${Math.round(v.width)}x${Math.round(v.height)}.`);
      const imagen = await dibujarPagina(doc, i);
      comprobar(imagen.width === medidas.ancho && imagen.height === medidas.alto,
        `La imagen de la página ${i + 1} no coincide con su tamaño calculado.`);
      comprobar(imagen.data.length === imagen.width * imagen.height * 4, "La imagen debe ser RGBA.");
      let oscuro = 0;
      for (let k = 0; k < imagen.data.length; k += 4) {
        if (imagen.data[k + 3] !== 255) throw new Error("La miniatura debe ser opaca.");
        if (imagen.data[k] < 128 || imagen.data[k + 1] < 128 || imagen.data[k + 2] < 128) oscuro++;
      }
      comprobar(oscuro > 0, `La página ${i + 1} se dibujó en blanco.`);
    }
    // La página 2 tiene CropBox de 260x170 y /Rotate 90: se ve de 170x260.
    const girada = doc.loadPage(1);
    try {
      const medidas = tamMiniatura(girada.getBounds());
      comprobar(medidas.ancho === 157 && medidas.alto === 240, "El giro y el recorte deben dar una miniatura de 157x240.");
    } finally { girada.destroy(); }
  } finally {
    doc.destroy();
    await tarea.destroy();
  }
});
