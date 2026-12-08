// Banco privado. Solo escribe medidas en stdout. Véase pruebas/jsquash.md.
import { Canvas, createCanvas, ImageData, loadImage } from "npm:@napi-rs/canvas@0.1.80";
import { Buffer } from "node:buffer";
import "../lib/pdf-lib.min.js";
import { comprimirPdf, escalar, NIVELES_IMG, NIVELES_PDF, orientacionJpeg, png8, transformar } from "../lib/trabajos.mjs";

declare global { var PDFLib: Parameters<typeof comprimirPdf>[0]; }

const raiz = new URL("../.prueba-imagen/", import.meta.url);
const [rutaPaquetes, grupo, ...seleccion] = Deno.args;
if (!rutaPaquetes?.startsWith("/") || (grupo && !["imagenes", "pdf"].includes(grupo))) {
  throw new Error("Uso: jsquash-banco.ts /ruta/a/paquetes [imagenes|pdf] [números de imagen]");
}
const paquetes = new URL(`file://${rutaPaquetes.replace(/\/$/, "")}/`);

async function cargar(ruta: string) {
  const url = new URL(ruta, paquetes);
  const glue = await import(url.href);
  const wasm = await Deno.readFile(new URL(url.href.replace(/\.js$/, ruta.startsWith("oxipng") ? "_bg.wasm" : ".wasm")));
  const modulo = await WebAssembly.compile(wasm);
  console.error(ruta, wasm.length, "bytes WASM");
  if (ruta.startsWith("oxipng")) {
    await glue.default(modulo);
    return glue;
  }
  return await glue.default({
    instantiateWasm(imports: WebAssembly.Imports, recibir: (instancia: WebAssembly.Instance) => void) {
      const instancia = new WebAssembly.Instance(modulo, imports);
      recibir(instancia);
      return instancia.exports;
    },
  });
}

const moz = await cargar("jpeg/codec/enc/mozjpeg_enc.js");
const web = await cargar("webp/codec/enc/webp_enc.js");
const oxi = await cargar("oxipng/codec/pkg/squoosh_oxipng.js");
const { defaultOptions: mozOpciones } = await import(new URL("jpeg/meta.js", paquetes).href);
const { defaultOptions: webOpciones } = await import(new URL("webp/meta.js", paquetes).href);

type Pixeles = { width: number; height: number; data: Uint8ClampedArray };
type Lienzo = Canvas;
type Medida = { bytes: Uint8Array<ArrayBuffer>; ms: number; ssim: number; calidad?: number };
const pixeles = (c: Lienzo): Pixeles => c.getContext("2d").getImageData(0, 0, c.width, c.height);
async function decodificar(bytes: Uint8Array) {
  const img = await loadImage(Buffer.from(bytes));
  const c = createCanvas(img.width, img.height);
  c.getContext("2d").drawImage(img, 0, 0);
  return c;
}

// SSIM de luminancia sobre blanco, en ventanas de 8×8 con una malla de 24 px.
function comparar(original: Pixeles, salida: Pixeles) {
  const { width, height, data } = original;
  if (width !== salida.width || height !== salida.height) throw new Error("Dimensiones diferentes");
  const luma = (d: Uint8ClampedArray, i: number) =>
    255 + (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] - 255) * d[i + 3] / 255;
  let suma = 0, ventanas = 0;
  for (let y = 0; y < height; y += 24) {
    for (let x = 0; x < width; x += 24) {
      let a = 0, b = 0, aa = 0, bb = 0, ab = 0, n = 0;
      for (let j = y; j < Math.min(y + 8, height); j++) {
        for (let k = x; k < Math.min(x + 8, width); k++) {
          const i = (j * width + k) * 4;
          const u = luma(data, i), v = luma(salida.data, i);
          a += u; b += v; aa += u * u; bb += v * v; ab += u * v; n++;
        }
      }
      a /= n; b /= n;
      suma += ((2 * a * b + 6.5025) * (2 * (ab / n - a * b) + 58.5225)) /
        ((a * a + b * b + 6.5025) * (aa / n - a * a + bb / n - b * b + 58.5225));
      ventanas++;
    }
  }
  return suma / ventanas;
}

