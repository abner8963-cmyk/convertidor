// Banco de «Escanear documento»: la detección de hoja de app.js (detectarHoja) frente a
// jscanify 1.4.0 (MIT) con OpenCV.js. Mide acierto y tiempo por foto y guarda todo en
// window.resultado; las 10 fotos de .prueba-jscanify/fotos-jscanify/ salen dibujadas en
// window.resultado.vistas (app en verde, jscanify en magenta).
//
// Se sirve con el servidor local del repo (ver CLAUDE.md §3):
//   python3 generar.py
//   deno run -A --no-lock jsr:@std/http@1/file-server -p 8799 .
// y se abre http://localhost:8799/pruebas/escanear-banco.html
//
// Necesita .prueba-jscanify/ (no versionado):
//   lib/opencv.js, lib/jscanify.js, fotos-jscanify/*, sinteticas/* (de escanear-sinteticas.py)
//
// Tiempos: «app» es solo la llamada a detectarHoja (igual que en la app); «jscanify» es
// cv.imread + findPaperContour + getCornerPoints + liberar los Mat (lo que paga quien la use).

const RUTA_SINT = "/.prueba-jscanify/sinteticas/";
const RUTA_REALES = "/.prueba-jscanify/fotos-jscanify/";
const RUTA_LIB = "/.prueba-jscanify/lib/";

// Las 10 fotos de prueba de jscanify (sin esquinas conocidas: solo se dibujan).
const REALES = ["test10.jpg", "test2.png", "test3.jpg", "test4.JPG", "test5.JPG",
  "test6.JPG", "test7.JPG", "test8.JPG", "test9.jpg", "test.png"];

const $ = (id) => document.getElementById(id);
const red = (x) => Math.round(x * 1e5) / 1e5;        // fracciones de foto
const redMs = (x) => Math.round(x * 100) / 100;      // milisegundos
const estado = (t) => { $("estado").textContent = t; };
const anotar = (t) => { const p = $("registro"); p.textContent += t + "\n"; p.scrollTop = p.scrollHeight; };

// ------------------------------------------------------------------ carga

function cargarScript(url) {
  return new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = url;
    s.onload = () => ok();
    s.onerror = () => mal(new Error("No se pudo cargar " + url));
    document.head.append(s);
  });
}

// OJO: en este build, window.cv ya es el módulo (no una promesa), pero trae un método
// `then(gancho)` de Emscripten que devuelve el propio módulo. Hacer `await cv` encadena
// promesas para siempre porque el módulo es «thenable»; hay que esperar con una promesa
// propia, enganchando onRuntimeInitialized. jscanify usa el global `cv`.
async function cargarOpenCV() {
  const t0 = performance.now();
  await cargarScript(RUTA_LIB + "opencv.js");
  const m = globalThis.cv;
  if (m && !m.Mat) {
    await new Promise((ok, mal) => {
      if (m.calledRun) { ok(); return; }
      const antes = m.onRuntimeInitialized;
      const reloj = setTimeout(() => mal(new Error("OpenCV.js no terminó de iniciar (120 s)")), 120000);
      m.onRuntimeInitialized = () => { clearTimeout(reloj); if (antes) antes(); ok(); };
    });
  }
  if (!m || !m.Mat) throw new Error("OpenCV.js cargó, pero no expone cv.Mat");
  return { ms: performance.now() - t0 };
}

async function cargarJscanify() {
  const t0 = performance.now();
  await cargarScript(RUTA_LIB + "jscanify.js");
  if (typeof globalThis.jscanify !== "function") throw new Error("jscanify.js no expone jscanify");
  return { clase: globalThis.jscanify, ms: performance.now() - t0 };
}

