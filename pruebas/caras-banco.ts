// Desde la raíz, con el material descrito en caras.md.
import puppeteer from "npm:puppeteer-core@25.18.1";
const base = ".build-human/";
type Foto = { w: number; h: number; gt: number[][] };
type Fila = { ms: number; cajas: number[][] };
type Resultado = {
  filas: Fila[];
  carga: number;
  backend: string;
  antes: number;
  despues: number;
};
function iou(a: number[], b: number[]) {
  const ancho = (k: number) =>
    Math.max(
      0,
      Math.min(a[k] + a[k + 2], b[k] + b[k + 2]) - Math.max(a[k], b[k]),
    );
  const inter = ancho(0) * ancho(1);
  return inter / (a[2] * a[3] + b[2] * b[3] - inter);
}
function evaluar(fotos: Foto[], filas: Fila[]) {
  const grupos = ["total", "P", "M", "G", "Fácil", "Media", "Difícil", "Fuera"];
  const tam = (h: number) => h < 32 ? 1 : h < 96 ? 2 : 3;
  const m = grupos.map(() => ({ n: 0, tp: 0, fp: 0, laxo: 0 }));
  // Como comprobación de privacidad, una caja debe cubrir ≥90 % de la referencia.
  let cubiertas = 0, completas = 0;
  const aciertos: string[] = [];
  const porImagen: number[] = [];
  filas.forEach(({ cajas }, i) => {
    const { w, h, gt } = fotos[i];
    const validas = gt.filter((b) => !b[5]);
    const cubre = validas.filter(([x, y, a, b]) =>
      cajas.some(([u, v, c, d]) => {
        const dx = Math.min(x + a, (u + c) * w) - Math.max(x, u * w);
        const dy = Math.min(y + b, (v + d) * h) - Math.max(y, v * h);
        return dx > 0 && dy > 0 && dx * dy >= .9 * a * b;
      })
    ).length;
    cubiertas += cubre;
    if (cubre === validas.length) {
      completas++;
    }
    const clases = new Set(validas.map((b) =>
      4 + b[4]
    ));
    const indices = (b: number[]) => [0, tam(b[3]), 4 + b[4]];
    for (const b of validas) for (const k of indices(b)) m[k].n++;
    for (const corte of [.5, .3]) {
      const libres = new Set(validas);
      for (const [x, y, a, b] of [...cajas].sort((a, b) => b[4] - a[4])) {
        const c = [x * w, y * h, a * w, b * h];
        let mejor, valor = corte;
        for (const v of libres) {
          const t = iou(c, v);
          if (t >= valor) {
            valor = t;
            mejor = v;
          }
        }
        if (mejor) {
          libres.delete(mejor);
          for (const k of indices(mejor)) m[k][corte === .5 ? "tp" : "laxo"]++;
          if (corte === .3) aciertos.push(i + "-" + gt.indexOf(mejor));
        } else if (
          corte === .5 && !gt.some((v) => v[5] && iou(c, v) >= corte)
        ) {
          for (const k of [0, tam(c[3]), ...clases]) m[k].fp++;
        }
      }
      if (corte === .3) porImagen.push(validas.length - libres.size);
    }
  });
  return {
    aciertos,
    porImagen,
    cubiertas,
    completas,
    tabla: m.map((
      { n, tp, fp, laxo },
      i,
    ) => [
      grupos[i],
      n,
      tp,
      fp,
      laxo,
      ...[tp / (tp + fp), tp / n, 2 * tp / (tp + n + fp), laxo / n].map((v) =>
        Number.isFinite(v) ? (100 * v).toFixed(1) : "—"
      ),
    ]),
  };
}
async function resumir() {
  const fotos: Foto[] = JSON.parse(
    await Deno.readTextFile(base + "datos.json"),
  );
  const leer = async (nombre: string): Promise<Resultado> =>
    JSON.parse(await Deno.readTextFile(base + nombre + ".json"));
  const y = (await leer("Y4-640")).filas;
  const bajas = (await leer("Y35-640")).filas.slice(0, 160);
  const recortes = (await leer("Y5-640")).filas.slice(0, 160);
  console.log("Grupo, caras, VP, FP, aciertos a 0.3, P, R, F1, R30");
  for (const t of [.35, .4, .45, .5, .55, .6]) {
    const filtradas = bajas.map((f) => ({
      ...f,
      cajas: f.cajas.filter((c) => c[4] >= t),
    }));
    const d = evaluar(fotos, filtradas);
    // Simular un corte menor solo para la vista completa, conservando las
    // detecciones de los recortes y eliminando solapamientos con ellas.
    const combinadas = recortes.map((f, i) => ({
      ...f,
      cajas: [
        ...f.cajas,
        ...filtradas[i].cajas.filter((c) =>
          c[4] < .65 && !f.cajas.some((v) => iou(c, v) > .3)
        ),
      ],
    }));
    const doble = evaluar(fotos, combinadas);
    console.log(
      "Recortes más",
      t,
      doble.tabla[0].join(" "),
      doble.cubiertas,
      doble.completas,
    );
    console.log(t, d.tabla[0].join(" "), d.cubiertas, d.completas);
    if (t === .5) {
      console.log(doble.tabla.slice(1).map((a) => a.join(" ")).join("\n"));
      console.log(d.tabla.slice(1).map((a) => a.join(" ")).join("\n"));
    }
  }
  const referencia = new Set(evaluar(fotos, y.slice(0, 160)).aciertos);
  console.log(
    "Método, fotos, carga/primera/mediana/p90/MiB, métricas, nuevas a 0.3, cubiertas, fotos completas, extras",
  );
  for await (const f of Deno.readDir(base)) {
    if (
      f.name.startsWith("credencial-") || !/-(640|1600)\.json$/.test(f.name)
    ) continue;
    const nombre = f.name.slice(0, -5);
    const r = await leer(nombre), filas = r.filas.slice(0, 160);
    const tiempos = filas.slice(1).map((v) => v.ms).sort((a, b) => a - b);
    const q = (p: number) => tiempos[Math.ceil(p * tiempos.length) - 1];
    const datos = evaluar(fotos, filas);
    const nuevos = datos.aciertos.filter((k) => !referencia.has(k)).length;
    if (filas.length === 160 && !nombre.startsWith("Y")) {
      // Segunda pasada opcional, con prioridad de YuNet en los solapamientos.
      const union = y.slice(0, 160).map((f, i) => ({
        ...f,
        cajas: [
          ...f.cajas,
          ...filas[i].cajas.filter((c) => !f.cajas.some((v) => iou(c, v) > .3)),
        ],
      }));
      console.log("Unión", nombre, evaluar(fotos, union).tabla[0].join(" "));
    }
    console.log(
      nombre,
      filas.length,
      [r.carga, filas[0].ms, q(.5), q(.9), r.despues / 1048576].map((v) =>
        v.toFixed(1)
      ).join("/"),
      datos.tabla[0].join(" "),
      "+",
      nuevos,
      datos.cubiertas,
      datos.completas,
      evaluar(fotos, r.filas).porImagen.slice(160),
    );
    if (filas.length === 160) {
      console.log(datos.tabla.slice(1).map((a) => a.join(" ")).join("\n"));
    }
  }
}
if (Deno.args[0] === "resumen") {
  await resumir();
  Deno.exit();
}
function sustituir(js: string, antes: string, despues: string) {
  if (!js.includes(antes)) throw Error("Cambió el worker. Revisar el banco.");
  return js.replace(antes, despues);
}
const servidor = Deno.serve({ hostname: "127.0.0.1", port: 0 }, async (req) => {
  const u = new URL(req.url), ruta = u.pathname.slice(1);
  if (
    !/^(lib\/fase4\/[\w.-]+|pruebas\/caras\.html|\.build-human\/(\d+\.jpg|package\/(dist|models)\/[\w.-]+|wasm\/[\w.-]+))$/
      .test(ruta)
  ) return new Response(null, { status: 404 });
  const headers = {
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Type": ruta.endsWith("html")
      ? "text/html"
      : ruta.endsWith("js")
      ? "text/javascript"
      : ruta.endsWith("wasm")
      ? "application/wasm"
      : ruta.endsWith("json")
      ? "application/json"
      : "application/octet-stream",
  };
  try {
    if (ruta === "lib/fase4/worker.js") {
      let js = await Deno.readTextFile(ruta);
      // Y sirve el worker de la app sin modificaciones.
      if (["?Y4", "?Y35", "?Y5"].includes(u.search)) {
        js = sustituir(
          js,
          "Math.max(w, h) > ladoYuNet",
          String(u.search === "?Y5"),
        );
      }
      if (u.search === "?Y35") {
        js = sustituir(js, "score < 0.65", "score < 0.35");
      }
      return new Response(js, { headers });
    }
    return new Response(await Deno.readFile(ruta), { headers });
  } catch (error) {
    console.error(error);
    return new Response(null, { status: 404 });
  }
});
const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome-stable",
  headless: true,
  protocolTimeout: 600000,
  args: ["--enable-precise-memory-info"],
});
try {
  const credencial = Deno.args[0] === "credencial";
  const lista = credencial
    ? ["Y", "Y35", "Y5", "base_0_wasm", "front_0_wasm"]
    : Deno.args.length
    ? Deno.args
    : [
      "Y",
      "Y35",
      "Y4",
      "Y5",
      "base_0",
      "front_0",
      "back_0",
      "base_1",
      "front_1",
      "back_1",
      "base_0_wasm",
      "front_0_wasm",
      "back_0_wasm",
      "base_1_wasm",
      "front_1_wasm",
      "back_1_wasm",
      "full_0_wasm",
      "short_0_wasm",
      "full_1_wasm",
      "short_1_wasm",
      "base_0_wasm_1",
      "front_0_wasm_1",
    ];
  for (const nombre of lista) {
    if (
      !/^(Y(35|4|5)?|(base|front|back|full|short)_[01](_wasm(_1)?)?)$/.test(
        nombre,
      )
    ) throw Error("Método desconocido: " + nombre);
  }
  for (const lado of credencial ? [640] : [640, 1600]) {
    for (const metodo of lista) {
      const pagina = await browser.newPage();
      try {
        pagina.on("pageerror", console.error);
        pagina.on("requestfailed", (r) => console.error(r.url()));
        await pagina.setCacheEnabled(false);
        await pagina.goto(
          "http://127.0.0.1:" + servidor.addr.port + "/pruebas/caras.html",
        );
        const n = credencial ? 1 : metodo === "Y" ? 160 : 163;
        if (metodo === "Y") {
          const nucleos = await pagina.evaluate(() =>
            navigator.hardwareConcurrency
          );
          console.log("Hilos solicitados:", Math.min(4, nucleos));
        }
        const r = await pagina.evaluate(
          "medir(" + JSON.stringify(metodo) + "," + lado + "," + n + "," +
            (credencial ? 163 : 0) + ")",
        ) as {
          backend: string;
          carga: number;
          filas: { ms: number; cajas: number[][] }[];
        };
        console.log(
          lado,
          metodo,
          r.backend,
          r.carga,
          r.filas.flatMap((f) => f.cajas).length,
          r.filas.reduce((s, f) => s + f.ms, 0),
        );
        if (metodo === "Y" && !credencial) {
          // Conserva las mediciones originales del banco.
          const fotos = JSON.parse(
            await Deno.readTextFile(base + "datos.json"),
          );
          const tiempos = r.filas.slice(1).map((f) => f.ms).sort((a, b) => a - b);
          const q = (p: number) => tiempos[Math.ceil(p * tiempos.length) - 1];
          console.log("Grupo, caras, VP, FP, aciertos a 0.3, P, R, F1, R30");
          console.log(evaluar(fotos, r.filas).tabla[0]);
          console.log("Mediana y p90 (ms):", q(.5), q(.9));
          continue;
        }
        await Deno.writeTextFile(
          base + (credencial ? "credencial-" : "") + metodo + "-" + lado +
            ".json",
          JSON.stringify(r),
        );
      } catch (e) {
        console.error(metodo, e);
        Deno.exitCode = 1;
      } finally {
        await pagina.close();
      }
    }
  }
} finally {
  await browser.close();
  await servidor.shutdown();
}