const referenciaPython = `
from PIL import Image
import io, sys, time
fmt, w, h, q = sys.argv[1:]
img = Image.frombytes('RGBA', (int(w), int(h)), sys.stdin.buffer.read())
if fmt == 'JPEG':
    fondo = Image.new('RGB', img.size)
    fondo.paste(img, mask=img.getchannel('A'))
    img = fondo
opciones = dict(subsampling=2, optimize=True, progressive=False) if fmt == 'JPEG' else dict(method=3)
salida = io.BytesIO()
inicio = time.perf_counter()
img.save(salida, fmt, quality=int(q), **opciones)
print(1000 * (time.perf_counter() - inicio), file=sys.stderr)
sys.stdout.buffer.write(salida.getbuffer())
`;

async function referencia(p: Pixeles, fmt: string, calidad: number): Promise<Medida> {
  const proc = new Deno.Command("python3", {
    args: ["-c", referenciaPython, fmt, String(p.width), String(p.height), String(calidad)],
    stdin: "piped", stdout: "piped", stderr: "piped",
  }).spawn();
  const escritura = new Blob([new Uint8Array(p.data.buffer as ArrayBuffer, p.data.byteOffset, p.data.byteLength)])
    .stream().pipeTo(proc.stdin);
  const [r] = await Promise.all([proc.output(), escritura]);
  const mensaje = new TextDecoder().decode(r.stderr);
  if (!r.success) throw new Error(mensaje);
  return { bytes: r.stdout, ms: Number(mensaje), ssim: comparar(p, pixeles(await decodificar(r.stdout))) };
}

async function emparejar(p: Pixeles, ref: Medida, codificar: (q: number) => Uint8Array): Promise<Medida> {
  let bajo = 0, alto = 100;
  let mejor: Medida | undefined;
  while (bajo <= alto) {
    const calidad = Math.floor((bajo + alto) / 2);
    const inicio = performance.now();
    const bytes = new Uint8Array(codificar(calidad));
    const ms = performance.now() - inicio;
    const ssim = comparar(p, pixeles(await decodificar(bytes)));
    if (ssim >= ref.ssim - 0.00005) {
      if (!mejor || bytes.length < mejor.bytes.length) mejor = { bytes, ms, ssim, calidad };
      alto = calidad - 1;
    } else bajo = calidad + 1;
  }
  if (!mejor) throw new Error("No se alcanzó el SSIM de referencia");
  return mejor;
}

const baseJpeg = (p: Pixeles, q: number) => referencia(p, "JPEG", q);
const mozJpeg = (p: Pixeles, ref: Medida) => emparejar(p, ref, (quality) =>
  moz.encode(p.data, p.width, p.height, { ...mozOpciones, quality }));
const webP = (p: Pixeles, ref: Medida) => emparejar(p, ref, (quality) =>
  web.encode(p.data, p.width, p.height, { ...webOpciones, quality, method: 6 }));

function igualPixeles(a: Pixeles, b: Pixeles) {
  if (a.width !== b.width || a.height !== b.height || !a.data.every((v, i) => v === b.data[i])) {
    throw new Error("OxiPNG cambió los píxeles decodificados");
  }
}

function celda(m: Medida) {
  return `${m.bytes.length} / ${m.ssim.toFixed(5)} / ${m.ms.toFixed(1)}`;
}
const ahorro = (antes: number, despues: number) => (100 * (1 - despues / antes)).toFixed(2) + " %";

let usarMoz = false;
let paresPdf: [Medida, Medida][] = [];
// Adaptación local para ejecutar el mismo recorrido de objetos PDF, filtros, escalado y guardado.
Object.assign(globalThis, {
  ImageData,
  createImageBitmap: async (blob: Blob) => await loadImage(Buffer.from(await blob.arrayBuffer())),
  OffscreenCanvas: class {
    constructor(w: number, h: number) {
      const c = createCanvas(w, h);
      return Object.assign(c, {
        async convertToBlob({ type, quality }: { type: string; quality: number }) {
          const p = pixeles(c);
          const base = await baseJpeg(p, Math.round(quality * 100));
          if (!usarMoz) return new Blob([base.bytes], { type });
          const candidato = await mozJpeg(p, base);
          paresPdf.push([base, candidato]);
          return new Blob([candidato.bytes], { type });
        },
      });
    }
  },
});

async function abrirOriginal(bytes: Uint8Array) {
  const img = await loadImage(Buffer.from(bytes));
  const orientacion = orientacionJpeg(bytes);
  const transpuesta = orientacion >= 5;
  const c = createCanvas(transpuesta ? img.height : img.width, transpuesta ? img.width : img.height);
  const ctx = c.getContext("2d");
  const matrices = [[1, 0, 0, 1, 0, 0], [-1, 0, 0, 1, img.width, 0],
    [-1, 0, 0, -1, img.width, img.height], [1, 0, 0, -1, 0, img.height], [0, 1, 1, 0, 0, 0],
    [0, 1, -1, 0, img.height, 0], [0, -1, -1, 0, img.height, img.width], [0, -1, 1, 0, 0, img.width]];
  const [a, b, d, e, x, y] = matrices[orientacion - 1] ?? matrices[0];
  ctx.setTransform(a, b, d, e, x, y);
  ctx.drawImage(img, 0, 0);
  return c;
}