// Saca el texto de `function detectarHoja(...) { … }` de /app.js contando llaves (sin
// mirar dentro de comentarios ni textos). Es autocontenida: solo usa sus argumentos,
// Math y los arreglos numéricos; no llama a nada más de la app.
async function cargarDetectarHoja() {
  const t0 = performance.now();
  const r = await fetch("/app.js");
  if (!r.ok) throw new Error(`No se pudo leer /app.js (${r.status})`);
  const texto = await r.text();
  const ini = texto.indexOf("function detectarHoja(");
  if (ini < 0) throw new Error("No se encontró detectarHoja en app.js");
  const abre = texto.indexOf("{", ini);
  let nivel = 0, i = abre;
  while (i < texto.length) {
    const c = texto[i];
    if (c === "/" && texto[i + 1] === "/") { i = texto.indexOf("\n", i); if (i < 0) break; continue; }
    if (c === "/" && texto[i + 1] === "*") {
      const fin = texto.indexOf("*/", i + 2);
      if (fin < 0) break;
      i = fin + 2; continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      while (i < texto.length && texto[i] !== q) i += texto[i] === "\\" ? 2 : 1;
      i++; continue;
    }
    if (c === "{") nivel++;
    else if (c === "}") { nivel--; if (!nivel) break; }
    i++;
  }
  const fuente = texto.slice(ini, i + 1);
  if (!fuente.endsWith("}")) throw new Error("No se pudo cerrar detectarHoja en app.js");
  const fn = new Function('"use strict"; return (' + fuente + ");")();
  if (typeof fn !== "function") throw new Error("detectarHoja no es una función");
  return { fn, ms: performance.now() - t0, bytes: fuente.length };
}

// ------------------------------------------------------------------ imágenes

function lienzoNuevo(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

// Copia de escalar() de lib/trabajos.mjs: la app la usa para achicar a 500 px, así que
// el banco también (ir a la mitad varias veces y luego al tamaño pedido).
function escalar(fuente, W, H) {
  let src = fuente;
  while (src.width / 2 >= W && src.height / 2 >= H) {
    const m = lienzoNuevo(Math.round(src.width / 2), Math.round(src.height / 2));
    const ctx = m.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, m.width, m.height);
    if (src !== fuente) src.width = 0;
    src = m;
  }
  if (src.width === W && src.height === H) return src;
  const c = lienzoNuevo(W, H), ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, W, H);
  if (src !== fuente) src.width = 0;
  return c;
}

// Un ImageBitmap no se le puede pasar a cv.imread: siempre un canvas.
function aLienzo(fuente) {
  if (fuente instanceof HTMLCanvasElement) return fuente;
  const c = lienzoNuevo(fuente.width, fuente.height);
  c.getContext("2d").drawImage(fuente, 0, 0);
  return c;
}

