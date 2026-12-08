import { envolver, giroDe, tamVisible } from "./capa-ocr.mjs";

const sinAvance = () => {};

export async function leerPdf({ PDFDocument }, f) {
  try { return await PDFDocument.load(await f.arrayBuffer()); }
  catch (e) {
    if (/encrypt/i.test(String(e && e.message))) throw new Error(`«${f.name}» tiene contraseña; quítasela primero con «Quitar contraseña».`);
    throw new Error(`«${f.name}» no se pudo leer como PDF.`);
  }
}

export async function contarPaginas(L, { f }) {
  return (await leerPdf(L, f)).getPageCount();
}

export async function unirPdf({ PDFDocument }, { archivos }, avance = sinAvance) {
  const salida = await PDFDocument.create();
  let n = 0;
  for (const [i, f] of archivos.entries()) {
    await avance(`Uniendo ${i + 1} de ${archivos.length}…`);
    const doc = await leerPdf({ PDFDocument }, f);
    for (const p of await salida.copyPages(doc, doc.getPageIndices())) { salida.addPage(p); n++; }
  }
  await avance("Guardando…");
  return { bytes: await salida.save(), n };
}

export async function dividirPdf({ PDFDocument }, { f, grupos }, avance = sinAvance) {
  const doc = await leerPdf({ PDFDocument }, f);
  const hechos = [];
  for (const [k, g] of grupos.entries()) {
    await avance(`Preparando ${k + 1} de ${grupos.length}…`);
    const salida = await PDFDocument.create();
    for (const p of await salida.copyPages(doc, g)) salida.addPage(p);
    hechos.push(await salida.save());
  }
  return hechos;
}

// La orientación que la cámara anota en el JPG (1 = normal). pdf-lib no la aplica, así que
// solo se mete el JPG tal cual cuando no hay que girarlo; si no, se redibuja.
export function orientacionJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let p = 2;
  while (p + 4 < b.length && b[p] === 0xff) {
    const marca = b[p + 1], largo = (b[p + 2] << 8) | b[p + 3];
    if (marca === 0xda) return 1;
    if (marca === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) {
      const t = p + 10, le = b[t] === 0x49;
      const u16 = (o) => le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1];
      const u32 = (o) => (le ? b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24) : (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
      const ifd = t + u32(t + 4), n = u16(ifd);
      for (let i = 0; i < n; i++) if (u16(ifd + 2 + i * 12) === 0x0112) return u16(ifd + 2 + i * 12 + 8);
      return 1;
    }
    p += 2 + largo;
  }
  return 1;
}

export const porTubo = async (b, tubo) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(tubo)).arrayBuffer());

