// SPDX-License-Identifier: AGPL-3.0-or-later
// Banco de medición de «HTML a PDF» desde una URL.
//
// Reproduce servidor/src/html.js (función renderizar) con puppeteer-core y el Chrome
// local, sin Cloudflare y sin validarDns: intercepción de solicitudes, userAgent,
// emulateMediaType("screen"), viewport 1280x900, goto networkidle2 (20 s), scroll 4 s,
// waitForNetworkIdle, arreglo de position:fixed/sticky y page.pdf (carta, márgenes
// 0.75in) o el modo «larga».
//
// Mide, por URL y modo: palabras del DOM que aparecen en el PDF, imágenes, hojas casi
// en blanco, contenido cortado a la derecha y pistas de por qué se pierde.
//
// Uso (desde la raíz del repo):
//   deno run -A --no-lock pruebas/html-banco.ts
//   deno run -A --no-lock pruebas/html-banco.ts 3 7      # solo esas URL
//
// Salidas: .prueba-html/salida/<n>-<modo>.pdf y .prueba-html/resultado.json

/// <reference lib="dom" />
import puppeteer from "npm:puppeteer-core@25.18.1";
import { renderizarPagina } from "../servidor/src/html-pagina.js";

const RAIZ = new URL("../", import.meta.url).pathname;
const BASE = RAIZ + ".prueba-html/";
const SALIDA = BASE + "salida/";
const PERFILES = BASE + "perfil/";
const CHROME = "/usr/bin/google-chrome-stable";
const LIMITE_MS = 60_000;
const ANCHO_HOJA = 672; // carta 8.5in − 2×0.75in = 7in = 672 px CSS
const ANCHO_LARGA = 1280;

type Url = { n: number; url: string; nota: string };

const URLS: Url[] = [
  { n: 1, url: "https://es.wikipedia.org/wiki/Historia_de_M%C3%A9xico", nota: "artículo largo con tablas e imágenes" },
  { n: 2, url: "https://www.gob.mx/tramites", nota: "gob.mx, carruseles y JavaScript" },
  { n: 3, url: "https://www.bbc.com/mundo", nota: "noticias en español" },
  { n: 4, url: "https://developer.mozilla.org/es/docs/Web/CSS/CSS_grid_layout", nota: "MDN, grid, código y tablas" },
  { n: 5, url: "https://dev.to/", nota: "blog (dev.to), tarjetas" },
  { n: 6, url: "https://github.com/denoland/deno", nota: "GitHub, README, pestañas" },
  { n: 7, url: "https://getbootstrap.com/docs/5.3/layout/grid/", nota: "grid de varias columnas" },
  { n: 8, url: "https://www.milenio.com/", nota: "noticias con imágenes diferidas" },
  { n: 9, url: "https://developer.mozilla.org/es/docs/Web/HTML/Element/details", nota: "details/acordeón" },
  { n: 10, url: "https://es.react.dev/", nota: "SPA hecha con React" },
  { n: 11, url: "https://es.wikipedia.org/wiki/Anexo:Pa%C3%ADses_por_poblaci%C3%B3n", nota: "tablas anchas" },
  { n: 12, url: "https://elpais.com/", nota: "noticias con iframes y video" },
  { n: 13, url: "https://www.coalicionporelevangelio.org/ensayo/autoconfirmacion-escrituras-testimonio-espiritu-santo/", nota: "ensayo largo (WordPress) que salía incompleto" },
];

const dormir = (ms: number) => new Promise((listo) => setTimeout(listo, ms));
const hora = () => new Date().toISOString().slice(11, 19);
const aviso = (...t: unknown[]) => console.log("[" + hora() + "]", ...t);

// --- Ejecutables del sistema -------------------------------------------------

async function correr(cmd: string, args: string[]) {
  try {
    const r = await new Deno.Command(cmd, { args, stdout: "piped", stderr: "piped" }).output();
    return { ok: r.success, salida: new TextDecoder().decode(r.stdout), error: new TextDecoder().decode(r.stderr) };
  } catch (e) {
    return { ok: false, salida: "", error: String(e) };
  }
}

// --- Medición dentro de la página -------------------------------------------

