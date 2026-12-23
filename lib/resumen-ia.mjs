// El contexto de 4096 tokens también debe dejar sitio para la plantilla y la respuesta.
const maximoParte = 8500;
const url = "https://huggingface.co/unsloth/gemma-3-1b-it-GGUF/resolve/main/gemma-3-1b-it-Q4_K_M.gguf";
const pesoMB = 806;

const instrucciones = {
  es: (n) => `Resume el texto en español en ${n} puntos clave en Markdown. Escribe una frase breve por punto. Prioriza decisiones, cifras globales y resultados. No inventes datos. Devuelve solo la lista.`,
  en: (n) => `Summarize the text in English in ${n} key points in Markdown. Use one short sentence per point. Prioritize decisions, overall figures and results. Do not invent facts. Return only the list.`,
  pt: (n) => `Resuma o texto em português em ${n} pontos principais em Markdown. Use uma frase curta por ponto. Priorize decisões, números gerais e resultados. Não invente dados. Retorne apenas a lista.`,
  fr: (n) => `Résume le texte en français en ${n} points clés en Markdown. Écris une phrase courte par point. Privilégie les décisions, les chiffres globaux et les résultats. N'invente rien. Renvoie uniquement la liste.`,
  de: (n) => `Fasse den Text auf Deutsch in ${n} Stichpunkten in Markdown zusammen. Schreibe einen kurzen Satz pro Punkt. Priorisiere Entscheidungen, Gesamtzahlen und Ergebnisse. Erfinde nichts. Gib nur die Liste aus.`,
  it: (n) => `Riassumi il testo in italiano in ${n} punti chiave in Markdown. Scrivi una frase breve per punto. Dai priorità a decisioni, dati complessivi e risultati. Non inventare dati. Restituisci solo la lista.`,
};

const cantidades = { corto: 4, medio: 6, largo: 10 };

export function solicitudResumen(texto, idioma, largo) {
  const puntos = cantidades[largo];
  const content = instrucciones[idioma](puntos) + "\n\n" + texto;
  return { messages: [{ role: "user", content }], temperature: 0, max_tokens: puntos * 64 };
}

export function leerResumen({ message, finish_reason }, largo) {
  let texto = message.content.trim();
  // Si se agotaron los tokens, omitir la última línea incompleta.
  if (finish_reason === "length" && !/[.!?]\**$/u.test(texto)) {
    texto = texto.slice(0, Math.max(0, texto.lastIndexOf("\n"))).trim();
  }
  if (!texto) throw new Error("Resumen vacío");
  // Algunos modelos añaden una introducción o envuelven la lista en un bloque de código.
  const puntos = texto.match(/^[ \t]*(?:[-*+] |\d+[.)] ).+/gmu);
  return puntos ? puntos.slice(0, cantidades[largo]).join("\n") : texto;
}

export async function resumirEnEquipo(texto, tarea, preguntarNube, resumirPartes) {
  const { signal, idioma } = tarea;
  const { Wllama } = await import("./wllama/index.js");
  signal.throwIfAborted();
  const wasm = new URL("./wllama/wllama.wasm", import.meta.url).href;
  const ia = new Wllama({ default: wasm }, { allowOffline: true, suppressNativeLog: true });
  ia.setCompat(null); // No usar el paquete de compatibilidad del CDN.
  const cancelar = () => ia.exit();
  signal.addEventListener("abort", cancelar, { once: true });
  try {
    let modelo = (await ia.modelManager.getModels()).find((m) => m.url === url);
    signal.throwIfAborted();
    if (!modelo) {
      if (!navigator.onLine) return null;
      const condiciones = document.createElement("a");
      condiciones.href = "https://gemma.ai/resources/terms/";
      condiciones.target = "_blank";
      condiciones.rel = "noopener noreferrer";
      condiciones.textContent = "Condiciones de Gemma";
      const aviso = document.createDocumentFragment();
      aviso.append(`Se descargará Gemma de Hugging Face (${pesoMB} MB). La IA quedará guardada en tu navegador para usarla sin internet. El texto se queda en tu equipo. `, condiciones);
      if (!await preguntarNube("Descarga de la IA del equipo", aviso, "Descargar IA", undefined, signal)) return null;
      signal.throwIfAborted();
      modelo = await ia.modelManager.downloadModel(url, {
        signal,
        progressCallback({ loaded, total }) {
          total ||= pesoMB * 1e6;
          tarea.avance(loaded, total, "Descargando la IA", `${Math.round(loaded / 1e6)} de ${Math.round(total / 1e6)} MB`);
        },
      });
    }
    signal.throwIfAborted();
    tarea.avance(0, 1, "Preparando la IA del equipo", "");
    await ia.loadModel(modelo, { n_ctx: 4096 });
    return await resumirPartes(texto, async (parte, largo) => {
      const respuesta = await ia.createChatCompletion({ ...solicitudResumen(parte, idioma, largo), abortSignal: signal });
      return leerResumen(respuesta.choices[0], largo);
    }, maximoParte, tarea);
  } finally {
    signal.removeEventListener("abort", cancelar);
    await ia.exit();
  }
}
