// deno run -A pruebas/quitar-fondo-banco.ts /tmp/navaja-fondo/banco.XXXXXX /opt/google/chrome/chrome [wasm|webgpu] [modelos separados por coma] [IDs separados por coma]
/// <reference lib="dom" />
import { serveDir } from "jsr:@std/http@1/file-server";
import puppeteer from "npm:puppeteer-core@24.43.1";

const [
  temporal,
  chrome,
  motor = "wasm",
  seleccion = "MODNet,isnet_quint8,isnet_fp16,isnet",
  ids = "",
] = Deno.args;
if (
  !temporal?.startsWith("/tmp/navaja-fondo/") || !chrome ||
  !["wasm", "webgpu"].includes(motor)
) {
  throw new Error(
    "Indica el temporal de recursos, el ejecutable Chrome y opcionalmente wasm o webgpu.",
  );
}
const modelos = seleccion.split(",");
if (
  modelos.some((m) =>
    !["MODNet", "isnet_quint8", "isnet_fp16", "isnet"].includes(m)
  )
) {
  throw new Error("Modelo desconocido.");
}

const repo = decodeURIComponent(new URL("../", import.meta.url).pathname);
const salida = `${temporal}/${motor}`;
await Deno.mkdir(salida, { recursive: true, mode: 0o700 });
const privadas = (await Array.fromAsync(Deno.readDir(repo + ".prueba-imagen")))
  .filter((f) => f.isFile && /\.(jpe?g|png|webp|avif)$/i.test(f.name))
  .map((f) => f.name).sort();
const publicas = (await Array.fromAsync(Deno.readDir(temporal + "/publicas")))
  .filter((f) => f.isFile && /\.(jpe?g|png|webp|svg)$/i.test(f.name))
  .map((f) => f.name).sort();
const entradas = new Map<string, string>([
  ...privadas.map((f, i) =>
    [`I${i + 1}`, repo + ".prueba-imagen/" + f] as const
  ),
  ...publicas.map((f, i) =>
    [`P${i + 1}`, temporal + "/publicas/" + f] as const
  ),
].filter(([id]) => !ids || ids.split(",").includes(id)));
const produccion = await Deno.readTextFile(repo + "lib/fase4/worker.js");
const manifiesto = await Deno.readTextFile(temporal + "/resources.json");
const servidor = Deno.serve(
  {
    hostname: "127.0.0.1",
    port: 8794,
    onListen: ({ hostname, port }) =>
      console.log(`Servidor PID ${Deno.pid} en http://${hostname}:${port}`),
  },
  async (req) => {
    const ruta = new URL(req.url).pathname;
    const entrada = entradas.get(ruta.slice(1));
    let res: Response;
    if (entrada) {
      const ext = entrada.split(".").at(-1)?.toLowerCase();
      const mime = ext === "svg"
        ? "image/svg+xml"
        : /^jpe?g$/.test(ext ?? "")
        ? "image/jpeg"
        : "image/" + ext;
      res = new Response(await Deno.readFile(entrada), {
        headers: { "Content-Type": mime },
      });
    } else if (ruta === "/") {
      res = new Response("<!doctype html><meta charset=utf-8>", {
        headers: { "Content-Type": "text/html" },
      });
    } else if (ruta === "/lib/fase4/banco.mjs") {
      res = new Response(produccion + "\n" + trabajador, {
        headers: { "Content-Type": "text/javascript" },
      });
    } else if (ruta === "/resources.json") {
      res = new Response(manifiesto, {
        headers: { "Content-Type": "application/json" },
      });
    } else if (/^\/chunks\/[a-f\d]{64}$/.test(ruta)) {
      res = await serveDir(req, { fsRoot: temporal, quiet: true });
    } else if (/^\/lib\/fase4\/[\w.-]+$/.test(ruta)) {
      res = await serveDir(req, { fsRoot: repo, quiet: true });
    } else {
      res = new Response(null, { status: 404 });
    }
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
    res.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    res.headers.set("Cache-Control", "no-store");
    return res;
  },
);