// Se ejecuta en el navegador. No puede usar nada de este módulo.
function medirDom(anchoUtil: number) {
  const selector = (el: Element) => {
    let s = el.tagName.toLowerCase();
    if (el.id) return (s + "#" + el.id).slice(0, 90);
    const clases = [...el.classList].slice(0, 2).join(".");
    if (clases) s += "." + clases;
    let p = el.parentElement, nivel = 0;
    while (p && nivel < 2 && p !== document.body) {
      let arriba = p.tagName.toLowerCase();
      if (p.id) arriba += "#" + p.id;
      else if (p.classList.length) arriba += "." + [...p.classList][0];
      s = arriba + ">" + s;
      p = p.parentElement;
      nivel++;
    }
    return s.slice(0, 120);
  };
  const caja = (el: Element) => el.getBoundingClientRect();
  const pintado = (el: Element) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse") return false;
    if (Number(s.opacity) < 0.05) return false;
    const r = caja(el);
    return r.width > 0 && r.height > 0;
  };

  // Imágenes visibles.
  let imagenesGrandes = 0, imagenesVisibles = 0, lazySinCargar = 0, sinDimensiones = 0;
  for (const img of document.querySelectorAll("img")) {
    if (!pintado(img)) continue;
    if (!img.complete || !img.naturalWidth) {
      if (img.loading === "lazy" || img.dataset.src || img.dataset.srcset) lazySinCargar++;
      else sinDimensiones++;
      continue;
    }
    const r = caja(img);
    imagenesVisibles++;
    if (r.width > 100 && r.height > 100) imagenesGrandes++;
  }

  // Anchos: elementos más anchos que el área imprimible.
  const anchos: { sel: string; ancho: number; texto: number }[] = [];
  const desbordes: { sel: string; cliente: number; scroll: number; overflowX: string }[] = [];
  let elementos = 0;
  for (const el of document.querySelectorAll("body *")) {
    if (++elementos > 12_000) break;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") continue;
    const r = caja(el);
    if (r.width < 1 || r.height < 1) continue;
    const texto = (el.textContent || "").trim().length;
    const tieneMedio = el.matches("img,table,pre,iframe,video,canvas,svg,picture") || !!el.querySelector("img,table,pre,iframe,video,canvas");
    if (r.width > anchoUtil + 1 && (texto > 30 || tieneMedio)) {
      anchos.push({ sel: selector(el), ancho: Math.round(r.width), texto });
    }
    const dif = el.scrollWidth - el.clientWidth;
    if (dif > 4 && el.clientWidth > 20 && texto > 20) {
      desbordes.push({ sel: selector(el), cliente: el.clientWidth, scroll: el.scrollWidth, overflowX: s.overflowX });
    }
  }
  anchos.sort((a, b) => b.ancho - a.ancho);
  desbordes.sort((a, b) => (b.scroll - b.cliente) - (a.scroll - a.cliente));
  const unicos = <T extends { sel: string }>(lista: T[], tope: number) => {
    const vistos = new Set<string>(), salida: T[] = [];
    for (const x of lista) {
      if (vistos.has(x.sel)) continue;
      vistos.add(x.sel);
      salida.push(x);
      if (salida.length >= tope) break;
    }
    return salida;
  };

  // Pistas de causas concretas.
  const detallesCerrados = document.querySelectorAll("details:not([open])").length;
  const iframes: { src: string; ancho: number; alto: number }[] = [];
  for (const f of document.querySelectorAll("iframe")) {
    if (!pintado(f)) continue;
    const r = caja(f);
    iframes.push({ src: (f.getAttribute("src") || "").slice(0, 120), ancho: Math.round(r.width), alto: Math.round(r.height) });
  }
  const videos = document.querySelectorAll("video").length;
  const ocultos = document.querySelectorAll('[aria-hidden="true"]').length;
  let recortados = 0; // contenedores que recortan (overflow hidden/clip) con contenido más alto
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    if ((s.overflowY === "hidden" || s.overflowY === "clip") && el.scrollHeight - el.clientHeight > 8 && el.clientHeight > 20) recortados++;
  }
  const fuentes = { total: 0, cargando: "" };
  try {
    fuentes.total = (document as unknown as { fonts?: { size: number } }).fonts?.size ?? 0;
    fuentes.cargando = (document as unknown as { fonts?: { status: string } }).fonts?.status ?? "";
  } catch { /* sin document.fonts */ }

  return {
    titulo: document.title,
    texto: document.body?.innerText || "",
    imagenes: { grandes: imagenesGrandes, visibles: imagenesVisibles, lazySinCargar, sinDimensiones },
    anchos: unicos(anchos, 10),
    desbordes: unicos(desbordes, 10),
    pistas: {
      detallesCerrados,
      iframes: iframes.slice(0, 8),
      videos,
      ariaOcultos: ocultos,
      contenedoresQueRecortan: recortados,
      fuentes,
    },
    medidas: {
      anchoUtil,
      innerWidth,
      innerHeight,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
      elementos,
    },
  };
}

