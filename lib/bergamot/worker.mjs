/* Adaptado de translations-engine.worker.js de Firefox.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */
import { loadBergamot } from "./bergamot-translator.mjs";

async function iniciarMotor() {
  const respuesta = await fetch(new URL("bergamot-translator.wasm", import.meta.url));
  if (!respuesta.ok) throw new Error("No se pudo cargar el motor de traducción.");
  const wasmBinary = await respuesta.arrayBuffer();
  return new Promise((resolver, rechazar) => {
    const motor = loadBergamot({
      wasmBinary,
      INITIAL_MEMORY: 41_943_040,
      print() {},
      onAbort: () => rechazar(new Error("No se pudo iniciar Bergamot.")),
      onRuntimeInitialized: () => queueMicrotask(() => resolver(motor)),
    });
  });
}

function memoriaAlineada(motor, buffer, alineacion) {
  const memoria = new motor.AlignedMemory(buffer.byteLength, alineacion);
  memoria.getByteArrayView().set(new Uint8Array(buffer));
  return memoria;
}

const config = `
beam-size: 1
normalize: 1.0
word-penalty: 0
max-length-break: 128
mini-batch-words: 1024
workspace: 128
max-length-factor: 2.0
skip-cost: true
cpu-threads: 0
quiet: true
quiet-translation: true
gemm-precision: int8shiftAlphaAll
alignment: soft
`;

function cargarModelo(motor, { par, archivos }) {
  const [de, a] = par.split("-");
  const modelo = memoriaAlineada(motor, archivos.model, 256);
  const lex = memoriaAlineada(motor, archivos.lex, 64);
  const vocab = memoriaAlineada(motor, archivos.vocab, 64);
  const vocabs = new motor.AlignedMemoryList();
  vocabs.push_back(vocab);
  return new motor.TranslationModel(de, a, config, modelo, lex, vocabs, null);
}

function traducirLote(motor, servicio, modelos, textos) {
  const entradas = new motor.VectorString();
  const opciones = new motor.VectorResponseOptions();
  let respuestas;
  try {
    for (const texto of textos) {
      entradas.push_back(texto);
      opciones.push_back({ qualityScores: false, alignment: true, html: false });
    }
    respuestas = modelos.length === 1 ? servicio.translate(modelos[0], entradas, opciones)
      : servicio.translateViaPivoting(modelos[0], modelos[1], entradas, opciones);
    return textos.map((_, i) => {
      const respuesta = respuestas.get(i);
      try { return respuesta.getTranslatedText(); }
      finally { respuesta.delete(); }
    });
  } finally {
    respuestas?.delete();
    opciones.delete();
    entradas.delete();
  }
}

// Cada worker atiende un documento. Terminarlo también libera los modelos y la memoria WASM.
self.addEventListener("message", async ({ data }) => {
  try {
    const motor = await iniciarMotor();
    const modelos = data.modelos.map((modelo) => cargarModelo(motor, modelo));
    data.modelos = null;
    const servicio = new motor.BlockingService({ cacheSize: 0 });
    for (let i = 0; i < data.textos.length; i += 8) {
      self.postMessage({ hechas: i });
      self.postMessage({ lote: traducirLote(motor, servicio, modelos, data.textos.slice(i, i + 8)) });
    }
    self.postMessage({ listo: true });
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
}, { once: true });