function bancoWorker(
  motor: (gpu: boolean) => Promise<any>,
  modelo: (tipo: string) => Promise<Uint8Array>,
  contexto: (w: number, h: number) => OffscreenCanvasRenderingContext2D,
  tensor: (
    ort: any,
    ctx: OffscreenCanvasRenderingContext2D,
    fn: (v: number) => number,
  ) => any,
  quitarFondo: (
    ctx: OffscreenCanvasRenderingContext2D,
    ort: any,
    sesion: any,
  ) => Promise<Blob>,
  sha256: (bytes: Uint8Array) => Promise<string>,
) {
  let ort: any, sesion: any, nombre: string;
  let bytesDescargados = 0, descargaMs = 0, inicioSesionMs = 0;
  async function iniciar(modeloNombre: string, gpu: boolean) {
    nombre = modeloNombre;
    const t = performance.now();
    ort = await motor(gpu);
    let pesos: Uint8Array;
    if (nombre === "MODNet") {
      pesos = await modelo("fondo");
    } else {
      const recursos = await (await fetch("/resources.json")).json();
      const { size, chunks } = recursos["/models/" + nombre];
      pesos = new Uint8Array(size);
      // Ventanas pequeñas para evitar conservar una segunda copia completa.
      for (let i = 0; i < chunks.length; i += 4) {
        await Promise.all(
          chunks.slice(i, i + 4).map(
            async (p: { name: string; offsets: number[]; hash: string }) => {
              const r = await fetch("/chunks/" + p.name);
              if (!r.ok) throw new Error("Falta un fragmento de ISNet");
              const bytes = new Uint8Array(await r.arrayBuffer());
              if (
                bytes.length !== p.offsets[1] - p.offsets[0] ||
                await sha256(bytes) !== p.hash
              ) {
                throw new Error("Fragmento de ISNet dañado");
              }
              pesos.set(bytes, p.offsets[0]);
            },
          ),
        );
      }
    }
    bytesDescargados = pesos.length + ort.env.wasm.wasmBinary.byteLength;
    descargaMs = performance.now() - t;
    const tSesion = performance.now();
    sesion = await ort.InferenceSession.create(pesos, {
      executionProviders: [gpu ? "webgpu" : "wasm"],
    });
    inicioSesionMs = performance.now() - tSesion;
  }

  async function recortar(ctx: OffscreenCanvasRenderingContext2D) {
    if (nombre === "MODNet") return await quitarFondo(ctx, ort, sesion);
    // Resolución, normalización RGB y conversión del alfa de IMG.LY.
    // El remuestreo bilineal se aproxima con Canvas.
    const lado = 1024;
    const reducida = contexto(lado, lado);
    reducida.drawImage(ctx.canvas, 0, 0, lado, lado);
    const out = await sesion.run({
      input: tensor(ort, reducida, (v) => (v - 128) / 256),
    });
    const alfa = Uint8Array.from(out.output.data, (v: number) => v * 255);
    const mascara = reducida.createImageData(lado, lado);
    for (let i = 0; i < alfa.length; i++) mascara.data[4 * i + 3] = alfa[i];
    reducida.putImageData(mascara, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(reducida.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
    return await ctx.canvas.convertToBlob();
  }

  self.onmessage = async ({ data: { blob, gpu, modeloNombre } }: MessageEvent<{
    blob: Blob;
    gpu: boolean;
    modeloNombre: string;
  }>) => {
    try {
      const t = performance.now();
      const fria = !sesion;
      if (fria) await iniciar(modeloNombre, gpu);
      const img = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      const ctx = contexto(img.width, img.height);
      ctx.drawImage(img, 0, 0);
      img.close();
      const png = await recortar(ctx);
      postMessage({
        png,
        ms: performance.now() - t,
        bytesDescargados,
        descargaMs,
        inicioSesionMs,
      });
    } catch (e) {
      postMessage({ error: String(e) });
    }
  };
}

const trabajador =
  `(${bancoWorker.toString()})(motor, modelo, contexto, tensor, quitarFondo, sha256);`;

const url = "http://127.0.0.1:8794";
const navegador = await puppeteer.launch({
  executablePath: chrome,
  protocolTimeout: 600_000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-webgpu"],
}).catch(async (e) => {
  await servidor.shutdown();
  throw e;
});
try {
  const inicial = (await navegador.pages())[0];
  await inicial.goto(url);
  const equipo = await inicial.evaluate(async () => {
    const adaptador = await (navigator as any).gpu?.requestAdapter().catch(() =>
      null
    );
    return {
      userAgent: navigator.userAgent,
      cpus: navigator.hardwareConcurrency,
      aislado: crossOriginIsolated,
      gpu: adaptador
        ? {
          device: adaptador.info.device,
          vendor: adaptador.info.vendor,
          architecture: adaptador.info.architecture,
          software: adaptador.info.isFallbackAdapter,
        }
        : null,
    };
  });
  console.log(JSON.stringify(equipo));
  if (motor === "webgpu" && !equipo.gpu) {
    throw new Error("Chrome no ofrece WebGPU.");
  }
  const registro = salida + "/medidas.jsonl";
  const reanudar = Deno.env.get("NAVAJA_REANUDAR") === "1";
  const completas = new Set<string>();
  if (reanudar) {
    const lineas = await Deno.readTextFile(registro).catch((e) => {
      if (e instanceof Deno.errors.NotFound) return "";
      throw e;
    });
    for (const linea of lineas.trim().split("\n").filter(Boolean)) {
      const dato = JSON.parse(linea);
      if (typeof dato.caliente === "number") {
        completas.add(dato.nombre + "/" + dato.id);
      }
    }
  }
  const medidas = await Deno.open(registro, {
    create: true,
    append: reanudar,
    truncate: !reanudar,
    write: true,
    mode: 0o600,
  });
  const control = await navegador.target().createCDPSession();
  try {
    for (const nombre of modelos) {
      for (const id of entradas.keys()) {
        if (completas.has(nombre + "/" + id)) continue;
        const contexto = await navegador.createBrowserContext();
        try {
          const pagina = await contexto.newPage();
          await pagina.goto(url);
          const { processInfo } = await control.send(
            "SystemInfo.getProcessInfo",
          );
          const procesos = processInfo.filter((p) => p.type === "renderer").map(
            (p) => p.id,
          );
          async function rss() {
            const estados = await Promise.all(
              procesos.map((pid) =>
                Deno.readTextFile(`/proc/${pid}/status`).catch(() => "")
              ),
            );
            return estados.reduce(
              (s, v) => s + Number(v.match(/^VmRSS:\s+(\d+)/m)?.[1] ?? 0),
              0,
            ) / 1024;
          }
          const base = await rss();
          let pico = base;
          const muestreo = setInterval(() => {
            void rss().then((m) => pico = Math.max(pico, m));
          }, 75);
          let datos;
          try {
            datos = await pagina.evaluate(
              async (id, modeloNombre, gpu) => {
                const blob = await (await fetch("/" + id)).blob();
                const worker = new Worker("/lib/fase4/banco.mjs", {
                  type: "module",
                });
                const calcular = () =>
                  new Promise<any>((resolve, reject) => {
                    const tiempo = setTimeout(
                      () =>
                        reject(
                          new Error("Se agotó el tiempo de una inferencia"),
                        ),
                      gpu ? 120_000 : 300_000,
                    );
                    worker.onmessage = ({ data }) => {
                      if (data.error || data.png) clearTimeout(tiempo);
                      if (data.error) reject(new Error(data.error));
                      if (data.png) resolve(data);
                    };
                    worker.onerror = (e) => {
                      clearTimeout(tiempo);
                      reject(new Error(e.message));
                    };
                    worker.postMessage({ blob, modeloNombre, gpu });
                  });
                try {
                  const fria = await calcular();
                  const caliente = await calcular();
                  async function miniatura(imagen: Blob) {
                    // SVG se decodifica con HTMLImageElement, que también respeta EXIF.
                    const src = URL.createObjectURL(imagen);
                    const img = new Image();
                    img.src = src;
                    await img.decode();
                    const c = document.createElement("canvas");
                    c.width = 320;
                    c.height = 220;
                    const ctx = c.getContext("2d")!;
                    for (let y = 0; y < c.height; y += 12) {
                      for (let x = 0; x < c.width; x += 12) {
                        ctx.fillStyle = (x / 12 + y / 12) % 2
                          ? "#d7dfe8"
                          : "#f5f6f8";
                        ctx.fillRect(x, y, 12, 12);
                      }
                    }
                    const escala = Math.min(
                      c.width / img.naturalWidth,
                      c.height / img.naturalHeight,
                    );
                    const w = img.naturalWidth * escala,
                      h = img.naturalHeight * escala;
                    ctx.drawImage(
                      img,
                      (c.width - w) / 2,
                      (c.height - h) / 2,
                      w,
                      h,
                    );
                    URL.revokeObjectURL(src);
                    return c.toDataURL().split(",")[1];
                  }
                  return {
                    fria: fria.ms,
                    caliente: caliente.ms,
                    descarga: fria.descargaMs,
                    sesion: fria.inicioSesionMs,
                    bytes: fria.bytesDescargados,
                    antes: await miniatura(blob),
                    despues: await miniatura(caliente.png),
                  };
                } finally {
                  worker.terminate();
                }
              },
              id,
              nombre,
              motor === "webgpu",
            );
          } finally {
            clearInterval(muestreo);
          }
          await Deno.writeFile(
            `${salida}/${id}-antes.png`,
            Uint8Array.fromBase64(datos.antes),
            { mode: 0o600 },
          );
          await Deno.writeFile(
            `${salida}/${id}-${nombre}.png`,
            Uint8Array.fromBase64(datos.despues),
            { mode: 0o600 },
          );
          const { antes: _antes, despues: _despues, ...tiempos } = datos;
          const linea = JSON.stringify({
            id,
            nombre,
            ...tiempos,
            rssMiB: Math.round(pico - base),
          });
          await medidas.write(new TextEncoder().encode(linea + "\n"));
          console.log(linea);
        } catch (e) {
          const linea = JSON.stringify({ id, nombre, error: String(e) });
          await medidas.write(new TextEncoder().encode(linea + "\n"));
          console.error(linea);
          if (id === entradas.keys().next().value) break;
        } finally {
          await contexto.close();
        }
      }
    }
  } finally {
    medidas.close();
  }
  // Ensambla una hoja con las variantes que produjeron al menos una salida.
  const columnas = ["antes", ...modelos];
  const hoja = await inicial.evaluate(
    async (ids, columnas, imagenes) => {
      const c = document.createElement("canvas");
      c.width = 320 * columnas.length;
      c.height = 28 + 244 * ids.length;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#182230";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#fff";
      ctx.font = "16px sans-serif";
      columnas.forEach((col, x) => ctx.fillText(col, x * 320 + 10, 20));
      await Promise.all(ids.flatMap((id, y) =>
        columnas.map(async (col, x) => {
          const base64 = imagenes[`${id}-${col}`];
          if (!base64) return;
          const img = new Image();
          img.src = "data:image/png;base64," + base64;
          await img.decode();
          ctx.drawImage(img, x * 320, 28 + y * 244);
          ctx.fillText(id, x * 320 + 10, 265 + y * 244);
        })
      ));
      return c.toDataURL().split(",")[1];
    },
    [...entradas.keys()],
    columnas,
    Object.fromEntries(
      await Promise.all(
        [...entradas.keys()].flatMap((id) =>
          columnas.map(async (col) => {
            const nombre = `${id}-${col}`;
            const bytes = await Deno.readFile(`${salida}/${nombre}.png`).catch(
              () => null,
            );
            return [nombre, bytes?.toBase64()];
          })
        ),
      ),
    ),
  );
  await Deno.writeFile(salida + "/contactos.png", Uint8Array.fromBase64(hoja), {
    mode: 0o600,
  });
} finally {
  try {
    await navegador.close();
  } finally {
    await servidor.shutdown();
  }
}
