// SPDX-License-Identifier: AGPL-3.0-or-later
// Todo lo que corre sobre la página de puppeteer para «HTML a PDF».
// Sin imports de paquetes: recibe la página y el navegador ya abiertos.
import { error } from "./comun.js";

const TAMANOS_PULGADAS = {
  letter: [8.5, 11],
  legal: [8.5, 14],
  tabloid: [11, 17],
  ledger: [17, 11],
  a3: [297 / 25.4, 420 / 25.4],
  a4: [210 / 25.4, 297 / 25.4],
  a5: [148 / 25.4, 210 / 25.4],
};

// Ayudas para el modo «hojas»: texto que no se sale, bloques que no se parten y
// medios que caben en el ancho útil. Los iconos pequeños se protegen en JS.
const PROPS_VIEWPORT = [
  "height", "minHeight", "maxHeight", "paddingTop", "paddingBottom",
  "marginTop", "marginBottom", "top", "bottom", "fontSize", "lineHeight",
];

// En modo «larga» la hoja mide lo que mide el documento; Chrome resuelve las
// unidades vh contra el alto de esa hoja, así que un elemento con height/min-height
// en vh crece y empuja el final a una segunda hoja. Congelamos esas medidas al
// tamaño de pantalla (1280×900) antes de medir.
async function congelarAltoViewport(page) {
  await page.setViewport({ width: 1280, height: 900 }).catch(() => {});
  const antes = await page.evaluate((props) => {
    const els = document.querySelectorAll("body *");
    const salida = [];
    for (let i = 0; i < els.length && i < 15000; i++) {
      const s = getComputedStyle(els[i]);
      salida.push(props.map((p) => s[p]));
    }
    return salida;
  }, PROPS_VIEWPORT).catch(() => null);
  if (!antes) return;
  await page.setViewport({ width: 1280, height: 1000 }).catch(() => {});
  await page.evaluate(({ antes, props }) => {
    const els = document.querySelectorAll("body *");
    const cambiados = [];
    for (let i = 0; i < els.length && i < antes.length; i++) {
      const s = getComputedStyle(els[i]);
      const dif = {};
      for (let j = 0; j < props.length; j++) {
        const ahora = s[props[j]];
        if (ahora !== antes[i][j]) dif[props[j]] = antes[i][j];
      }
      if (Object.keys(dif).length) cambiados.push({ el: els[i], dif });
    }
    // Solo los más internos: los padres cambian porque cambió su contenido.
    const hojas = cambiados.filter((c) => !cambiados.some((o) => o !== c && c.el.contains(o.el)));
    for (const { el, dif } of hojas) {
      for (const [prop, valor] of Object.entries(dif)) {
        if (!valor || valor === "auto" || valor === "none") continue;
        el.style.setProperty(prop.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase()), valor, "important");
      }
    }
  }, { antes, props: PROPS_VIEWPORT }).catch(() => {});
  await page.setViewport({ width: 1280, height: 900 }).catch(() => {});
}

const CSS_HOJAS = `
pre, code {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere !important;
}
img, svg, video, canvas, figure, tr {
  break-inside: avoid !important;
  page-break-inside: avoid !important;
}
img {
  max-width: 100%;
  height: auto;
}
`;

function aPulgadas(valor) {
  if (valor == null) return 0;
  if (typeof valor === "number") return valor;
  const m = String(valor).trim().match(/^(-?[\d.]+)([a-z]*)$/i);
  if (!m) return 0;
  const n = Number(m[1]);
  switch (m[2].toLowerCase()) {
    case "in": return n;
    case "cm": return n / 2.54;
    case "mm": return n / 25.4;
    case "pt": return n / 72;
    case "pc": return n / 6;
    case "px": return n / 96;
    default: return n;
  }
}

// Ancho útil para imprimir, en px CSS (96 ppp): ancho de hoja menos márgenes.
export function anchoUtilPx(opciones = {}) {
  let ancho, alto;
  if (opciones.width != null || opciones.height != null) {
    ancho = aPulgadas(opciones.width);
    alto = aPulgadas(opciones.height);
  }
  if (!ancho || !alto) {
    const clave = String(opciones.format || "Letter").toLowerCase();
    const tamano = TAMANOS_PULGADAS[clave] || TAMANOS_PULGADAS.letter;
    ancho = tamano[0];
    alto = tamano[1];
  }
  if (opciones.landscape) [ancho, alto] = [alto, ancho];
  const m = opciones.margin;
  let izquierda = 0, derecha = 0;
  if (typeof m === "object" && m !== null) {
    izquierda = aPulgadas(m.left ?? 0);
    derecha = aPulgadas(m.right ?? 0);
  } else if (m != null) {
    izquierda = derecha = aPulgadas(m);
  }
  return (ancho - izquierda - derecha) * 96;
}