// Deshace el «predictor» con que se guardan las imágenes sin pérdida (2 = TIFF, 10 o más = PNG)
export function sinPredictor(d, pred, colores, columnas) {
  const fila = colores * columnas;
  if (pred === 2) {
    for (let s = 0; s + fila <= d.length; s += fila) for (let i = colores; i < fila; i++) d[s + i] += d[s + i - colores];
    return d;
  }
  const filas = Math.floor(d.length / (fila + 1)), out = new Uint8Array(filas * fila);
  for (let r = 0; r < filas; r++) {
    const tipo = d[r * (fila + 1)], e = r * (fila + 1) + 1, s = r * fila;
    for (let i = 0; i < fila; i++) {
      const a = i >= colores ? out[s + i - colores] : 0, b = r ? out[s + i - fila] : 0, c = r && i >= colores ? out[s + i - fila - colores] : 0;
      let p = 0;
      if (tipo === 1) p = a;
      else if (tipo === 2) p = b;
      else if (tipo === 3) p = (a + b) >> 1;
      else if (tipo === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[s + i] = d[e + i] + p;
    }
  }
  return out;
}
// Quita los datos de la cámara (Exif) de un JPG: el navegador giraría la imagen por ellos y el PDF no lo hace
export function sinExif(b) {
  if (orientacionJpeg(b) === 1) return b;
  const partes = [b.subarray(0, 2)];
  let p = 2;
  while (p + 4 < b.length && b[p] === 0xff && b[p + 1] !== 0xda) {
    const largo = 2 + ((b[p + 2] << 8) | b[p + 3]);
    if (!(b[p + 1] === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78)) partes.push(b.subarray(p, p + largo));
    p += largo;
  }
  partes.push(b.subarray(p));
  const out = new Uint8Array(partes.reduce((n, x) => n + x.length, 0));
  let q = 0;
  for (const x of partes) { out.set(x, q); q += x.length; }
  return out;
}

// Devuelve los bytes ahorrados (0 si la imagen se dejó como estaba)
async function reducirImagen(L, ctx, ref, obj, nivel, ladoMax) {
  const { PDFName, PDFArray, PDFRawStream } = L;
  const nom = (s) => PDFName.of(s), d = obj.dict, ver = (k) => d.lookup(nom(k));
  const num = (k) => { const x = ver(k); return x && typeof x.asNumber === "function" ? x.asNumber() : NaN; };
  const w = num("Width"), h = num("Height");
  if (!(w > 0 && h > 0) || num("BitsPerComponent") !== 8 || w * h < 10000 || obj.contents.length < 4096) return 0;
  if (String(ver("ImageMask")) === "true" || ver("Mask") instanceof PDFArray) return 0;
  if (ver("SMask")?.dict?.get(nom("Matte"))) return 0;
  const dec = ver("Decode");
  if (dec instanceof PDFArray) for (let i = 0; i < dec.size(); i++) if (dec.lookup(i).asNumber() !== i % 2) return 0;
  // colores: solo gris o RGB
  let cs = ver("ColorSpace"), n = 0;
  if (cs instanceof PDFArray) {
    const tipo = cs.lookup(0);
    if (tipo === nom("ICCBased")) { const k = cs.lookup(1)?.dict?.lookup(nom("N"))?.asNumber(); n = k === 1 || k === 3 ? k : 0; }
    else cs = tipo === nom("CalRGB") || tipo === nom("CalGray") ? tipo : null;
  }
  if (cs === nom("DeviceRGB") || cs === nom("CalRGB")) n = 3;
  if (cs === nom("DeviceGray") || cs === nom("CalGray")) n = 1;
  if (!n) return 0;
  let filtro = ver("Filter"), parms = ver("DecodeParms");
  if (filtro instanceof PDFArray) { if (filtro.size() !== 1) return 0; filtro = filtro.lookup(0); }
  if (parms instanceof PDFArray) parms = parms.size() ? parms.lookup(0) : undefined;

  const e = Math.min(1, ladoMax / Math.max(w, h));
  const lienzo = lienzoNuevo(Math.max(1, Math.round(w * e)), Math.max(1, Math.round(h * e)));
  const c = lienzo.getContext("2d");
  c.imageSmoothingQuality = "high";
  let origen;
  if (filtro === nom("DCTDecode")) {
    origen = await createImageBitmap(new Blob([sinExif(obj.contents)], { type: "image/jpeg" }));
    if (origen.width !== w || origen.height !== h) { origen.close(); return 0; }
  } else if (filtro === nom("FlateDecode")) {
    if (w * h > 40e6) return 0;
    let crudo = await porTubo(obj.contents, new DecompressionStream("deflate"));
    const pp = (k, def) => { const x = parms?.lookup?.(nom(k)); return x ? x.asNumber() : def; };
    const pred = pp("Predictor", 1);
    if (pred > 1) {
      if (pp("Colors", 1) !== n || pp("Columns", 1) !== w || pp("BitsPerComponent", 8) !== 8) return 0;
      crudo = sinPredictor(crudo, pred, n, w);
    }
    if (crudo.length < w * h * n) return 0;
    const px = new Uint8ClampedArray(w * h * 4);
    if (n === 3) for (let i = 0, j = 0; j < px.length; i += 3, j += 4) { px[j] = crudo[i]; px[j + 1] = crudo[i + 1]; px[j + 2] = crudo[i + 2]; px[j + 3] = 255; }
    else for (let i = 0, j = 0; j < px.length; i++, j += 4) { px[j] = px[j + 1] = px[j + 2] = crudo[i]; px[j + 3] = 255; }
    origen = lienzoNuevo(w, h);
    origen.getContext("2d").putImageData(new ImageData(px, w, h), 0, 0);
  } else return 0;
  c.drawImage(origen, 0, 0, lienzo.width, lienzo.height);
  origen.close?.();
  const blob = await blobDeLienzo(lienzo, "image/jpeg", nivel.calidad);
  if (blob?.type !== "image/jpeg") return 0;
  if (!blob || blob.size >= obj.contents.length * 0.9) return 0;
  const nuevos = new Uint8Array(await blob.arrayBuffer());
  d.set(nom("Filter"), nom("DCTDecode"));
  d.delete(nom("DecodeParms")); d.delete(nom("Decode"));
  d.set(nom("ColorSpace"), nom("DeviceRGB"));
  d.set(nom("Width"), ctx.obj(lienzo.width)); d.set(nom("Height"), ctx.obj(lienzo.height));
  ctx.assign(ref, PDFRawStream.of(d, nuevos));
  return obj.contents.length - nuevos.length;
}

export async function comprimirPdf(L, { f, nivel }, avance = sinAvance) {
  const { PDFName, PDFRawStream } = L;
  const doc = await leerPdf(L, f), ctx = doc.context, nom = (s) => PDFName.of(s);
  const ladoMax = Math.max(...doc.getPages().map((p) => Math.max(p.getWidth(), p.getHeight())), 72) / 72 * nivel.ppp;
  const flujos = ctx.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream);
  const imagenes = flujos.filter(([, o]) => o.dict.get(nom("Subtype")) === nom("Image"));
  const mascaras = new Set(imagenes.flatMap(([, o]) => [o.dict.get(nom("SMask")), o.dict.get(nom("Mask"))]));
  let cambiadas = 0;
  for (const [k, [ref, obj]] of imagenes.entries()) {
    await avance(`imagen ${k + 1} de ${imagenes.length}…`);
    if (mascaras.has(ref)) continue;
    try { if (await reducirImagen(L, ctx, ref, obj, nivel, ladoMax)) cambiadas++; }
    catch (e) { console.warn("Una imagen se dejó como estaba", e); }
  }
  // Partes guardadas sin comprimir (pasa en PDF hechos por programas viejos)
  for (const [ref, obj] of flujos) {
    if (obj.dict.has(nom("Filter")) || obj.contents.length < 1024) continue;
    const z = await porTubo(obj.contents, new CompressionStream("deflate"));
    if (z.length >= obj.contents.length * 0.9) continue;
    obj.dict.set(nom("Filter"), nom("FlateDecode"));
    ctx.assign(ref, PDFRawStream.of(obj.dict, z));
  }
  await avance("guardando…");
  return { bytes: await doc.save(), imagenes: imagenes.length, cambiadas };
}

