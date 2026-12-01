// Estas operaciones se cargan únicamente al reparar, decodificar o borrar con MuPDF.
import { ColorSpace, Document, DrawDevice, PDFDocument, PDFPage, Pixmap } from "./mupdf/mupdf.mjs";

export function abrirConMuPdf(bytes) {
  const doc = Document.openDocument(bytes, "application/pdf");
  if (doc instanceof PDFDocument && !doc.needsPassword()) return doc;
  doc.destroy();
  throw new Error("MuPDF necesita un PDF sin contraseña.");
}

function guardar(doc, opciones) {
  const salida = doc.saveToBuffer(opciones);
  try { return salida.asUint8Array().slice(); }
  finally { salida.destroy(); }
}

export function repararConMuPdf(bytes, minimo = 1) {
  const doc = abrirConMuPdf(bytes);
  try {
    const paginas = doc.countPages();
    if (!paginas || paginas < minimo) throw new Error("MuPDF no encontró todas las páginas.");
    for (let i = 0; i < paginas; i++) doc.loadPage(i).destroy();
    return { paginas, bytes: guardar(doc, "garbage=compact,compress=yes") };
  } finally { doc.destroy(); }
}

export function imagenConMuPdf(doc, numero) {
  const ref = doc.newIndirect(numero);
  let imagen, mascara, cs, pix, dispositivo;
  try {
    imagen = doc.loadImage(ref);
    const w = imagen.getWidth(), h = imagen.getHeight();
    if (!(w > 0 && h > 0) || w * h > 30e6) throw new Error("Tamaño de imagen fuera de rango.");
    mascara = imagen.getMask();
    cs = imagen.getColorSpace();
    const alfa = !!mascara || !cs;
    const matriz = [w, 0, 0, h, 0, 0];
    pix = new Pixmap(ColorSpace.DeviceRGB, [0, 0, w, h], alfa);
    pix.clear(alfa ? 0 : 255);
    dispositivo = new DrawDevice([1, 0, 0, 1, 0, 0], pix);
    if (mascara) dispositivo.clipImageMask(mascara, matriz);
    if (cs) dispositivo.fillImage(imagen, matriz, 1);
    else dispositivo.fillImageMask(imagen, matriz, ColorSpace.DeviceRGB, [0, 0, 0], 1);
    if (mascara) dispositivo.popClip();
    dispositivo.close();
    return { w, h, bytes: pix.asPNG() };
  } finally {
    dispositivo?.destroy();
    pix?.destroy();
    cs?.destroy();
    mascara?.destroy();
    imagen?.destroy();
    ref.destroy();
  }
}

export function borrarConMuPdf(bytes, cajas, paginas) {
  const doc = abrirConMuPdf(bytes);
  try {
    if (doc.countPages() !== paginas) throw new Error("MuPDF encontró un número distinto de páginas.");
    for (const i of new Set(cajas.map((o) => o.i))) {
      const pagina = doc.loadPage(i);
      try {
        // Las coordenadas de las anotaciones parten de la esquina superior izquierda de
        // la página visible (CropBox, con el giro de la página aplicado).
        const [x, y, x1, y1] = pagina.getBounds("CropBox"), w = x1 - x, h = y1 - y;
        const anotaciones = pagina.getAnnotations();
        const pendientes = anotaciones.some((a) => a.getType() === "Redact");
        for (const a of anotaciones) a.destroy();
        if (pendientes) throw new Error("La página ya tiene marcas de redacción pendientes.");
        for (const o of cajas.filter((o) => o.i === i)) {
          const marca = pagina.createAnnotation("Redact");
          try { marca.setRect([x + o.x * w, y + o.y * h, x + (o.x + o.w) * w, y + (o.y + o.h) * h]); }
          finally { marca.destroy(); }
        }
        pagina.applyRedactions(true, PDFPage.REDACT_IMAGE_PIXELS, PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED, PDFPage.REDACT_TEXT_REMOVE);
      } finally { pagina.destroy(); }
    }
    // Reescribe todo el archivo y descarta los flujos de contenido que quedaron sin referencias.
    return guardar(doc, "garbage=compact,compress=yes");
  } finally { doc.destroy(); }
}