async function bitmapDe(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se encontró ${url} (${r.status})`);
  return await createImageBitmap(await r.blob(), { imageOrientation: "from-image" });
}

function escalarALado(bmp, lado) {
  const e = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  return escalar(bmp, Math.max(1, Math.round(bmp.width * e)), Math.max(1, Math.round(bmp.height * e)));
}

// ------------------------------------------------------------------ motores

function correrApp(canvas, detectarHoja) {
  const w = canvas.width, h = canvas.height;
  const px = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const t0 = performance.now();
  let esq = null, error = null;
  try {
    esq = detectarHoja(px, w, h);
    if (esq) esq = esq.map(([x, y]) => [red(x), red(y)]);
  } catch (e) { error = String(e && e.message || e); esq = null; }
  return { esquinas: esq, ms: redMs(performance.now() - t0), error };
}

function correrJscanify(canvas, js) {
  const t0 = performance.now();
  let img = null, cont = null, esq = null, error = null;
  try {
    img = cv.imread(canvas);                       // RGBA, como hace jscanify.highlightPaper
    cont = js.findPaperContour(img);               // puede devolver null
    if (cont) {
      const p = js.getCornerPoints(cont);          // {topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner}
      const q = [p.topLeftCorner, p.topRightCorner, p.bottomRightCorner, p.bottomLeftCorner];
      if (q.every((v) => v && Number.isFinite(v.x) && Number.isFinite(v.y)))
        esq = q.map((v) => [red(v.x / canvas.width), red(v.y / canvas.height)]);
    }
  } catch (e) { error = String(e && e.message || e); esq = null; }
  finally {
    // jscanify no libera el contorno mayor: se libera aquí para no soltar memoria.
    if (cont && cont.delete) cont.delete();
    if (img && img.delete) img.delete();
  }
  return { esquinas: esq, ms: redMs(performance.now() - t0), error };
}

// Error de las 4 esquinas contra la verdad, en % de la diagonal de la foto. Los dos
// motores ordenan las esquinas según la foto (extremos en diagonal / cuadrantes), no
// según la hoja: se prueba el mejor de los 4 giros cíclicos. Acierto = error máx < 2 %.
function comparar(esq, verdad, w, h) {
  if (!esq || !verdad) return { errorMedio: null, errorMax: null, acierto: false, giroCiclico: null };
  const diag = Math.hypot(w, h);
  let mejor = null;
  for (let k = 0; k < 4; k++) {
    const d = esq.map((p, i) => {
      const v = verdad[(i + k) % 4];
      return Math.hypot((p[0] - v[0]) * w, (p[1] - v[1]) * h) / diag * 100;
    });
    const max = Math.max(...d), medio = d.reduce((a, b) => a + b, 0) / 4;
    if (!mejor || max < mejor.errorMax) mejor = { errorMedio: medio, errorMax: max, giroCiclico: k };
  }
  return {
    errorMedio: Math.round(mejor.errorMedio * 100) / 100,
    errorMax: Math.round(mejor.errorMax * 100) / 100,
    acierto: mejor.errorMax < 2,
    giroCiclico: mejor.giroCiclico,
  };
}

// ------------------------------------------------------------------ vistas

function dibujarVista(canvasBase, esqApp, esqJscan) {
  const k = Math.max(1, Math.round(760 / Math.max(canvasBase.width, canvasBase.height)));
  const c = lienzoNuevo(canvasBase.width * k, canvasBase.height * k);
  const g = c.getContext("2d");
  g.drawImage(canvasBase, 0, 0, c.width, c.height);
  const cuad = (esq, color) => {
    if (!esq) return;
    g.strokeStyle = color;
    g.lineWidth = Math.max(2, 2.2 * k);
    g.lineJoin = "round";
    g.beginPath();
    esq.forEach(([x, y], i) => { const X = x * c.width, Y = y * c.height; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
    g.closePath();
    g.stroke();
  };
  cuad(esqApp, "#00d000");       // app: verde
  cuad(esqJscan, "#ff00ff");     // jscanify a 500 px: magenta
  return c.toDataURL("image/jpeg", 0.86);
}

// ------------------------------------------------------------------ banco

const ceder = () => new Promise((ok) => setTimeout(ok, 0));   // deja pintar el estado
const libre = (c) => { if (c) c.width = c.height = 0; };

async function fotoSintetica(datos, i, total, ctx) {
  const url = RUTA_SINT + datos.archivo;
  const bmp = await bitmapDe(url);
  // El camino de la app (buscarHojas): vista ≤ 1400 px y de ahí la copia ≤ 500 px.
  const vista = aLienzo(escalarALado(bmp, 1400));
  const chico = aLienzo(escalarALado(vista, 500));
  const medio = aLienzo(escalarALado(bmp, 1000));

  const app = correrApp(chico, ctx.detectarHoja);
  const j500 = correrJscanify(chico, ctx.js);
  const j1000 = correrJscanify(medio, ctx.js);
  const fila = {
    archivo: datos.archivo, fondo: datos.fondo, pagina: datos.pagina, dedo: !!datos.dedo,
    giro: datos.giro, area: datos.area, w: datos.w, h: datos.h,
    verdad: datos.esquinas,
    app: { ...app, ...comparar(app.esquinas, datos.esquinas, datos.w, datos.h) },
    jscanify500: { ...j500, ...comparar(j500.esquinas, datos.esquinas, datos.w, datos.h) },
    jscanify1000: { ...j1000, ...comparar(j1000.esquinas, datos.esquinas, datos.w, datos.h) },
  };
  const marca = (r) => r.acierto ? "✓" : "✗";
  anotar(`${String(i + 1).padStart(2)}/${total} ${datos.archivo} ${datos.fondo.padEnd(11)} ` +
    `app ${marca(fila.app)} ${fila.app.errorMax ?? "—"} % ${app.ms} ms · ` +
    `js500 ${marca(fila.jscanify500)} ${fila.jscanify500.errorMax ?? "—"} % ${j500.ms} ms · ` +
    `js1000 ${marca(fila.jscanify1000)} ${fila.jscanify1000.errorMax ?? "—"} % ${j1000.ms} ms` +
    (fila.app.error ? ` · app: ${fila.app.error}` : "") +
    (fila.jscanify500.error ? ` · js500: ${fila.jscanify500.error}` : ""));

  libre(medio); libre(chico); libre(vista); bmp.close();
  return fila;
}

async function fotoReal(archivo, i, total, ctx) {
  const url = RUTA_REALES + encodeURIComponent(archivo);
  const bmp = await bitmapDe(url);
  const vista = aLienzo(escalarALado(bmp, 1400));
  const chico = aLienzo(escalarALado(vista, 500));
  const medio = aLienzo(escalarALado(bmp, 1000));

  const app = correrApp(chico, ctx.detectarHoja);
  const j500 = correrJscanify(chico, ctx.js);
  const j1000 = correrJscanify(medio, ctx.js);
  const fila = {
    archivo, w: bmp.width, h: bmp.height,
    app, jscanify500: j500, jscanify1000: j1000,
  };
  const dataUrl = dibujarVista(chico, app.esquinas, j500.esquinas);
  anotar(`${String(i + 1).padStart(2)}/${total} ${archivo.padEnd(12)} ${bmp.width}×${bmp.height} ` +
    `app ${app.esquinas ? "hoja" : "sin hoja"} ${app.ms} ms · ` +
    `js500 ${j500.esquinas ? "hoja" : "sin hoja"} ${j500.ms} ms · ` +
    `js1000 ${j1000.esquinas ? "hoja" : "sin hoja"} ${j1000.ms} ms` +
    (app.error ? ` · app: ${app.error}` : "") +
    (j500.error ? ` · js500: ${j500.error}` : ""));

  libre(medio); libre(chico); libre(vista); bmp.close();
  return { fila, vista: { archivo, dataUrl } };
}

let corriendo = false;
async function correr() {
  if (corriendo) return;
  corriendo = true;
  $("correr").disabled = true;
  $("bajar").disabled = true;
  $("registro").textContent = "";
  $("galeria").replaceChildren();
  window.resultado = null;
  try {
    estado("Cargando OpenCV.js (9 MB)…");
    anotar("Cargando OpenCV.js…");
    await ceder();
    const { ms: opencvMs } = await cargarOpenCV();
    anotar(`OpenCV.js listo en ${redMs(opencvMs)} ms`);

    estado("Cargando jscanify y detectarHoja…");
    const { clase: Jscanify, ms: jscanifyMs } = await cargarJscanify();
    const { fn: detectarHoja, ms: appMs, bytes } = await cargarDetectarHoja();
    anotar(`jscanify.js en ${redMs(jscanifyMs)} ms · detectarHoja (${bytes} bytes de app.js) en ${redMs(appMs)} ms`);
    const ctx = { js: new Jscanify(), detectarHoja };

    const res = {
      fecha: new Date().toISOString(),
      navegador: navigator.userAgent,
      cargas: { opencvMs: redMs(opencvMs), jscanifyMs: redMs(jscanifyMs), detectarHojaMs: redMs(appMs) },
      sinteticas: [],
      fotos: [],
      vistas: [],
    };

    estado("Leyendo esquinas.json…");
    const r = await fetch(RUTA_SINT + "esquinas.json");
    if (!r.ok) throw new Error(`Falta ${RUTA_SINT}esquinas.json (${r.status}). Corre: python3 pruebas/escanear-sinteticas.py`);
    const verdad = await r.json();
    const lista = verdad.fotos || [];
    for (let i = 0; i < lista.length; i++) {
      estado(`Sintéticas: ${i + 1} de ${lista.length}…`);
      res.sinteticas.push(await fotoSintetica(lista[i], i, lista.length, ctx));
      await ceder();
    }
    for (let i = 0; i < REALES.length; i++) {
      estado(`Fotos de jscanify: ${i + 1} de ${REALES.length}…`);
      const { fila, vista } = await fotoReal(REALES[i], i, REALES.length, ctx);
      res.fotos.push(fila);
      res.vistas.push(vista);
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = vista.dataUrl;
      img.alt = `Detección en ${REALES[i]}`;
      const cap = document.createElement("figcaption");
      cap.textContent = `${REALES[i]} · verde: app · magenta: jscanify`;
      fig.append(img, cap);
      $("galeria").append(fig);
      await ceder();
    }

    window.resultado = res;
    $("bajar").disabled = false;
    estado(`Listo: ${res.sinteticas.length} sintéticas y ${res.fotos.length} fotos. ` +
      "window.resultado tiene todo (JSON, .vistas con los dataURL). Usa «Guardar resultado.json».");
    anotar("Listo.");
  } catch (e) {
    estado("Error: " + String(e && e.message || e));
    anotar("ERROR: " + String(e && e.stack || e));
    console.error(e);
  } finally {
    corriendo = false;
    $("correr").disabled = false;
  }
}

$("correr").addEventListener("click", () => correr());
$("bajar").addEventListener("click", () => {
  if (!window.resultado) return;
  const blob = new Blob([JSON.stringify(window.resultado, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "resultado.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

window.correr = correr;
window.resultado = null;
correr();            // al abrir la página se corre solo