export async function organizarPdf({ PDFDocument, degrees }, { hojas }, avance = sinAvance) {
  const salida = await PDFDocument.create();
  // Cada archivo se copia de una sola vez: así las letras e imágenes que comparten sus páginas no se repiten
  const copias = new Map();
  for (const fuente of new Set(hojas.map((h) => h.fuente))) {
    if (fuente.blanca) continue;
    await avance(`Copiando «${fuente.nombre}»…`);
    let doc;
    try { doc = await PDFDocument.load(await fuente.f.arrayBuffer()); }
    catch { throw new Error(`«${fuente.nombre}» no se pudo procesar (puede estar protegido).`); }
    const suyas = hojas.filter((h) => h.fuente === fuente);
    const hechas = await salida.copyPages(doc, suyas.map((h) => h.i));
    suyas.forEach((h, k) => copias.set(h, hechas[k]));
  }
  for (const h of hojas) {
    if (h.fuente.blanca) { salida.addPage(h.fuente.tam).setRotation(degrees(h.giro)); continue; }
    const pagina = copias.get(h);
    if (h.giro) pagina.setRotation(degrees((pagina.getRotation().angle + h.giro) % 360));
    salida.addPage(pagina);
  }
  await avance("Guardando…");
  return salida.save();
}

// Algo de ancho × alto, con su centro en (cx, cy) medido desde la esquina de abajo a la izquierda
// de la hoja como se ve, e inclinado «angulo» grados → dónde y cómo dibujarlo en el PDF
export function colocar(L, p, cx, cy, ancho, alto, angulo) {
  const c = p.getCropBox(), r = giroDe(p), t = angulo * Math.PI / 180, co = Math.cos(t), se = Math.sin(t);
  const vx = cx - ancho / 2 * co + alto / 2 * se, vy = cy - ancho / 2 * se - alto / 2 * co;
  const [x, y] = r === 90 ? [c.x + c.width - vy, c.y + vx] : r === 180 ? [c.x + c.width - vx, c.y + c.height - vy]
    : r === 270 ? [c.x + vy, c.y + c.height - vx] : [c.x + vx, c.y + vy];
  return { x, y, rotate: L.degrees(angulo + r) };
}
export function medirTexto(fuente, texto, size) {
  try { return fuente.widthOfTextAtSize(texto, size); }
  catch { throw new Error("El texto tiene símbolos que no se pueden escribir (por ejemplo emojis). Usa letras, números y signos comunes."); }
}

