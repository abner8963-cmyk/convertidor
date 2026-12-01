import { abrirConMuPdf, borrarConMuPdf, imagenConMuPdf, repararConMuPdf } from "../lib/mupdf-pdf.mjs";
import { getDocument, GlobalWorkerOptions } from "../lib/pdf.min.mjs";
import { Image } from "../lib/mupdf/mupdf.mjs";

function comprobar(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

function archivo(nombre: string) {
  return Deno.readFile(new URL(`./archivos/${nombre}`, import.meta.url));
}

function textoDe(doc: ReturnType<typeof abrirConMuPdf>, i: number) {
  const pagina = doc.loadPage(i);
  try {
    const texto = pagina.toStructuredText();
    try { return texto.asText(); }
    finally { texto.destroy(); }
  } finally { pagina.destroy(); }
}

Deno.test("repara el xref cortado y conserva el contenido y orden de las dos páginas", async () => {
  const bytes = await archivo("xref-cortado.pdf");
  const original = abrirConMuPdf(bytes);
  try { comprobar(original.wasRepaired(), "El original debe necesitar reparación."); }
  finally { original.destroy(); }
  const salida = repararConMuPdf(bytes, 2);
  const doc = abrirConMuPdf(salida.bytes);
  try {
    comprobar(!doc.wasRepaired(), "El xref nuevo se debe leer sin reparación.");
    comprobar(doc.countPages() === 2, "El archivo reparado debe tener dos páginas.");
    comprobar(textoDe(doc, 0).includes("Primera pagina"), "Falta el texto de la primera página.");
    comprobar(textoDe(doc, 1).includes("Segunda pagina"), "Falta el texto de la segunda página.");
  } finally { doc.destroy(); }
});

Deno.test("decodifica el objeto de imagen CCITT como PNG", async () => {
  const doc = abrirConMuPdf(await archivo("fax-ccitt.pdf"));
  try {
    const { bytes, w, h } = imagenConMuPdf(doc, 5);
    const firma = [137, 80, 78, 71, 13, 10, 26, 10];
    comprobar(firma.every((b, i) => bytes[i] === b), "La salida debe tener la firma PNG.");
    const imagen = new Image(bytes);
    try {
      comprobar(imagen.getWidth() === w && w === 128 && imagen.getHeight() === h && h === 96, "El PNG tiene dimensiones incorrectas.");
      const pix = imagen.toPixmap();
      try {
        const datos = pix.getPixels(), n = pix.getNumberOfComponents(), fila = 48 * pix.getStride();
        comprobar(datos[fila + 10 * n] === 0 && datos[fila + 100 * n] === 255, "El PNG debe conservar las zonas negra y blanca.");
      } finally { pix.destroy(); }
    } finally { imagen.destroy(); }
  } finally { doc.destroy(); }
});

Deno.test("borra el texto interior y conserva el exterior, incluso con giro y recorte", async () => {
  const bytes = await archivo("recuadro.pdf");
  const original = abrirConMuPdf(bytes);
  try {
    for (let i = 0; i < 2; i++) {
      const texto = textoDe(original, i);
      comprobar(texto.includes("SECRETO") && texto.includes("VISIBLE"), "El original debe contener ambos textos.");
    }
  } finally { original.destroy(); }

  // Recuadros definidos en proporciones de la página visible, igual que en el editor.
  const salida = borrarConMuPdf(bytes, [
    { i: 0, x: 25 / 300, y: 39 / 200, w: 95 / 300, h: 37 / 200 },
    { i: 1, x: 110 / 170, y: 8 / 260, w: 45 / 170, h: 85 / 260 },
  ], 2);
  const doc = abrirConMuPdf(salida);
  try {
    for (let i = 0; i < 2; i++) {
      const texto = textoDe(doc, i);
      comprobar(!texto.includes("SECRETO"), `El texto interior sigue en la página ${i + 1}.`);
      comprobar(texto.includes("VISIBLE"), `El texto exterior se perdió en la página ${i + 1}.`);
    }
  } finally { doc.destroy(); }

  // Comprueba también lo que puede extraer el visor que usa el editor.
  GlobalWorkerOptions.workerSrc = new URL("../lib/pdf.worker.min.mjs", import.meta.url).href;
  const tarea = getDocument({ data: salida, useSystemFonts: true });
  try {
    const vista = await tarea.promise;
    for (let i = 1; i <= 2; i++) {
      const pagina = await vista.getPage(i);
      const { items } = await pagina.getTextContent();
      const texto = items.map((it: { str?: string }) => it.str ?? "").join(" ");
      comprobar(!texto.includes("SECRETO") && texto.includes("VISIBLE"), `PDF.js extrajo texto inesperado de la página ${i}.`);
    }
  } finally { await tarea.destroy(); }
});