const nombres = (await Array.fromAsync(Deno.readDir(raiz))).filter((f) => f.isFile && /\.(jpe?g|png|webp)$/i.test(f.name))
  .map((f) => f.name).sort();
for (const [i, nombre] of (grupo === "pdf" ? [] : nombres.entries())) {
  if (seleccion.length && !seleccion.includes(String(i + 1))) continue;
  const entrada = await abrirOriginal(await Deno.readFile(new URL(encodeURIComponent(nombre), raiz)));
  const id = `I${i + 1} (${nombre.split(".").at(-1)?.toLowerCase()})`;
  for (const [nivel, ajustes] of Object.entries(NIVELES_IMG)) {
    console.error(id, nivel);
    const e = ajustes.lado ? Math.min(1, ajustes.lado / Math.max(entrada.width, entrada.height)) : 1;
    const c = escalar(entrada, Math.round(entrada.width * e), Math.round(entrada.height * e)) as Lienzo;
    const p = pixeles(c), clave = `| ${id} | ${nivel} | ${p.width}×${p.height} |`;
    const blanco = transformar(c) as Lienzo;
    const ctx = blanco.getContext("2d");
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    const opaco = pixeles(blanco), q = Math.round(ajustes.calidad * 100);
    const base = await baseJpeg(opaco, q), moz = await mozJpeg(opaco, base);
    console.log(`jpeg ${clave} ${celda(base)} | ${celda(moz)} | ${moz.calidad} | ${ahorro(base.bytes.length, moz.bytes.length)} |`);

    let inicio = performance.now();
    const png = await png8(c, ajustes.colores), ms = performance.now() - inicio;
    const cuantizado = pixeles(await decodificar(png));
    const ssim = comparar(p, cuantizado);
    inicio = performance.now();
    const optimizado = oxi.optimise(png, 2, false, false);
    const msOxi = performance.now() - inicio;
    igualPixeles(cuantizado, pixeles(await decodificar(optimizado)));
    inicio = performance.now();
    const puro = oxi.optimise_raw(p.data, p.width, p.height, 2, false, false);
    const msPuro = performance.now() - inicio;
    igualPixeles(p, pixeles(await decodificar(puro)));
    console.log(`png ${clave} ${celda({ bytes: png, ms, ssim })} | ${celda({ bytes: optimizado, ms: ms + msOxi, ssim })} | ${ahorro(png.length, optimizado.length)} | ${celda({ bytes: puro, ms: msPuro, ssim: 1 })} | ${ahorro(png.length, puro.length)} |`);

    const navegador = await referencia(p, "WEBP", q), candidato = await webP(p, navegador);
    console.log(`webp ${clave} ${celda(navegador)} | ${celda(candidato)} | ${candidato.calidad} | ${ahorro(navegador.bytes.length, candidato.bytes.length)} |`);
  }
}

for (const nombre of (grupo === "imagenes" ? [] : ["fotos.pdf", "libro.pdf"])) {
  const f = new File([await Deno.readFile(new URL(nombre, raiz))], nombre, { type: "application/pdf" });
  for (const [nivel, ajustes] of Object.entries(NIVELES_PDF)) {
    console.error(nombre, nivel);
    usarMoz = false;
    const base = await comprimirPdf(globalThis.PDFLib, { f, nivel: ajustes });
    usarMoz = true;
    paresPdf = [];
    const candidato = await comprimirPdf(globalThis.PDFLib, { f, nivel: ajustes });
    const sumar = (i: number, k: "ms" | "ssim") => paresPdf.reduce((s, par) => s + par[i][k], 0);
    const n = paresPdf.length;
    const resumen = (i: number) => n ? `${(sumar(i, "ssim") / n).toFixed(5)} / ${sumar(i, "ms").toFixed(1)}` : "—";
    console.log(`pdf | ${nombre} | ${nivel} | ${f.size} | ${base.bytes.length} | ${candidato.bytes.length} | ${ahorro(base.bytes.length, candidato.bytes.length)} | ${base.cambiadas}/${candidato.cambiadas} de ${base.imagenes} | ${resumen(0)} | ${resumen(1)} |`);
  }
}