export function centroEn(pos, W, H, ancho, alto, m) {      // "arriba-izq", "abajo-centro"…
  const [v, h] = pos.split("-");
  return [h === "izq" ? m + ancho / 2 : h === "der" ? W - m - ancho / 2 : W / 2, v === "abajo" ? m + alto / 2 : H - m - alto / 2];
}

export async function numerarPdf(L, { f, cuales, primero, formato, size, pos }, avance = sinAvance) {
  const doc = await leerPdf(L, f);
  const fuente = await doc.embedFont(L.StandardFonts.Helvetica);
  const ultimo = primero + cuales.length - 1;
  const alto = size * 0.72;
  for (const [k, i] of cuales.entries()) {
    if (k % 20 === 0) await avance(`Numerando página ${k + 1} de ${cuales.length}…`);
    const p = doc.getPage(i), [W, H] = tamVisible(p);
    const texto = formato.replace("{n}", primero + k).replace("{t}", ultimo);
    const ancho = fuente.widthOfTextAtSize(texto, size);
    const [cx, cy] = centroEn(pos, W, H, ancho, alto, 30);
    envolver(doc, p);
    p.drawText(texto, { ...colocar(L, p, cx, cy, ancho, alto, 0), size, font: fuente, color: L.rgb(0, 0, 0) });
  }
  await avance("Guardando…");
  return { bytes: await doc.save(), ultimo };
}

export async function incrustarImagen(doc, f) {
  const bytes = new Uint8Array(await f.arrayBuffer());
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && orientacionJpeg(bytes) === 1) return await doc.embedJpg(bytes);
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
  } catch { /* imagen rara: se redibuja abajo */ }
  let mapa;
  try { mapa = await createImageBitmap(f); } catch { throw new Error(`«${f.name}» no se pudo abrir como imagen.`); }
  const lienzo = lienzoNuevo(mapa.width, mapa.height);
  lienzo.getContext("2d").drawImage(mapa, 0, 0);
  mapa.close();
  const blob = await blobDeLienzo(lienzo, "image/png");
  return doc.embedPng(new Uint8Array(await blob.arrayBuffer()));
}

