// SPDX-License-Identifier: AGPL-3.0-or-later
// Servidor propio de «HTML a PDF» (página web por URL) para un Space de Hugging Face.
// Usa el mismo código de página que el Worker (../src/html-pagina.js) con Chromium local.
import puppeteer from "puppeteer-core";
import ipaddr from "ipaddr.js";
import { error, json, leerJson, respuestaError } from "../src/comun.js";
import { renderizarPagina } from "../src/html-pagina.js";
import { esIpPublica, urlPublica } from "../src/url-publica.js";

const PUERTO = Number(Deno.env.get("PORT") || 7860);
const CHROME = Deno.env.get("CHROME") || "/usr/bin/chromium";
const ORIGENES = new Set((Deno.env.get("ORIGENES") || "https://convertidor.abner8963.workers.dev,https://abner8963-cmyk.github.io,http://localhost:8799,http://127.0.0.1:8799").split(","));
const papel = { carta: { format: "Letter" }, a4: { format: "A4" }, oficio: { width: "216mm", height: "340mm" } };
const margenes = { normal: "0.75in", chico: "0.35in", ninguno: "0in" };

// Límites: por IP 6 por minuto y 60 por día; en total 1,500 por día; 2 a la vez y 4 en fila.
const LIMITES = { minuto: 6, dia: 60, total: 1500, aLaVez: 2, enFila: 4 };
const cuentas = new Map();
let dia = "", totalDia = 0, activos = 0;
const fila = [];

function contar(ip) {
  const hoy = new Date().toISOString().slice(0, 10), ahora = Date.now();
  if (hoy !== dia) { dia = hoy; totalDia = 0; cuentas.clear(); }
  const c = cuentas.get(ip) || { dia: 0, recientes: [] };
  c.recientes = c.recientes.filter((t) => ahora - t < 60_000);
  if (c.recientes.length >= LIMITES.minuto) error(429, "Hiciste muchas conversiones seguidas. Espera un minuto.");
  if (c.dia >= LIMITES.dia || totalDia >= LIMITES.total) error(429, "Se acabó el servicio de hoy. Intenta mañana.");
  c.recientes.push(ahora); c.dia++; totalDia++;
  cuentas.set(ip, c);
}

async function turno() {
  if (activos < LIMITES.aLaVez) { activos++; return; }
  if (fila.length >= LIMITES.enFila) error(429, "El convertidor está ocupado. Espera un minuto e intenta otra vez.");
  await new Promise((listo) => fila.push(listo));
}
function soltar() {
  const siguiente = fila.shift();
  if (siguiente) siguiente(); else activos--;
}

// Revisa también a qué IP resuelve el nombre, para no abrir servicios internos.
const dnsVisto = new Map();
async function urlPublicaConDns(texto) {
  const url = urlPublica(texto);
  const host = url.hostname.replace(/^\[|\]$|\.$/g, "");
  if (ipaddr.isValid(host)) return url;
  let ok = dnsVisto.get(host);
  if (ok === undefined || ok.vence < Date.now()) {
    const ips = (await Promise.all(["A", "AAAA"].map((t) => Deno.resolveDns(host, t).catch(() => [])))).flat();
    ok = { publica: ips.length > 0 && ips.every(esIpPublica), vence: Date.now() + 60_000 };
    dnsVisto.set(host, ok);
  }
  if (!ok.publica) error(400, "La dirección debe apuntar a un sitio público.");
  return url;
}

let navegador;
async function abrirNavegador() {
  if (navegador?.connected) return navegador;
  navegador = await puppeteer.launch({
    executablePath: CHROME, headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-first-run", "--hide-scrollbars"],
  });
  return navegador;
}

async function convertir(req) {
  const { url, diseno = "hojas", tamano = "carta", horizontal = false, margen = "normal", fondo = false } = await leerJson(req, 20_000);
  if (typeof url !== "string" || url.length > 4096 || (diseno !== "hojas" && diseno !== "larga")
      || !Object.hasOwn(papel, tamano) || !Object.hasOwn(margenes, margen)
      || typeof horizontal !== "boolean" || typeof fondo !== "boolean") error(400, "Envía una dirección y elige opciones válidas.");
  const destino = await urlPublicaConDns(url);
  const m = margenes[margen];
  const opciones = { ...papel[tamano], landscape: horizontal, printBackground: fondo, margin: { top: m, right: m, bottom: m, left: m } };
  await turno();
  let contexto;
  try {
    contexto = await (await abrirNavegador()).createBrowserContext();
    const page = await contexto.newPage();
    const trabajo = renderizarPagina({ page, browser: navegador, url: destino, diseno, opciones, urlPublica: urlPublicaConDns });
    let reloj;
    const limite = new Promise((_, mal) => { reloj = setTimeout(() => mal(Object.assign(new Error("tiempo"), { status: 504 })), 90_000); });
    try {
      const { pdf } = await Promise.race([trabajo, limite]);
      return pdf;
    } finally { clearTimeout(reloj); }
  } catch (e) {
    if (e.status === 504) error(504, "La página tardó demasiado. Intenta otra vez o imprímela desde tu navegador.");
    if (e.status) throw e;
    console.error("html-a-pdf:", e?.name, e?.message);
    error(502, "No se pudo generar el PDF. Intenta otra vez.");
  } finally {
    await contexto?.close().catch(() => {});
    soltar();
  }
}

function cors(req, resp) {
  const origen = req.headers.get("Origin");
  if (origen && ORIGENES.has(origen)) {
    resp.headers.set("Access-Control-Allow-Origin", origen);
    resp.headers.set("Vary", "Origin");
    resp.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    resp.headers.set("Access-Control-Allow-Headers", "Content-Type");
    resp.headers.set("Access-Control-Max-Age", "86400");
  }
  resp.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  return resp;
}

Deno.serve({ port: PUERTO, hostname: "0.0.0.0" }, async (req, info) => {
  const { pathname } = new URL(req.url);
  try {
    if (req.method === "OPTIONS") return cors(req, new Response(null, { status: 204 }));
    if (req.method === "GET" && (pathname === "/" || pathname === "/salud")) {
      return cors(req, new Response("Navaja PDF: servidor de HTML a PDF. Código: https://github.com/abner8963-cmyk/convertidor (AGPL-3.0-or-later)\n",
        { headers: { "Content-Type": "text/plain; charset=utf-8" } }));
    }
    if (req.method === "POST" && pathname === "/api/html-a-pdf") {
      const origen = req.headers.get("Origin");
      if (!origen || !ORIGENES.has(origen)) error(403, "Origen no permitido.");
      const ip = (req.headers.get("X-Forwarded-For") || "").split(",")[0].trim() || info.remoteAddr.hostname;
      contar(ip);
      const pdf = await convertir(req);
      return cors(req, new Response(pdf, { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } }));
    }
    error(404, "No existe.");
  } catch (e) {
    return cors(req, respuestaError(e));
  }
});
