import iniciar, { optimise } from "./squoosh_oxipng.mjs";

let cargando;

export async function optimizarPng(bytes) {
  cargando ||= iniciar();
  await cargando;
  return optimise(bytes, 2, false, false);
}
