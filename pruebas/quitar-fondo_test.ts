const fase4 = new URL("../lib/fase4/", import.meta.url);
const modelos = [
  ["modnet", "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9"],
  ["isnet", "d1ca3535c21b53d08fa3b640e5949389f82e764f6376a0502d44982c35cae482"],
] as const;

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).toHex();
}

for (const [nombre, sha] of modelos) {
  Deno.test(`Integridad y tamaño de las partes de ${nombre}`, async () => {
    const datos = JSON.parse(await Deno.readTextFile(new URL(nombre + ".partes.json", fase4)));
    const modelo = new Uint8Array(datos.bytes);
    let pos = 0;
    for (const parte of datos.partes) {
      const pieza = await Deno.readFile(new URL(parte.archivo, fase4));
      if (pieza.length >= 25 * 1024 ** 2 || pieza.length !== parte.bytes ||
          await sha256(pieza) !== parte.sha256) {
        throw new Error(`Parte inválida: ${parte.archivo}`);
      }
      modelo.set(pieza, pos);
      pos += pieza.length;
    }
    if (pos !== modelo.length || datos.sha256 !== sha || await sha256(modelo) !== sha) {
      throw new Error(`Manifiesto o modelo inválido: ${nombre}`);
    }
  });
}

for (const [modelo, esperado] of [[undefined, "modnet"], ["modnet", "modnet"], ["isnet", "isnet"]]) {
  Deno.test(`Quitar fondo pide solo el manifiesto de ${modelo ?? "Personas por defecto"}`, async () => {
    // Intercepta el manifiesto antes de crear una sesión de ORT.
    const codigo = `
      const peticiones = [];
      globalThis.crossOriginIsolated = false;
      // ORT espera un origen válido como el del worker en el navegador.
      Object.defineProperty(globalThis, "location", { value: new URL("http://localhost/") });
      Object.defineProperty(navigator, "gpu", { value: undefined });
      const enviar = postMessage;
      globalThis.fetch = async (url) => {
        const archivo = new URL(url).pathname.split("/").at(-1);
        peticiones.push(archivo);
        return archivo.endsWith(".wasm") ? new Response(new Uint8Array(1)) : new Response(null, { status: 404 });
      };
      globalThis.postMessage = (datos) => { if (datos.error) enviar({ peticiones, error: datos.error }); };
      await import(${JSON.stringify(new URL("worker.js", fase4).href)});
    `;
    const archivo = await Deno.makeTempFile({ suffix: ".mjs" });
    let worker: Worker | undefined;
    try {
      await Deno.writeTextFile(archivo, codigo);
      const prueba = worker = new Worker(new URL("file://" + archivo), { type: "module" });
      const { peticiones: pedidos, error } = await new Promise<{ peticiones: string[]; error: string }>((resolve, reject) => {
        prueba.onmessage = ({ data }) => resolve(data);
        prueba.onerror = (e) => { e.preventDefault(); reject(new Error(e.message)); };
        prueba.postMessage({ tipo: "fondo", archivos: [], opciones: { modelo } });
      });
      if (pedidos.join() !== ["ort-wasm-simd-threaded.wasm", esperado + ".partes.json"].join()) {
        throw new Error(`Peticiones inesperadas: ${pedidos.join(", ")}. ${error}`);
      }
    } finally {
      worker?.terminate();
      await Deno.remove(archivo);
    }
  });
}