// Elementos con texto propio visible cuyo borde derecho rebasa el área imprimible.
function medirCortado(limite: number) {
  const propio = (el: Element) => {
    for (const n of el.childNodes) if (n.nodeType === 3 && (n.textContent || "").trim()) return true;
    return false;
  };
  let total = 0, vistos = 0;
  const ejemplos: { sel: string; derecha: number; texto: string }[] = [];
  for (const el of document.querySelectorAll("body *")) {
    if (++vistos > 15000) break;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.right <= limite + 0.5) continue;
    if (!propio(el)) continue;
    total++;
    if (ejemplos.length < 8) {
      let sel = el.tagName.toLowerCase();
      if (el.id) sel += "#" + el.id;
      else if (el.classList.length) sel += "." + [...el.classList].slice(0, 2).join(".");
      ejemplos.push({
        sel: sel.slice(0, 100),
        derecha: Math.round(r.right),
        texto: (el.textContent || "").trim().slice(0, 60),
      });
    }
  }
  return { total, limite: Math.round(limite), ejemplos };
}

// --- Texto y comparación ----------------------------------------------------

function normalizar(s: string) {
  return s
    .replace(/-\s*\n\s*/g, "") // palabras cortadas por guion al final de renglón
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function contar(palabras: string[]) {
  const m = new Map<string, number>();
  for (const p of palabras) m.set(p, (m.get(p) || 0) + 1);
  return m;
}

// Índice de posiciones de cada palabra del PDF, para buscar en orden.
function indicePalabras(palabras: string[]) {
  const mapa = new Map<string, number[]>();
  palabras.forEach((p, i) => {
    const lista = mapa.get(p);
    if (lista) lista.push(i);
    else mapa.set(p, [i]);
  });
  return mapa;
}

// ¿La frase está en el PDF? Primero se busca tal cual. Si no, se buscan sus palabras
// en orden dentro de una ventana del texto del PDF: pdftotext -layout mezcla las
// columnas en el mismo renglón y rompe los párrafos, y eso no es pérdida real.
function frasePresente(frase: string[], pdfNorm: string, indice: Map<string, number[]>) {
  const texto = frase.join(" ");
  if (pdfNorm.includes(texto)) return true;
  const ventana = Math.max(40, frase.length * 3);
  const inicios = (indice.get(frase[0]) || []).slice(0, 40);
  let mejor = 0;
  for (const inicio of inicios) {
    let actual = inicio, halladas = 0;
    for (const palabra of frase) {
      const lista = indice.get(palabra);
      if (!lista) continue;
      let lo = 0, hi = lista.length;
      while (lo < hi) {
        const medio = (lo + hi) >> 1;
        if (lista[medio] < actual) lo = medio + 1;
        else hi = medio;
      }
      if (lo === lista.length) break;
      if (lista[lo] - inicio > ventana) break;
      halladas++;
      actual = lista[lo] + 1;
    }
    if (halladas > mejor) mejor = halladas;
    if (mejor >= 0.8 * frase.length) return true;
  }
  return mejor >= 0.8 * frase.length;
}

function frasesDe(dom: string) {
  const vistas = new Set<string>();
  for (const linea of dom.split(/\n+/)) {
    for (const trozo of linea.split(/(?<=[.!?…:;])\s+/)) {
      const n = normalizar(trozo);
      if (n.length >= 40) vistas.add(n);
    }
  }
  return [...vistas];
}

function compararTexto(dom: string, pdf: string) {
  const palabrasDom = normalizar(dom).split(" ").filter(Boolean);
  const palabrasPdf = normalizar(pdf).split(" ").filter(Boolean);
  const cuentaPdf = contar(palabrasPdf);
  let presentes = 0;
  for (const p of palabrasDom) {
    const n = cuentaPdf.get(p) || 0;
    if (n > 0) {
      presentes++;
      cuentaPdf.set(p, n - 1);
    }
  }
  // Frases del DOM que no aparecen en el PDF.
  const pdfNorm = normalizar(pdf);
  const indice = indicePalabras(palabrasPdf);
  const frases = frasesDe(dom);
  const faltan = frases.filter((f) => !frasePresente(f.split(" "), pdfNorm, indice));
  return {
    palabrasDom: palabrasDom.length,
    palabrasPdf: palabrasPdf.length,
    palabrasPresentes: presentes,
    porcentaje: palabrasDom.length ? Math.round(1000 * presentes / palabrasDom.length) / 10 : 0,
    frasesDom: frases.length,
    frasesFaltan: faltan.length,
    frasesLargasQueFaltan: faltan
      .sort((a, b) => b.length - a.length)
      .slice(0, 15)
      .map((l) => l.slice(0, 160)),
  };
}

// --- Hojas casi en blanco ---------------------------------------------------

function leerPgm(datos: Uint8Array) {
  let i = 0;
  const tokens: string[] = [];
  while (tokens.length < 4) {
    while (i < datos.length && /\s/.test(String.fromCharCode(datos[i]))) i++;
    if (datos[i] === 35) { // '#'
      while (i < datos.length && datos[i] !== 10) i++;
      continue;
    }
    let t = "";
    while (i < datos.length && !/\s/.test(String.fromCharCode(datos[i]))) {
      t += String.fromCharCode(datos[i]);
      i++;
    }
    tokens.push(t);
  }
  i++; // un byte de espacio tras maxval
  const ancho = Number(tokens[1]), alto = Number(tokens[2]);
  const pixeles = datos.subarray(i, i + ancho * alto);
  let noBlancos = 0;
  for (const v of pixeles) if (v < 245) noBlancos++;
  return { ancho, alto, noBlanco: pixeles.length ? noBlancos / pixeles.length : 0 };
}

async function hojasEnBlanco(pdf: string, etiqueta: string) {
  const dir = BASE + "tmp";
  const prefijoNombre = etiqueta + "-";
  const esHoja = (nombre: string) => nombre.startsWith(prefijoNombre) && nombre.endsWith(".pgm");
  for await (const e of Deno.readDir(dir)) {
    if (e.isFile && esHoja(e.name)) await Deno.remove(dir + "/" + e.name).catch(() => {});
  }
  const r = await correr("pdftoppm", ["-r", "30", "-gray", pdf, dir + "/" + etiqueta]);
  if (!r.ok) return { error: (r.error || "pdftoppm falló").slice(0, 200), total: 0, casiVacias: [] as number[] };
  const archivos: { pagina: number; ruta: string }[] = [];
  for await (const e of Deno.readDir(dir)) {
    if (!e.isFile || !esHoja(e.name)) continue;
    const pagina = Number(e.name.slice(prefijoNombre.length, -4));
    if (Number.isFinite(pagina)) archivos.push({ pagina, ruta: dir + "/" + e.name });
  }
  archivos.sort((a, b) => a.pagina - b.pagina);
  const hojas: { pagina: number; noBlanco: number }[] = [];
  for (const { pagina, ruta } of archivos) {
    let datos: Uint8Array;
    try { datos = await Deno.readFile(ruta); } catch { break; }
    const { noBlanco } = leerPgm(datos);
    hojas.push({ pagina, noBlanco: Math.round(noBlanco * 1000) / 10 });
    await Deno.remove(ruta).catch(() => {});
  }
  return {
    total: hojas.length,
    casiVacias: hojas.filter((h) => h.noBlanco < 0.5).map((h) => h.pagina),
    porHoja: hojas.map((h) => h.noBlanco),
  };
}

async function contarHojas(pdf: string) {
  const r = await correr("pdfinfo", [pdf]);
  if (!r.ok) return null;
  const m = r.salida.match(/^Pages:\s+(\d+)/m);
  return m ? Number(m[1]) : null;
}

async function contarImagenesPdf(pdf: string) {
  const r = await correr("pdfimages", ["-list", pdf]);
  if (!r.ok) return { error: (r.error || "pdfimages falló").slice(0, 200) };
  let imagenes = 0, mascaras = 0;
  for (const linea of r.salida.split("\n").slice(2)) {
    const campos = linea.trim().split(/\s+/);
    if (campos.length < 3) continue;
    if (campos[1] === "image") imagenes++;
    else if (campos[1] === "smask") mascaras++;
  }
  return { imagenes, mascaras };
}

// --- Una corrida ------------------------------------------------------------

type Corrida = Record<string, unknown>;

async function correrUna(entrada: Url, modo: "hojas" | "larga") {
  const etiqueta = `${entrada.n}-${modo}`;
  const pdf = SALIDA + etiqueta + ".pdf";
  const perfil = PERFILES + etiqueta;
  const inicio = Date.now();
  const t: Corrida = { modo, url: entrada.url, nota: entrada.nota, ms: 0 };
  type Navegador = Awaited<ReturnType<typeof puppeteer.launch>>;
  const estado: { navegador: Navegador | null } = { navegador: null };
  let cancelado = false;

  const tarea = (async () => {
    await Deno.mkdir(perfil, { recursive: true });
    const browser = await puppeteer.launch({
      executablePath: CHROME,
      headless: true,
      args: ["--user-data-dir=" + perfil],
    });
    estado.navegador = browser;
    const page = await browser.newPage();
    let solicitudes = 0;
    let textoDom = "";
    const bloqueadas: string[] = [];
    const fallidas: string[] = [];
    const respuestasMalas: string[] = [];
    page.on("requestfailed", (r) => {
      if (fallidas.length < 12) fallidas.push(r.url().slice(0, 140));
    });
    page.on("response", (r) => {
      if (r.status() >= 400 && respuestasMalas.length < 12) respuestasMalas.push(r.status() + " " + r.url().slice(0, 140));
    });

    const opciones = {
      format: "Letter",
      landscape: false,
      printBackground: true,
      margin: { top: "0.75in", right: "0.75in", bottom: "0.75in", left: "0.75in" },
    };
    // urlPublica simplificada: solo http/https (sin DNS, es local).
    const urlPublica = (texto: string) => {
      const u = new URL(texto);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("protocolo");
      return u;
    };

    let res: {
      pdf: Uint8Array | string; escala: number; anchoUtil: number; anchoReal: number; alto?: number;
    };
    try {
      res = await renderizarPagina({
        page, browser, url: entrada.url, html: undefined, diseno: modo, opciones, urlPublica,
        alSolicitud: ({ url, permitida }: { url: string; permitida: boolean }) => {
          solicitudes++;
          if (!permitida && bloqueadas.length < 10) bloqueadas.push(url);
        },
        alListo: async ({ page: p, anchoUtil, fijos }: {
          page: typeof page; anchoUtil: number; fijos: Record<string, number>;
        }) => {
          t.fijos = fijos;
          const dom = await p.evaluate(medirDom, anchoUtil);
          t.titulo = dom.titulo;
          t.dom = {
            imagenes: dom.imagenes,
            anchos: dom.anchos,
            desbordes: dom.desbordes,
            pistas: dom.pistas,
            medidas: dom.medidas,
          };
          textoDom = dom.texto;
          t.textoDom = dom.texto;
        },
      });
    } catch (e) {
      const err = e as Error;
      t.error = (err.name === "TimeoutError" ? "Tiempo de carga (20 s): " : "") + (err.message || String(e)).slice(0, 300);
      throw e;
    }
    await Deno.writeFile(pdf, typeof res.pdf === "string" ? new TextEncoder().encode(res.pdf) : res.pdf);
    t.escala = res.escala;
    t.anchoUtil = res.anchoUtil;
    t.anchoReal = res.anchoReal;
    if (modo === "larga") t.altoLarga = res.alto;

    // Medición nueva: elementos con texto cuyo borde derecho rebasa el área
    // imprimible en px CSS: ancho útil / escala aplicada.
    const anchoMedida = Math.round(res.anchoUtil);
    const anchoActual = await page.evaluate(() => innerWidth);
    if (anchoActual !== anchoMedida) {
      await page.setViewport({ width: anchoMedida, height: 900 });
      await dormir(300);
    }
    const limite = res.anchoUtil / (res.escala || 1);
    t.cortadoDerecha = await page.evaluate(medirCortado, limite);

    // ¿Chrome reescala al imprimir? Comprobación de emulateMediaType("print").
    await page.emulateMediaType("print");
    t.medidasImpresion = await page.evaluate(() => ({
      innerWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    await page.emulateMediaType("screen");

    t.solicitudes = solicitudes;
    t.bloqueadas = bloqueadas;
    t.fallidas = fallidas;
    t.respuestasMalas = respuestasMalas;
    return textoDom;
  })();

  const reloj = setTimeout(() => {
    cancelado = true;
    estado.navegador?.close().catch(() => {});
  }, LIMITE_MS);

  try {
    const textoDom = await Promise.race([
      tarea,
      new Promise<never>((_, rechazar) =>
        setTimeout(() => rechazar(new Error("tiempo máximo de 60 s")), LIMITE_MS + 2000)
      ),
    ]);
    // Comparación con el PDF.
    const txt = await correr("pdftotext", ["-layout", pdf, "-"]);
    if (!txt.ok) throw new Error("pdftotext falló: " + txt.error.slice(0, 150));
    t.texto = compararTexto(textoDom, txt.salida);
    t.imagenesPdf = await contarImagenesPdf(pdf);
    t.hojas = await hojasEnBlanco(pdf, etiqueta);
    t.hojasPdf = await contarHojas(pdf);
    if (modo === "larga") t.hojasLarga = t.hojasPdf;
  } catch (e) {
    t.error = String((e as Error).message || e).slice(0, 300);
    if (cancelado) t.error = "Tiempo máximo de 60 s";
  } finally {
    clearTimeout(reloj);
    await estado.navegador?.close().catch(() => {});
    await Deno.remove(perfil, { recursive: true }).catch(() => {});
    t.ms = Date.now() - inicio;
  }
  return t;
}

// --- Principal --------------------------------------------------------------

const filtro = Deno.args.map(Number).filter((n) => n > 0);
const lista = filtro.length ? URLS.filter((u) => filtro.includes(u.n)) : URLS;

await Deno.mkdir(SALIDA, { recursive: true });
await Deno.mkdir(PERFILES, { recursive: true });
await Deno.mkdir(BASE + "tmp/", { recursive: true });

const resultado: Record<string, unknown> = {
  generado: new Date().toISOString(),
  chrome: CHROME,
  nota: "Reproduce servidor/src/html.js con puppeteer-core; sin DNS y sin Cloudflare.",
  corridas: [] as Corrida[],
};

// Dos a la vez: no tarda una hora y la medición no cambia.
const CUPO = 2;
const pendientes: { entrada: Url; modo: "hojas" | "larga" }[] = [];
for (const entrada of lista) {
  for (const modo of ["hojas", "larga"] as const) pendientes.push({ entrada, modo });
}
aviso(`${pendientes.length} corridas de hasta ${LIMITE_MS / 1000} s`);

async function trabajador() {
  while (pendientes.length) {
    const { entrada, modo } = pendientes.shift()!;
    aviso(`empieza ${entrada.n}-${modo} ${entrada.url}`);
    const r = await correrUna(entrada, modo);
    (resultado.corridas as Corrida[]).push(r);
    const texto = r.texto as { porcentaje: number } | undefined;
    aviso(`termina ${entrada.n}-${modo}: ${r.error ? "ERROR " + r.error : texto!.porcentaje + " % palabras"}`);
    await Deno.writeTextFile(BASE + "resultado.json", JSON.stringify(resultado, null, 1));
  }
}
await Promise.all(Array.from({ length: CUPO }, trabajador));

(resultado.corridas as Corrida[]).sort((a, b) =>
  (a.url as string).localeCompare(b.url as string) || (a.modo as string).localeCompare(b.modo as string)
);
await Deno.writeTextFile(BASE + "resultado.json", JSON.stringify(resultado, null, 1));
aviso("listo: .prueba-html/resultado.json");
