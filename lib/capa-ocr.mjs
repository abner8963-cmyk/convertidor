export const giroDe = (p) => ((p.getRotation().angle % 360) + 360) % 360;
export function tamVisible(p) { const c = p.getCropBox(); return giroDe(p) % 180 ? [c.height, c.width] : [c.width, c.height]; }

// Encierra lo que ya tenía la página entre q y Q: hay PDF que dejan las medidas cambiadas al
// terminar de dibujar, y lo nuevo saldría movido o de otro tamaño
export function envolver(doc, p) {
  p.node.normalize();
  const contenido = p.node.Contents();
  if (!contenido || typeof contenido.insert !== "function") return;
  contenido.insert(0, doc.context.register(doc.context.stream("q\n")));
  contenido.push(doc.context.register(doc.context.stream("\nQ\n")));
}

function codificable(fuente, ch) {
  try { fuente.encodeText(ch); return true; } catch { return false; }
}

function textoDeCapa(texto) {
  return texto.replace(/\p{Bidi_Control}/gu, "").trim();
}

export function necesitaFuenteOcr(fuente, texto) {
  return [...textoDeCapa(texto)].some((ch) => !codificable(fuente, ch));
}

export function incrustarFuenteOcr(doc, fontkit, datos) {
  doc.registerFontkit(fontkit);
  // El prefijo de seis letras identifica el subconjunto según la especificación PDF.
  const prefijo = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => String.fromCharCode(65 + n % 26)).join("");
  return doc.embedFont(datos, { subset: true, customName: prefijo + "+NavajaOCR" });
}

// Escribe las palabras, invisibles, en su lugar: cada una del ancho que ocupa en la hoja
export function capaDeTexto(L, doc, fuente, p, palabras, esc, escY = esc, fuenteUnicode) {
  const c = p.getCropBox(), r = giroDe(p), [, H] = tamVisible(p);
  const t = r * Math.PI / 180, co = Math.round(Math.cos(t)), se = Math.round(Math.sin(t));
  const ops = [L.pushGraphicsState(), L.beginText(), L.setTextRenderingMode(L.TextRenderingMode.Invisible)];
  const claves = new Map();
  const coberturaUnicode = fuenteUnicode && new Set(fuenteUnicode.getCharacterSet());
  for (const w of palabras) {
    const original = fuenteUnicode ? textoDeCapa(w.text) : w.text;
    const unicode = fuenteUnicode && [...original].some((ch) => !codificable(fuente, ch));
    const tipografia = unicode ? fuenteUnicode : fuente;
    const texto = [...original].filter((ch) => unicode ? coberturaUnicode.has(ch.codePointAt(0)) : codificable(fuente, ch)).join("").trim();
    const ancho = (w.bbox.x1 - w.bbox.x0) / esc;
    if (!texto || !(ancho > 0)) continue;
    const size = Math.min(300, Math.max(1, ancho / tipografia.widthOfTextAtSize(texto, 1)));
    const vx = w.bbox.x0 / esc, vy = H - (w.baseline && w.baseline.y0 > 0 ? Math.max(w.baseline.y0, w.baseline.y1) : w.bbox.y1) / escY;
    const [x, y] = r === 90 ? [c.x + c.width - vy, c.y + vx] : r === 180 ? [c.x + c.width - vx, c.y + c.height - vy]
      : r === 270 ? [c.x + vy, c.y + c.height - vx] : [c.x + vx, c.y + vy];
    const escalaX = unicode ? ancho / tipografia.widthOfTextAtSize(texto, size) : 1;
    if (!Number.isFinite(escalaX)) continue;
    if (!claves.has(tipografia)) claves.set(tipografia, p.node.newFontDictionary("OCR", tipografia.ref));
    // El PDF coloca glifos de izquierda a derecha. Escribe cada tramo hebreo en orden visual
    // para que el extractor recupere el orden lógico, incluidas las marcas vocálicas.
    const visual = unicode ? texto.replace(/[\p{Script=Hebrew}\p{Mark}]+/gu, (tramo) => {
      return /\p{Script=Hebrew}/u.test(tramo) ? [...tramo].reverse().join("") : tramo;
    }) : texto;
    ops.push(L.setFontAndSize(claves.get(tipografia), size), L.setTextMatrix(co * escalaX, se * escalaX, -se, co, x, y),
      L.showText(tipografia.encodeText(visual + " ")));
  }
  if (ops.length === 3) return 0;
  envolver(doc, p);
  p.pushOperators(...ops, L.endText(), L.popGraphicsState());
  return 1;
}
