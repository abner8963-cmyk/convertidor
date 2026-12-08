import * as Comlink from "./comlink/comlink.min.mjs";
import * as trabajos from "./trabajos.mjs";

let cargandoPdf;
function pdfLib() {
  cargandoPdf ||= import("./pdf-lib.min.js").then(() => self.PDFLib);
  return cargandoPdf;
}

const pdf = new Map(Object.entries({
  contarPaginas: trabajos.contarPaginas,
  unirPdf: trabajos.unirPdf,
  dividirPdf: trabajos.dividirPdf,
  comprimirPdf: trabajos.comprimirPdf,
  organizarPdf: trabajos.organizarPdf,
  numerarPdf: trabajos.numerarPdf,
  marcarPdf: trabajos.marcarPdf,
}));

async function optimizarPng(bytes) {
  const jsquash = await import("./jsquash/optimizar.mjs");
  return jsquash.optimizarPng(bytes);
}

const formatos = new Map();
function admiteCanvas(tipo) {
  if (!formatos.has(tipo)) formatos.set(tipo, (async () => {
    try {
      const c = new OffscreenCanvas(1, 1);
      return typeof createImageBitmap === "function" && !!c.getContext("2d") &&
        (await c.convertToBlob({ type: tipo })).type === tipo;
    } catch { return false; }
  })());
  return formatos.get(tipo);
}

function buffers(valor) {
  if (valor instanceof Uint8Array) return [valor.buffer];
  if (valor && typeof valor === "object") return Object.values(valor).flatMap(buffers);
  return [];
}

Comlink.expose({
  admiteCanvas,
  async ejecutar(nombre, datos, avance) {
    try {
      let resultado;
      if (pdf.has(nombre)) resultado = await pdf.get(nombre)(await pdfLib(), datos, avance);
      else if (nombre === "comprimirImagen") resultado = await trabajos.comprimirImagen(datos.f, datos.nivel, datos.fmt, optimizarPng);
      else if (nombre === "empaquetarImagenes") resultado = trabajos.empaquetarImagenes(datos);
      else if (nombre === "resumirFrases") {
        const { resumirFrases } = await import("./resumen-frases.mjs");
        resultado = resumirFrases(datos.bloques, datos.largo, avance);
      }
      else throw new Error("Trabajo desconocido.");
      const transferibles = buffers(resultado);
      return transferibles.length ? Comlink.transfer(resultado, [...new Set(transferibles)]) : resultado;
    } finally {
      avance[Comlink.releaseProxy]();
    }
  },
});
self.postMessage("listo");
