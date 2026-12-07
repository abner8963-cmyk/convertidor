import { CACHE_TRADUCIR, modelos } from "./modelos.mjs";

export function rutaBergamot(de, a) {
  if (de === a) return [];
  const directo = de + "-" + a;
  if (Object.hasOwn(modelos, directo)) return [directo];
  const pivote = [de + "-en", "en-" + a];
  return pivote.every((par) => Object.hasOwn(modelos, par)) ? pivote : null;
}

const palabras = Object.fromEntries(Object.entries({
  es: "el la los las un una de del al en que y por para con es son como esta hay se español también mañana",
  en: "the and of to is are it in this that with for from on be have by was we you as will english",
  pt: "o os as uma um do da dos das em no na nos nas que não com para pelo pela são você também português informação",
  fr: "le la les un une des du de au aux et est sont dans avec pour que qui ce cette sur sous chez leur vous français",
  de: "der die das den dem des ein eine einer und ist sind mit für auf nicht sich von wir deutsch",
  it: "il lo gli le la un una uno e è del della che non sono nel nella sul sulla con per questo italiano",
}).map(([idioma, lista]) => [idioma, new Set(lista.split(" "))]));

export function detectarPorPalabras(texto) {
  const cuentas = Object.keys(palabras).map((idioma) => ({ idioma, puntos: 0 }));
  for (const palabra of texto.toLowerCase().match(/\p{L}+/gu) || []) {
    const coinciden = cuentas.filter(({ idioma }) => palabras[idioma].has(palabra));
    for (const cuenta of coinciden) cuenta.puntos += 1 / coinciden.length;
  }
  cuentas.sort((a, b) => b.puntos - a.puntos);
  return cuentas[0].puntos >= 1 && cuentas[0].puntos > cuentas[1].puntos ? cuentas[0].idioma : null;
}

const urlModelo = ({ ruta }) => new URL(ruta, import.meta.url).href;

export async function descargarAdjunto(archivo, signal, avance = () => {}) {
  const respuesta = await fetch(urlModelo(archivo), { mode: "same-origin", signal });
  if (!respuesta.ok || !respuesta.body) throw new Error("No se pudo descargar el modelo de Firefox.");
  let recibidos = 0;
  const flujo = respuesta.body.pipeThrough(new TransformStream({
    transform(trozo, salida) {
      recibidos += trozo.byteLength;
      if (recibidos > archivo.bytes) throw new Error("El tamaño del modelo no coincide con el registro.");
      avance(recibidos);
      salida.enqueue(trozo);
    },
  }), { signal });
  const buffer = await new Response(flujo).arrayBuffer();
  await verificarAdjunto(archivo, buffer);
  signal?.throwIfAborted();
  return buffer;
}

export async function verificarAdjunto(archivo, buffer) {
  if (buffer.byteLength !== archivo.bytes) throw new Error("El tamaño del modelo no coincide con el registro.");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  const sha256 = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  if (sha256 !== archivo.sha256) throw new Error("No se pudo verificar el modelo de Firefox.");
}

export function descomprimirAdjunto(respuesta, signal) {
  const flujo = respuesta.body.pipeThrough(new DecompressionStream("gzip"), { signal });
  return new Response(flujo).arrayBuffer();
}

export async function prepararModelos(pares, signal, confirmar, avance) {
  const cache = await globalThis.caches?.open(CACHE_TRADUCIR).catch(() => null);
  const pendientes = new Map();
  for (const par of pares) {
    for (const archivo of Object.values(modelos[par].archivos)) {
      if (!pendientes.has(archivo)) pendientes.set(archivo, await cache?.match(urlModelo(archivo)));
    }
  }
  const bytes = Array.from(pendientes, ([archivo, guardado]) => guardado ? 0 : archivo.bytes)
    .reduce((total, peso) => total + peso, 0);
  signal.throwIfAborted();
  if (bytes && !await confirmar(bytes)) return null;
  let descargados = 0;
  const resultado = [];
  for (const par of pares) {
    const archivos = {};
    for (const [tipo, archivo] of Object.entries(modelos[par].archivos)) {
      signal.throwIfAborted();
      const guardado = pendientes.get(archivo);
      if (guardado) {
        archivos[tipo] = await descomprimirAdjunto(guardado, signal);
        continue;
      }
      avance(descargados, bytes);
      const comprimido = await descargarAdjunto(archivo, signal, (n) => avance(descargados + n, bytes));
      descargados += archivo.bytes;
      archivos[tipo] = await descomprimirAdjunto(new Response(comprimido), signal);
      await cache?.put(urlModelo(archivo), new Response(comprimido)).catch(() => {});
    }
    resultado.push({ par, archivos });
  }
  signal.throwIfAborted();
  return resultado;
}

export async function traducirEnWorker(datos, textos, signal, avance = () => {}) {
  signal.throwIfAborted();
  const worker = new Worker(new URL("../lib/bergamot/worker.mjs", import.meta.url), { type: "module" });
  const cancelar = Promise.withResolvers();
  const abortar = () => cancelar.reject(signal.reason);
  signal.addEventListener("abort", abortar, { once: true });
  const traducciones = [];
  try {
    const trabajo = new Promise((resolver, rechazar) => {
      worker.onmessage = ({ data }) => {
        if (data.error) rechazar(new Error(data.error));
        else if (data.listo) resolver(traducciones);
        else if (data.lote) traducciones.push(...data.lote);
        else avance(data.hechas, textos.length);
      };
      worker.onerror = (e) => { e.preventDefault(); rechazar(new Error(e.message || "No se pudo iniciar Bergamot.")); };
      worker.onmessageerror = () => rechazar(new Error("No se pudo leer la respuesta de Bergamot."));
      worker.postMessage({ modelos: datos, textos }, datos.flatMap(({ archivos }) => Object.values(archivos)));
    });
    return await Promise.race([trabajo, cancelar.promise]);
  } finally {
    signal.removeEventListener("abort", abortar);
    worker.terminate();
  }
}
