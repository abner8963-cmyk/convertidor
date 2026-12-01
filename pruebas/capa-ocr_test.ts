// deno test --allow-read --allow-write --allow-run=pdftotext pruebas/capa-ocr_test.ts
import { createRequire } from "node:module";
import {
  capaDeTexto,
  incrustarFuenteOcr,
  necesitaFuenteOcr,
} from "../lib/capa-ocr.mjs";

import { getDocument, GlobalWorkerOptions } from "../lib/pdf.min.mjs";

GlobalWorkerOptions.workerSrc =
  new URL("../lib/pdf.worker.min.mjs", import.meta.url).href;
const require = createRequire(import.meta.url);
const L = require("../lib/pdf-lib.min.js");
const fontkit = require("../ocr/fontkit-1.1.1.min.js");

Deno.test("La capa OCR conserva griego, hebreo en orden lógico y español", async () => {
  const doc = await L.PDFDocument.create();
  const pagina = doc.addPage([400, 200]);
  const helvetica = await doc.embedFont(L.StandardFonts.Helvetica);
  const datos = await Deno.readFile(
    new URL("../ocr/navaja-ocr.woff", import.meta.url),
  );
  const unicode = await incrustarFuenteOcr(doc, fontkit, datos);
  const textos = ["λόγος", "שָׁלוֹם", "corazón", "ἄνθρωπος"];
  const palabras = textos.map((text, i) => ({
    text,
    bbox: { x0: 20 + i * 90, x1: 80 + i * 90, y0: 35, y1: 50 },
  }));
  if (necesitaFuenteOcr(helvetica, "corazón")) {
    throw new Error("El español debe usar Helvetica");
  }
  if (!capaDeTexto(L, doc, helvetica, pagina, palabras, 1, 1, unicode)) {
    throw new Error("La capa quedó vacía");
  }
  const bytes = await doc.save();
  const tarea = getDocument({ data: bytes.slice(), useSystemFonts: true });
  try {
    const vista = await tarea.promise;
    const { items }: {
      items: ({ str: string; transform: number[]; width: number } | {
        type: string;
      })[];
    } = await (await vista.getPage(1)).getTextContent();
    for (const palabra of palabras) {
      const item = items.find((i) => "str" in i && i.str === palabra.text);
      if (!item || !("str" in item)) {
        throw new Error(`PDF.js omitió «${palabra.text}»`);
      }
      const { x0, x1, y1 } = palabra.bbox;
      if (
        Math.abs(item.transform[4] - x0) > 0.01 ||
        Math.abs(item.transform[5] - (200 - y1)) > 0.01 ||
        Math.abs(item.width - (x1 - x0)) > 0.5
      ) {
        throw new Error(
          `La caja de «${palabra.text}» se desplazó o cambió de ancho`,
        );
      }
    }
  } finally {
    await tarea.destroy();
  }

  const archivo = await Deno.makeTempFile({ suffix: ".pdf" });
  try {
    await Deno.writeFile(archivo, bytes);
    const salida = await new Deno.Command("pdftotext", { args: [archivo, "-"] })
      .output();
    if (!salida.success) {
      throw new Error(new TextDecoder().decode(salida.stderr));
    }
    const texto = new TextDecoder().decode(salida.stdout).normalize("NFC");
    for (const esperado of textos) {
      if (!texto.includes(esperado.normalize("NFC"))) {
        throw new Error(
          `Falta «${esperado}». Texto extraído: ${JSON.stringify(texto)}`,
        );
      }
    }
  } finally {
    await Deno.remove(archivo);
  }
});
