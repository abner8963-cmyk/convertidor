import { portadaEpub } from "./epub.mjs";

function agregarIndice(m, buffer, indice, desfase) {
  const pdf = m.Document.openDocument(buffer, "application/pdf");
  const it = pdf.outlineIterator();
  function insertar(items) {
    for (const { title, page, down, open } of items) {
      const uri = page == null ? undefined : "#page=" + Math.max(1, page + 1 + desfase);
      it.insert({ title, uri, open });
      if (down?.length) {
        // insert deja el cursor después del elemento nuevo.
        it.prev();
        it.down();
        insertar(down);
        it.prev();
        it.up();
        it.next();
      }
    }
  }
  try {
    insertar(indice);
    return pdf.saveToBuffer();
  } finally {
    it.destroy();
    pdf.destroy();
  }
}

// Páginas del principio sin texto (la portada del EPUB y hojas en blanco); máximo 3.
function inicialesSinTexto(doc, n) {
  let k = 0;
  for (; k < Math.min(3, n - 1); k++) {
    const pagina = doc.loadPage(k);
    const texto = pagina.toStructuredText();
    try { if (!/^(\[image\])?$/.test(texto.asText().trim())) break; }
    finally { texto.destroy(); pagina.destroy(); }
  }
  return k;
}

export async function convertirEpub(m, bytes, [ancho, alto], letra, avance) {
  let imagen;
  try {
    const portada = await portadaEpub(bytes);
    if (portada) imagen = new m.Image(portada);
  } catch { /* Si la imagen no se puede leer, conservar la primera página. */ }

  const doc = m.Document.openDocument(bytes, "application/epub+zip");
  doc.style(true, "@page { margin: 54pt 50pt } body { margin: 0 !important } img { max-width: 100% }");
  doc.layout(ancho, alto, letra);
  const n = doc.countPages();
  if (!n) throw new Error("El libro no tiene páginas.");
  let indice;
  function resolver(items) {
    for (const item of items) {
      if (item.uri && item.page == null) {
        const pagina = doc.resolveLink(item.uri);
        if (pagina >= 0 && pagina < n) item.page = pagina;
      }
      if (item.down) resolver(item.down);
    }
  }
  try {
    indice = doc.loadOutline();
    if (indice) resolver(indice);
  } catch { /* Índice dañado. */ }
  const inicio = imagen ? inicialesSinTexto(doc, n) : 0;
  const desfase = Number(!!imagen) - inicio;
  const buffer = new m.Buffer();
  const escritor = new m.DocumentWriter(buffer, "pdf", "compress");
  function escribir(limites, dibujar) {
    const dev = escritor.beginPage(limites);
    try {
      dibujar(dev);
      dev.close();
      escritor.endPage();
    } finally { dev.destroy(); }
  }
  if (imagen) {
    const escala = Math.min(ancho / imagen.getWidth(), alto / imagen.getHeight());
    const w = imagen.getWidth() * escala, h = imagen.getHeight() * escala;
    escribir([0, 0, ancho, alto], (dev) =>
      dev.fillImage(imagen, [w, 0, 0, h, (ancho - w) / 2, (alto - h) / 2], 1));
    imagen.destroy();
  }
  for (let i = inicio; i < n; i++) {
    const numero = i + 1 + desfase;
    if (i === inicio || numero % 25 === 0 || i === n - 1) avance(`Página ${numero} de ${n + desfase}`);
    const pagina = doc.loadPage(i);
    try { escribir(pagina.getBounds(), (dev) => pagina.run(dev, m.Matrix.identity)); }
    finally { pagina.destroy(); }
  }
  escritor.close();
  escritor.destroy();
  doc.destroy();
  avance("Guardando PDF…");
  let resultado = buffer;
  if (indice?.length) {
    try { resultado = agregarIndice(m, buffer, indice, desfase); }
    catch { avance("Guardando sin marcadores…"); }
  }
  // La vista de WASM deja de ser válida al liberar el buffer y no es transferible.
  const pdf = resultado.asUint8Array().slice();
  if (resultado !== buffer) resultado.destroy();
  buffer.destroy();
  return pdf;
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { archivo, tam, letra } }) => {
    const avance = (texto) => self.postMessage({ texto });
    let m;
    try {
      m = await import("./mupdf/mupdf.mjs");
      avance("Preparando las páginas…");
      const pdf = await convertirEpub(m, new Uint8Array(await archivo.arrayBuffer()), tam, letra, avance);
      self.postMessage({ pdf }, [pdf.buffer]);
    } catch {
      self.postMessage({ error: m ? "No se pudo convertir el EPUB. Revisa que se abra y no tenga protección." :
        "No se pudo cargar MuPDF. Revisa tu conexión a internet." });
    }
  };
}
