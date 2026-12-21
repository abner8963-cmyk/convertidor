// Worker de las miniaturas de Organizar: MuPDF dibuja fuera del hilo principal.
// Solo se usa si MuPDF ya está descargado; la app vuelve a PDF.js si algo falla.
const LADO = 240;
const docs = new Map();

// Import dinámico: mupdf.mjs espera su WASM con un await de nivel superior y si se importara
// estáticamente, los mensajes que llegan mientras carga podrían perderse antes de escuchar.
let mupdf = null;
const cargandoMupdf = import("./mupdf/mupdf.mjs").then((m) => { mupdf = m; return m; });
cargandoMupdf.catch(() => {});
function moduloMupdf() {
  return mupdf ? Promise.resolve(mupdf) : cargandoMupdf;
}

export function tamMiniatura(bounds, lado = LADO) {
  const w = bounds[2] - bounds[0], h = bounds[3] - bounds[1];
  if (!(w > 0 && h > 0)) throw new Error("La página no tiene tamaño.");
  const escala = lado / Math.max(w, h);
  const ancho = Math.round(w * escala), alto = Math.round(h * escala);
  if (!(ancho > 0 && alto > 0)) throw new Error("La página es demasiado alargada.");
  return { ancho, alto, escala };
}

// bounds ya viene girado y recortado (CropBox) por MuPDF; se recorta la orilla redondeada.
export async function dibujarPagina(doc, i, lado = LADO) {
  const { ColorSpace, Matrix } = await moduloMupdf();
  const pagina = doc.loadPage(i);
  let mapa;
  try {
    const { ancho, alto, escala } = tamMiniatura(pagina.getBounds(), lado);
    mapa = pagina.toPixmap(Matrix.scale(escala, escala), ColorSpace.DeviceRGB, false);
    const pw = mapa.getWidth(), ph = mapa.getHeight();
    const datos = mapa.getPixels(), paso = mapa.getStride(), n = mapa.getNumberOfComponents();
    const rgba = new Uint8ClampedArray(ancho * alto * 4);
    rgba.fill(255);
    const cw = Math.min(ancho, pw), ch = Math.min(alto, ph);
    for (let y = 0; y < ch; y++) {
      let src = y * paso, dst = y * ancho * 4;
      for (let x = 0; x < cw; x++, dst += 4) {
        if (n === 3) {
          rgba[dst] = datos[src]; rgba[dst + 1] = datos[src + 1]; rgba[dst + 2] = datos[src + 2];
          src += 3;
        } else if (n === 4) {
          rgba[dst] = datos[src]; rgba[dst + 1] = datos[src + 1]; rgba[dst + 2] = datos[src + 2]; rgba[dst + 3] = datos[src + 3];
          src += 4;
        } else {
          const v = datos[src++];
          rgba[dst] = v; rgba[dst + 1] = v; rgba[dst + 2] = v;
        }
      }
    }
    return new ImageData(rgba, ancho, alto);
  } finally {
    mapa?.destroy();
    pagina.destroy();
  }
}

function cerrarDoc(id) {
  const doc = docs.get(id);
  if (!doc) return;
  docs.delete(id);
  doc.destroy();
}

async function abrirDoc(id, bytes) {
  cerrarDoc(id);
  const { Document, PDFDocument } = await moduloMupdf();
  const doc = Document.openDocument(bytes, "application/pdf");
  if (!(doc instanceof PDFDocument) || doc.needsPassword() || doc.countPages() < 1) {
    doc.destroy();
    throw new Error("MuPDF no pudo abrir el PDF.");
  }
  docs.set(id, doc);
  return doc;
}

if (typeof self !== "undefined" && typeof self.postMessage === "function" && typeof self.addEventListener === "function") {
  self.addEventListener("message", async (e) => {
    const m = e.data, peticion = m.peticion;
    try {
      if (m.tipo === "abrir") {
        await abrirDoc(m.id, m.bytes);
        self.postMessage({ tipo: "abierto", peticion });
      } else if (m.tipo === "dibujar") {
        const doc = docs.get(m.id);
        if (!doc) throw new Error("El PDF no está abierto.");
        const imagen = await dibujarPagina(doc, m.i);
        self.postMessage({ tipo: "imagen", peticion, imagen }, [imagen.data.buffer]);
      } else if (m.tipo === "cerrar") {
        cerrarDoc(m.id);
        self.postMessage({ tipo: "cerrado", peticion });
      } else throw new Error("Mensaje desconocido.");
    } catch (error) {
      self.postMessage({ tipo: "error", peticion, mensaje: String(error?.message || error) });
    }
  });
}