export async function marcarPdf(L, { f, cuales, archivoImagen, texto, pos, opacity, componentes, fraccion, letra }, avance = sinAvance) {
  const doc = await leerPdf(L, f);
  const fuente = archivoImagen ? null : await doc.embedFont(L.StandardFonts.HelveticaBold);
  const imagen = archivoImagen ? await incrustarImagen(doc, archivoImagen) : null;
  const color = L.rgb(...componentes);
  if (fuente) medirTexto(fuente, texto, 10);
  for (const [k, i] of cuales.entries()) {
    if (k % 20 === 0) await avance(`Marcando página ${k + 1} de ${cuales.length}…`);
    const p = doc.getPage(i), [W, H] = tamVisible(p);
    const angulo = imagen ? 0 : pos === "diagonal" ? Math.atan2(H, W) * 180 / Math.PI : pos === "mosaico" ? 30 : 0;
    const largoMax = (pos === "diagonal" ? Math.hypot(W, H) : W) * 0.86;      // que no se salga de la hoja
    let ancho, alto, size = 0;
    if (imagen) {
      ancho = Math.min(W * fraccion, largoMax);
      alto = ancho * imagen.height / imagen.width;
      if (alto > H * 0.86) { ancho *= H * 0.86 / alto; alto = H * 0.86; }
    } else {
      size = letra;
      if (pos === "mosaico") size = Math.min(size, 40);
      ancho = fuente.widthOfTextAtSize(texto, size);
      if (ancho > largoMax) { size *= largoMax / ancho; ancho = largoMax; }
      alto = size * 0.72;
    }
    const centros = [];
    if (pos === "mosaico") {
      const pasoX = ancho + Math.max(60, ancho * 0.4), pasoY = Math.max(alto * 2.2, ancho * 0.6, 110);
      for (let y = pasoY / 2, fila = 0; y < H + pasoY / 2; y += pasoY, fila++)
        for (let x = fila % 2 ? pasoX / 2 : 0; x < W + pasoX / 2; x += pasoX) centros.push([x, y]);
    } else if (pos === "centro" || pos === "diagonal") centros.push([W / 2, H / 2]);
    else centros.push(centroEn(pos, W, H, ancho, alto, 36));
    envolver(doc, p);
    for (const [cx, cy] of centros) {
      const donde = colocar(L, p, cx, cy, ancho, alto, angulo);
      if (imagen) p.drawImage(imagen, { ...donde, width: ancho, height: alto, opacity });
      else p.drawText(texto, { ...donde, size, font: fuente, color, opacity });
    }
  }
  await avance("Guardando…");
  return doc.save();
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// Un .zip sin comprimir (las imágenes ya vienen comprimidas) para bajar todas de una vez
export function zipSimple(archivos) {
  const cod = new TextEncoder();
  const items = archivos.map((a) => ({ n: cod.encode(a.nombre), d: a.bytes, crc: crc32(a.bytes) }));
  const out = new Uint8Array(items.reduce((t, it) => t + 76 + it.n.length * 2 + it.d.length, 22)), w = new DataView(out.buffer);
  let q = 0;
  const cabecera = (it, central) => {
    w.setUint32(q, central ? 0x02014b50 : 0x04034b50, true); q += 4;
    if (central) { w.setUint16(q, 20, true); q += 2; }
    for (const v of [20, 0x0800, 0, 0, 0x21]) { w.setUint16(q, v, true); q += 2; }      // 0x0800: nombres en UTF-8
    for (const v of [it.crc, it.d.length, it.d.length]) { w.setUint32(q, v, true); q += 4; }
    w.setUint16(q, it.n.length, true); q += 4;
    if (central) { q += 10; w.setUint32(q, it.local, true); q += 4; }
    out.set(it.n, q); q += it.n.length;
  };
  for (const it of items) { it.local = q; cabecera(it, false); out.set(it.d, q); q += it.d.length; }
  const inicio = q;
  for (const it of items) cabecera(it, true);
  w.setUint32(q, 0x06054b50, true); w.setUint16(q + 8, items.length, true); w.setUint16(q + 10, items.length, true);
  w.setUint32(q + 12, q - inicio, true); w.setUint32(q + 16, inicio, true);
  return out;
}

export function empaquetarImagenes(imagenes) {
  return { zip: zipSimple(imagenes), imagenes };
}

export const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const sinExtImg = (n) => n.replace(/\.[^.]+$/, "") || n;

export const esHeic = (f) => /\.hei[cf]$/i.test(f.name) || /hei[cf]/.test(f.type);

export const pxTxt = (w, h) => `${w} × ${h} px`;

export const tamTxt = (b) => b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

export async function formatoDe(f) {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e) return "png";
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "gif";
  if (b[0] === 0x42 && b[1] === 0x4d) return "bmp";
  return "otro";            // AVIF, HEIC… cuando el navegador sabe abrirlos
}

// Formato de salida cuando no se pide otro: JPG, PNG y WebP siguen igual; GIF y BMP pasan a PNG; lo demás, a JPG
export const mismoFormato = (fmt, sabeWebp) => fmt === "webp" ? (sabeWebp ? "webp" : "jpg") : fmt === "jpg" || fmt === "png" ? fmt : fmt === "gif" || fmt === "bmp" ? "png" : "jpg";

export async function abrirImagen(f) {
  try { return await createImageBitmap(f, { imageOrientation: "from-image" }); }
  catch {
    throw new Error(esHeic(f) ? `«${f.name}» es HEIC (de iPhone) y no se pudo leer. En el iPhone puedes cambiarlo en Ajustes → Cámara → Formatos → «Más compatible».`
      : `«${f.name}» no se pudo abrir como imagen.`);
  }
}

