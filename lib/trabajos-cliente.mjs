import * as Comlink from "./comlink/comlink.min.mjs";

export function abrirTrabajo() {
  const cancelado = new DOMException("Cancelado.", "AbortError");
  const controlador = new AbortController();
  const { signal } = controlador;
  let worker, fallo;

  try { worker = new Worker(new URL("./trabajos.worker.mjs", import.meta.url), { type: "module" }); }
  catch { /* el navegador no permite crear el worker */ }

  function esperar(promesa) {
    if (signal.aborted) return Promise.reject(cancelado);
    if (fallo) return Promise.reject(fallo);
    return new Promise((resolver, rechazar) => {
      const terminar = (continuar, valor) => {
        signal.removeEventListener("abort", alCancelar);
        worker.removeEventListener("error", alFallar);
        worker.removeEventListener("messageerror", alFallar);
        continuar(valor);
      };
      const alCancelar = () => terminar(rechazar, cancelado);
      const alFallar = (e) => {
        e.preventDefault();
        fallo = new Error("Se interrumpió el procesamiento en segundo plano.");
        terminar(rechazar, fallo);
      };
      signal.addEventListener("abort", alCancelar, { once: true });
      worker.addEventListener("error", alFallar);
      worker.addEventListener("messageerror", alFallar);
      promesa.then((valor) => terminar(resolver, valor), (error) => terminar(rechazar, error));
    });
  }

  const listo = worker && esperar(new Promise((resolver) => {
    worker.addEventListener("message", () => resolver(Comlink.wrap(worker)), { once: true });
  })).catch(() => null);

  function verificar() {
    if (signal.aborted) throw cancelado;
  }

  return {
    signal,
    verificar,
    cancelar() {
      controlador.abort();
      worker?.terminate();
    },
    cerrar() { worker?.terminate(); },
    async ejecutar(nombre, datos, respaldo, avance, tipoCanvas, transferibles) {
      const remoto = await listo;
      verificar();
      if (remoto && fallo) throw fallo;
      if (remoto && (!tipoCanvas || await esperar(remoto.admiteCanvas(tipoCanvas)))) {
        verificar();
        if (transferibles) Comlink.transfer(datos, transferibles);
        return esperar(remoto.ejecutar(nombre, datos, Comlink.proxy((texto) => {
          if (!signal.aborted) avance(texto);
        })));
      }
      return respaldo(async (texto) => {
        verificar();
        avance(texto);
        await new Promise((r) => setTimeout(r, 0));
        verificar();
      });
    },
  };
}