export async function renderizarPagina({
  page, browser, url, html, diseno = "hojas", opciones = {},
  urlPublica, alSolicitud, alListo,
}) {
  const destinoUrl = url ? (typeof url === "string" ? new URL(url) : url) : null;
  const anchoUtil = anchoUtilPx(opciones);
  await page.setJavaScriptEnabled(Boolean(destinoUrl));
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  const csp = "script-src 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'";
  // El navegador aislado de Cloudflare carga la página directamente (así funcionan
  // las páginas con JavaScript sin gastar subsolicitudes del Worker). Solo dejamos
  // pasar http/https hacia nombres o IP públicos, y data:/blob:; lo demás se corta.
  let solicitudes = 0;
  page.on("request", async (r) => {
    const destino = r.url();
    if (/^(data|blob):/i.test(destino)) return r.continue().catch(() => {});
    if (!destinoUrl || ++solicitudes > 400) {
      alSolicitud?.({ url: destino, permitida: false });
      return r.abort().catch(() => {});
    }
    try {
      await urlPublica(destino);
    } catch {
      alSolicitud?.({ url: destino, permitida: false });
      return r.abort().catch(() => {});
    }
    alSolicitud?.({ url: destino, permitida: true });
    return r.continue().catch(() => {});
  });
  let fijos = { quitados: 0, alInicio: 0, sticky: 0 };
  try {
    if (destinoUrl) {
      await page.setUserAgent((await browser.userAgent()).replace("HeadlessChrome", "Chrome"));
      await page.emulateMediaType("screen");
      await page.setViewport({ width: 1280, height: 900 });
      await page.setExtraHTTPHeaders({ "Accept-Language": "es-MX,es;q=0.9,en;q=0.8" });
      const resp = await page.goto(destinoUrl.href, { waitUntil: "networkidle2", timeout: 20_000 });
      if (resp && !resp.ok()) error(422, "La página no se pudo abrir (respondió " + resp.status() + "). Revisa la dirección.");
      const tipo = resp?.headers()["content-type"] || "";
      if (tipo && !/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(tipo)) error(422, "Esa dirección no devuelve una página HTML.");
      // Bajar la página poco a poco para que carguen las imágenes diferidas.
      await page.evaluate(async () => {
        const fin = Date.now() + 4000;
        for (let y = 0; y < document.body.scrollHeight && Date.now() < fin; y += innerHeight) {
          scrollTo(0, y);
          await new Promise((listo) => setTimeout(listo, 150));
        }
        scrollTo(0, 0);
      }).catch(() => {});
      await page.waitForNetworkIdle({ idleTime: 500, timeout: 4000 }).catch(() => {});
    } else {
      if (diseno === "larga") {
        await page.setViewport({ width: 1280, height: 900 });
        await page.emulateMediaType("screen");
      }
      await page.setContent('<meta http-equiv="Content-Security-Policy" content="default-src data: blob:; style-src \'unsafe-inline\' data:; ' + csp + '">' + html,
        { waitUntil: "networkidle0", timeout: 20_000 });
    }
    if (destinoUrl || diseno === "larga") {
      // Barras fijas (position: fixed/sticky) se repiten en cada hoja del PDF y tapan
      // el texto: las de arriba quedan solo al inicio; las flotantes (chat, cookies) se quitan.
      fijos = await page.evaluate(() => {
        let quitados = 0, alInicio = 0, sticky = 0;
        for (const el of document.querySelectorAll("body *")) {
          const estilo = getComputedStyle(el);
          if (estilo.position === "sticky") {
            el.style.setProperty("position", "static", "important");
            sticky++;
          } else if (estilo.position === "fixed") {
            const caja = el.getBoundingClientRect();
            if (caja.top < 200 && caja.height < innerHeight * 0.5) {
              el.style.setProperty("position", "absolute", "important");
              alInicio++;
            } else {
              el.style.setProperty("display", "none", "important");
              quitados++;
            }
          }
        }
        return { quitados, alInicio, sticky };
      }).catch(() => ({ quitados: 0, alInicio: 0, sticky: 0 }));
    }
  } catch (e) {
    console.error("html-a-pdf carga:", e?.name, e?.message);
    if (e.status) throw e;
    if (e.name === "TimeoutError") error(504, "La página tardó más de 20 segundos en cargar.");
    error(422, "No pudimos abrir la página para convertirla.");
  }

  await alListo?.({ page, anchoUtil, fijos, destinoUrl });

  if (diseno === "larga") {
    await page.addStyleTag({ content: "html,body{height:auto!important}" });
    await page.evaluate(async () => {
      try { await document.fonts?.ready; } catch { /* sin fuentes */ }
    }).catch(() => {});
    await congelarAltoViewport(page);
    const alto = await page.evaluate(async () => {
      try { await document.fonts?.ready; } catch { /* sin fuentes */ }
      let max = Math.max(
        document.documentElement.scrollHeight,
        document.documentElement.offsetHeight,
        document.body?.scrollHeight || 0,
        document.body?.offsetHeight || 0,
      );
      const desplazamiento = window.scrollY || 0;
      for (const el of document.querySelectorAll("html, body, body *")) {
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        const abajo = r.bottom + desplazamiento;
        if (abajo > max) max = abajo;
      }
      return Math.ceil(max);
    });
    const altura = Math.min(alto + 2, 19000);
    const pdf = await page.pdf({
      width: "1280px", height: altura + "px",
      margin: 0, printBackground: opciones.printBackground, timeout: 8000,
    });
    return { pdf, escala: 1, anchoUtil: 1280, anchoReal: 1280, alto, altura };
  }

  // Modo «hojas»: acomodar al ancho útil real de impresión (px CSS a 96 ppp).
  await page.setViewport({ width: Math.max(1, Math.round(anchoUtil)), height: 900 }).catch(() => {});
  // Guardar el tamaño de iconos pequeños antes de aplicar el CSS de imágenes.
  await page.evaluate(() => {
    for (const img of document.querySelectorAll("img")) {
      const r = img.getBoundingClientRect();
      img.__navajaIcono = r.width > 0 && r.width <= 48 && r.height > 0 && r.height <= 48
        ? { ancho: r.width, alto: r.height } : null;
    }
  }).catch(() => {});
  await page.addStyleTag({ content: CSS_HOJAS }).catch(() => {});
  await page.evaluate(() => {
    for (const img of document.querySelectorAll("img")) {
      const icono = img.__navajaIcono;
      if (!icono) continue;
      img.style.setProperty("max-width", "none", "important");
      img.style.setProperty("height", icono.alto + "px", "important");
    }
    // Tablas y código dentro de cajas con barra horizontal: mostrar todo para que
    // la medición y el PDF los incluyan (y la escala los ajuste). Los carruseles
    // (overflow hidden, o cajas sin tabla ni código) se dejan como están: abrirlos
    // obligaba a encoger toda la página a la mitad.
    for (const el of document.querySelectorAll("body *")) {
      const s = getComputedStyle(el);
      if ((s.overflowX === "auto" || s.overflowX === "scroll")
          && el.scrollWidth > el.clientWidth + 1 && el.querySelector("table, pre")) {
        el.style.setProperty("overflow", "visible", "important");
      }
    }
  }).catch(() => {});
  await page.evaluate(async () => {
    try { await document.fonts?.ready; } catch { /* sin fuentes */ }
  }).catch(() => {});

  const medida = await page.evaluate(() => {
    // Solo cuentan tablas y bloques de código: son lo que de verdad se corta.
    // Menús, carruseles y adornos fuera de la hoja no deben encoger la página.
    let maxDerecha = 0;
    for (const el of document.querySelectorAll("table, pre")) {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || s.visibility === "collapse") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.left < -1) continue;
      // Si un ancestro recorta (carrusel, pestaña oculta), no se mide.
      let recortado = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const sp = getComputedStyle(p);
        if (sp.overflowX === "hidden" || sp.overflowX === "clip") { recortado = true; break; }
      }
      if (!recortado && r.right > maxDerecha) maxDerecha = r.right;
    }
    return { maxDerecha, anchoReal: maxDerecha };
  }).catch(() => ({ maxDerecha: 0, anchoReal: anchoUtil }));
  const anchoReal = Math.max(medida.anchoReal, anchoUtil);
  const escala = anchoReal > anchoUtil + 1 ? Math.max(0.5, anchoUtil / anchoReal) : 1;
  const pdf = await page.pdf({
    ...opciones,
    ...(escala < 1 ? { scale: escala } : {}),
    timeout: 8000,
  });
  return { pdf, escala, anchoUtil, anchoReal, medida, fijos };
}