export function lienzoNuevo(w, h) {
  if (typeof document === "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function blobDeLienzo(c, type, quality) {
  if (c.convertToBlob) return c.convertToBlob({ type, quality });
  return new Promise((ok) => c.toBlob(ok, type, quality));
}
// La imagen girada (0, 90, 180 o 270 grados a la derecha) y recortada a r (en píxeles de la imagen derecha)
export function transformar(mapa, giro = 0, r = null) {
  r ||= { x: 0, y: 0, w: mapa.width, h: mapa.height };
  const deLado = giro % 180 !== 0, c = lienzoNuevo(deLado ? r.h : r.w, deLado ? r.w : r.h), ctx = c.getContext("2d");
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(giro * Math.PI / 180);
  ctx.drawImage(mapa, r.x, r.y, r.w, r.h, -r.w / 2, -r.h / 2, r.w, r.h);
  return c;
}
// A otro tamaño. Para achicar mucho se va a la mitad varias veces: de un solo golpe salen dientes
export function escalar(fuente, W, H) {
  let src = fuente;
  while (src.width / 2 >= W && src.height / 2 >= H) {
    const m = lienzoNuevo(Math.round(src.width / 2), Math.round(src.height / 2)), ctx = m.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, m.width, m.height);
    if (src !== fuente) src.width = 0;           // suelta la memoria del paso anterior
    src = m;
  }
  if (src.width === W && src.height === H) return src;
  const c = lienzoNuevo(W, H), ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, W, H);
  if (src !== fuente) src.width = 0;
  return c;
}
export async function guardarImagen(c, fmt, calidad = 0.92) {
  if (fmt === "jpg") {               // el JPG no tiene transparencia: lo transparente queda blanco
    const ctx = c.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = "source-over";
  }
  const blob = await blobDeLienzo(c, MIME[fmt], calidad);
  if (!blob || !blob.size) throw new Error(`La imagen de ${pxTxt(c.width, c.height)} es demasiado grande para este navegador.`);
  if (blob.type !== MIME[fmt]) throw new Error(`Este navegador no sabe guardar en ${fmt.toUpperCase()}.`);
  return new Uint8Array(await blob.arrayBuffer());
}

