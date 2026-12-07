import "../lib/pdf-lib.min.js";
import { comprimirPdf, contarPaginas, dividirPdf, unirPdf } from "../lib/trabajos.mjs";
import { abrirTrabajo } from "../lib/trabajos-cliente.mjs";

const L = globalThis.PDFLib;
const nivel = { ppp: 150, calidad: 0.68 };

function igual(obtenido, esperado) {
  if (obtenido !== esperado) throw new Error(`Se esperaba ${esperado}, se obtuvo ${obtenido}.`);
}

async function archivo(nombre) {
  const bytes = await Deno.readFile(new URL(`./archivos/${nombre}`, import.meta.url));
  return new File([bytes], nombre, { type: "application/pdf" });
}

// Firmas de las salidas de app.js antes de mover el código, con las fechas normalizadas.
async function firma(bytes) {
  const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
  const fecha = new Date("2020-01-01T00:00:00Z");
  doc.setCreationDate(fecha);
  doc.setModificationDate(fecha);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await doc.save()));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test("Unir conserva la salida anterior para recuadro.pdf y fax-ccitt.pdf", async () => {
  const archivos = await Promise.all([archivo("recuadro.pdf"), archivo("fax-ccitt.pdf")]);
  const { bytes, n } = await unirPdf(L, { archivos });
  igual(n, 3);
  igual(await firma(bytes), "b00ebe1bae9f0ffea07da723462a142a7dd713933f256340d8714da44ecd691f");
});

Deno.test("Dividir conserva los grupos y el orden de salida anterior", async () => {
  const f = await archivo("recuadro.pdf");
  const partes = await dividirPdf(L, { f, grupos: [[1, 0], [0]] });
  igual(partes.length, 2);
  igual(await firma(partes[0]), "7b1713ff9893283d4a468c72acc0b15a11d62ebc6349048e3c6f42160c610960");
  igual(await firma(partes[1]), "aee708fd11703139e9d6b8aebea58d56a4ea99d8ae707edc3b1581994c2b7446");
});

Deno.test("Comprimir PDF conserva la imagen CCITT y produce la misma salida anterior", async () => {
  const f = await archivo("fax-ccitt.pdf");
  const r = await comprimirPdf(L, { f, nivel });
  igual(r.imagenes, 1);
  igual(r.cambiadas, 0);
  igual(await firma(r.bytes), "23dec389aade3be8abb9072e3be817a006066b4af8bc1dad7d989bd1e29c8ddb");
});

Deno.test("Comprimir PDF aplica Flate a un flujo sin filtro como antes", async () => {
  const doc = await L.PDFDocument.create(), pagina = doc.addPage();
  pagina.node.addContentStream(doc.context.register(doc.context.stream("% comentario\n".repeat(512))));
  const f = new File([await doc.save()], "sin-filtro.pdf");
  const r = await comprimirPdf(L, { f, nivel });
  igual(r.bytes.length < f.size, true);
  igual(await firma(r.bytes), "cf1818eac835939d7950502c834d4348ceefa85f0349ceef5f448449aa946a1b");
});

Deno.test("Comlink informa avance, cancela y permite usar un worker nuevo", async () => {
  const f = await archivo("recuadro.pdf");
  const primero = abrirTrabajo();
  let mensajes = 0;
  try {
    await primero.ejecutar("unirPdf", { archivos: [f, f] }, sinRespaldo, () => {
      mensajes++;
      primero.cancelar();
    });
    throw new Error("El trabajo cancelado devolvió un resultado.");
  } catch (e) {
    igual(e.name, "AbortError");
    igual(mensajes, 1);
  } finally { primero.cerrar(); }

  const segundo = abrirTrabajo();
  try {
    igual(await segundo.ejecutar("contarPaginas", { f }, sinRespaldo, () => {}), 2);
    const bytes = Uint8Array.of(1, 2, 3);
    const r = await segundo.ejecutar("empaquetarImagenes", [{ nombre: "foto.png", bytes }], sinRespaldo, () => {},
      null, [bytes.buffer]);
    igual(bytes.byteLength, 0);
    igual(r.imagenes[0].bytes.join(","), "1,2,3");
    igual(new DataView(r.zip.buffer).getUint32(0, true), 0x04034b50);
  } finally { segundo.cerrar(); }
});

function sinRespaldo() { throw new Error("Se esperaba que se usara el worker."); }

Deno.test("Usa el respaldo si el worker no puede crearse", async () => {
  const WorkerReal = globalThis.Worker;
  let trabajo;
  try {
    globalThis.Worker = class { constructor() { throw new TypeError("Module workers no disponibles."); } };
    trabajo = abrirTrabajo();
  } finally { globalThis.Worker = WorkerReal; }
  try {
    const f = await archivo("recuadro.pdf");
    const total = await trabajo.ejecutar("contarPaginas", { f },
      () => contarPaginas(L, { f }), () => {});
    igual(total, 2);
  } finally { trabajo.cerrar(); }
});