// PNG de hasta 256 colores, como hacen TinyPNG o pngquant. Si la imagen ya tiene 256 colores o
// menos (capturas sencillas, dibujos) se guardan exactos. Si no, se eligen por «corte en la
// mediana» y el error de cada punto se reparte a sus vecinos (Floyd-Steinberg), para que los
// degradados no salgan a rayas.
function cuantizar(d, W, H, maxColores) {
  const n = W * H, d32 = new Uint32Array(d.buffer, d.byteOffset, n);    // cada punto: R | G<<8 | B<<16 | A<<24
  const exactos = new Map();
  let caben = true;
  for (let j = 0; j < n; j++) {
    const v = d32[j] >>> 24 ? d32[j] : 0;        // todo lo transparente cuenta como un solo color
    if (!exactos.has(v)) { if (exactos.size === 256) { caben = false; break; } exactos.set(v, exactos.size); }
  }
  if (caben) {
    const paleta = new Uint8Array(exactos.size * 4), idx = new Uint8Array(n);
    for (const [v, i] of exactos) { paleta[i * 4] = v & 255; paleta[i * 4 + 1] = (v >>> 8) & 255; paleta[i * 4 + 2] = (v >>> 16) & 255; paleta[i * 4 + 3] = v >>> 24; }
    for (let j = 0; j < n; j++) idx[j] = exactos.get(d32[j] >>> 24 ? d32[j] : 0);
    return { paleta, idx };
  }
  // Histograma: 5 bits por color y 4 para la transparencia, con la suma exacta para sacar promedios
  const B = 1 << 19, cuenta = new Uint32Array(B), suma = new Float64Array(B * 4);
  let transparentes = 0;
  for (let i = 0; i < n * 4; i += 4) {
    const a = d[i + 3];
    if (!a) { transparentes++; continue; }
    const k = (d[i] >> 3) << 14 | (d[i + 1] >> 3) << 9 | (d[i + 2] >> 3) << 4 | a >> 4;
    cuenta[k]++; suma[k * 4] += d[i]; suma[k * 4 + 1] += d[i + 1]; suma[k * 4 + 2] += d[i + 2]; suma[k * 4 + 3] += a;
  }
  let m = 0;
  for (let k = 0; k < B; k++) if (cuenta[k]) m++;
  const cnt = new Float64Array(m), col = new Float32Array(m * 4);
  for (let k = 0, q = 0; k < B; k++) if (cuenta[k]) { cnt[q] = cuenta[k]; for (let t = 0; t < 4; t++) col[q * 4 + t] = suma[k * 4 + t] / cuenta[k]; q++; }
  const orden = new Uint32Array(m).map((_, i) => i);
  const caja = (lo, hi) => {         // promedio, eje más disperso y error total de los colores orden[lo..hi)
    let c = 0; const s = [0, 0, 0, 0], s2 = [0, 0, 0, 0];
    for (let p = lo; p < hi; p++) { const q = orden[p], w = cnt[q]; c += w; for (let t = 0; t < 4; t++) { const v = col[q * 4 + t]; s[t] += w * v; s2[t] += w * v * v; } }
    const media = s.map((v) => v / c), varz = s2.map((v, t) => Math.max(0, v / c - media[t] ** 2));
    return { lo, hi, c, media, eje: varz.indexOf(Math.max(...varz)), error: hi - lo > 1 ? (varz[0] + varz[1] + varz[2] + varz[3]) * c : -1 };
  };
  const cajas = [caja(0, m)], lugares = maxColores - (transparentes ? 1 : 0);
  while (cajas.length < lugares) {
    let mejor = 0;
    for (let i = 1; i < cajas.length; i++) if (cajas[i].error > cajas[mejor].error) mejor = i;
    const b = cajas[mejor];
    if (b.error <= 0) break;
    const t = b.eje;
    orden.subarray(b.lo, b.hi).sort((x, y) => col[x * 4 + t] - col[y * 4 + t]);
    let acum = 0, corte = b.hi - 1;
    for (let p = b.lo; p < b.hi - 1; p++) { acum += cnt[orden[p]]; if (acum >= b.c / 2) { corte = p + 1; break; } }
    cajas.splice(mejor, 1, caja(b.lo, corte), caja(corte, b.hi));
  }
  const k = cajas.length, transparente = k, paleta = new Uint8Array((k + (transparentes ? 1 : 0)) * 4);    // el transparente va al final (0, 0, 0, 0)
  cajas.forEach((b, i) => { for (let t = 0; t < 4; t++) paleta[i * 4 + t] = Math.round(b.media[t]); });
  // Cada punto, al color más cercano de la paleta; se recuerda por cuadritos de color para no buscar siempre
  const memoria = new Int16Array(1 << 22).fill(-1);
  const cercano = (r, g, b, a) => {
    const clave = (r >> 2) << 16 | (g >> 2) << 10 | (b >> 2) << 4 | a >> 4;
    let i = memoria[clave];
    if (i < 0) {
      let menor = Infinity;
      for (let p = 0; p < k; p++) {
        const dr = paleta[p * 4] - r, dg = paleta[p * 4 + 1] - g, db = paleta[p * 4 + 2] - b, da = paleta[p * 4 + 3] - a;
        const dist = dr * dr + dg * dg + db * db + da * da;
        if (dist < menor) { menor = dist; i = p; }
      }
      memoria[clave] = i;
    }
    return i;
  };
  const idx = new Uint8Array(n), F = 0.8;       // F: cuánto error se reparte (como pngquant, no todo)
  let esta = new Float32Array((W + 2) * 4), sig = new Float32Array((W + 2) * 4);
  const a255 = (v) => v < 0 ? 0 : v > 255 ? 255 : v | 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const j = y * W + x, i = j * 4, e = (x + 1) * 4;
      if (!d[i + 3]) { idx[j] = transparente; continue; }
      // la transparencia también se reparte, pero solo entre puntos semitransparentes (lo opaco sigue opaco)
      const r = a255(d[i] + esta[e]), g = a255(d[i + 1] + esta[e + 1]), b = a255(d[i + 2] + esta[e + 2]);
      const a = d[i + 3] === 255 ? 255 : Math.max(1, a255(d[i + 3] + esta[e + 3]));
      const p = cercano(r, g, b, a);
      idx[j] = p;
      const er = (r - paleta[p * 4]) * F, eg = (g - paleta[p * 4 + 1]) * F, eb = (b - paleta[p * 4 + 2]) * F, ea = d[i + 3] === 255 ? 0 : (a - paleta[p * 4 + 3]) * F;
      esta[e + 4] += er * 0.4375; esta[e + 5] += eg * 0.4375; esta[e + 6] += eb * 0.4375; esta[e + 7] += ea * 0.4375;   // 7/16 a la derecha
      sig[e - 4] += er * 0.1875; sig[e - 3] += eg * 0.1875; sig[e - 2] += eb * 0.1875; sig[e - 1] += ea * 0.1875;       // 3/16 abajo a la izquierda
      sig[e] += er * 0.3125; sig[e + 1] += eg * 0.3125; sig[e + 2] += eb * 0.3125; sig[e + 3] += ea * 0.3125;           // 5/16 abajo
      sig[e + 4] += er * 0.0625; sig[e + 5] += eg * 0.0625; sig[e + 6] += eb * 0.0625; sig[e + 7] += ea * 0.0625;       // 1/16 abajo a la derecha
    }
    [esta, sig] = [sig, esta];
    sig.fill(0);
  }
  return { paleta, idx };
}
function trozoPng(tipo, datos) {
  const out = new Uint8Array(12 + datos.length), v = new DataView(out.buffer);
  v.setUint32(0, datos.length);
  for (let i = 0; i < 4; i++) out[4 + i] = tipo.charCodeAt(i);
  out.set(datos, 8);
  v.setUint32(8 + datos.length, crc32(out.subarray(4, 8 + datos.length)));
  return out;
}
export async function png8(c, maxColores) {
  const W = c.width, H = c.height, { paleta, idx } = cuantizar(c.getContext("2d").getImageData(0, 0, W, H).data, W, H, maxColores);
  const k = paleta.length / 4;
  // Los colores con transparencia van primero, para que la tabla tRNS sea corta
  const orden = [...Array(k).keys()].sort((x, y) => (paleta[x * 4 + 3] === 255) - (paleta[y * 4 + 3] === 255));
  const nuevo = new Uint8Array(k), plte = new Uint8Array(k * 3), trns = [];
  orden.forEach((v, i) => { nuevo[v] = i; plte.set(paleta.subarray(v * 4, v * 4 + 3), i * 3); if (paleta[v * 4 + 3] < 255) trns.push(paleta[v * 4 + 3]); });
  const crudo = new Uint8Array((W + 1) * H);          // cada renglón: filtro 0 y un byte por punto
  for (let y = 0, j = 0; y < H; y++) { let q = y * (W + 1) + 1; for (let x = 0; x < W; x++) crudo[q++] = nuevo[idx[j++]]; }
  const ihdr = new Uint8Array(13), v = new DataView(ihdr.buffer);
  v.setUint32(0, W); v.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 3;          // 8 bits, con paleta
  const partes = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), trozoPng("IHDR", ihdr), trozoPng("PLTE", plte)];
  if (trns.length) partes.push(trozoPng("tRNS", new Uint8Array(trns)));
  partes.push(trozoPng("IDAT", await porTubo(crudo, new CompressionStream("deflate"))), trozoPng("IEND", new Uint8Array(0)));
  return new Uint8Array(await new Blob(partes).arrayBuffer());
}

export async function comprimirImagen(f, nivel, fmt, optimizarPng) {
  const mapa = await abrirImagen(f);
  let c;
  try { c = transformar(mapa); }
  finally { mapa.close(); }
  const e = nivel.lado ? Math.min(1, nivel.lado / Math.max(c.width, c.height)) : 1;
  if (e < 1) {
    const reducido = escalar(c, Math.max(1, Math.round(c.width * e)), Math.max(1, Math.round(c.height * e)));
    if (reducido !== c) c.width = 0;
    c = reducido;
  }
  try {
    let bytes = fmt === "png" ? await png8(c, nivel.colores) : await guardarImagen(c, fmt, nivel.calidad);
    if (fmt === "png" && optimizarPng && nivel.oxipng) {
      try {
        const optimizado = await optimizarPng(bytes);
        if (optimizado.length && optimizado.length < bytes.length) bytes = optimizado;
      } catch {
        // El PNG indexado sirve de respaldo si el optimizador no carga o falla.
      }
    }
    const px = pxTxt(c.width, c.height);
    const igual = e === 1 && bytes.length > f.size * 0.95;       // casi no bajó: se deja la original
    if (igual) bytes = new Uint8Array(await f.arrayBuffer());
    return igual ? { nombre: f.name, bytes, tipo: f.type || MIME[fmt], detalle: "Ya estaba comprimida; se deja igual" }
      : { nombre: `${sinExtImg(f.name)} (comprimida).${fmt}`, bytes, tipo: MIME[fmt], detalle: `${px} · antes ${tamTxt(f.size)}, ${Math.min(99, Math.round((1 - bytes.length / f.size) * 100))} % menos` };
  } finally { c.width = 0; }
}

export const NIVELES_PDF = { ligera: { ppp: 220, calidad: 0.82 }, media: { ppp: 150, calidad: 0.68 }, maxima: { ppp: 96, calidad: 0.5 } };

export const NIVELES_IMG = { ligera: { calidad: 0.85, colores: 256, lado: 0 }, media: { calidad: 0.72, colores: 192, lado: 0 }, maxima: { calidad: 0.55, colores: 96, lado: 2048, oxipng: true } };
// OxiPNG ahorra 8–17 % en PNG pero tarda unas 3 veces más: solo en «Mucho».
