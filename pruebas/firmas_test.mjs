// Importar solo el formato de app.js, sin iniciar las vistas ni el service worker.
const app = await Deno.readTextFile(new URL("../app.js", import.meta.url));
const fuente = app.slice(app.indexOf("const MAX_SOLICITUD ="), app.indexOf("function listaSolicitudes()"));
const { nuevoCodigo, crearNavaja, leerNavaja, abrirNavaja, cifrarSolicitud } = await import(
  "data:text/javascript," + encodeURIComponent(fuente +
    "export { nuevoCodigo, crearNavaja, leerNavaja, abrirNavaja, cifrarSolicitud };")
);

function verificar(ok) {
  if (!ok) throw new Error("Resultado inesperado");
}

const pdf = new Uint8Array([37, 80, 68, 70, 0, 255]);
const codigo = nuevoCodigo();
const archivo = await crearNavaja(codigo, pdf, "niño.pdf", "Aquí");

Deno.test("Código de cuatro grupos sin 0, 1, I ni O", () => {
  verificar(/^[2-9A-HJ-NP-Z]{5}(-[2-9A-HJ-NP-Z]{5}){3}$/.test(codigo));
});

Deno.test("Solicitud y respuesta con el mismo código", async () => {
  const solicitud = await leerNavaja(archivo);
  verificar(!solicitud.firmado);
  const datos = await abrirNavaja(solicitud, codigo.toLowerCase().replaceAll("-", " "));
  verificar(datos.nombre === "niño.pdf" && datos.mensaje === "Aquí" && String(datos.bytes) === String(pdf));
  const cabecera = solicitud.cabecera.slice();
  cabecera[7] = 1;
  const respuesta = await leerNavaja(await cifrarSolicitud(datos.clave, pdf, "firmado.pdf", "", cabecera));
  verificar(respuesta.firmado && (await abrirNavaja(respuesta, codigo)).nombre === "firmado.pdf");
});

Deno.test("Un código equivocado no abre el archivo", async () => {
  const otro = (codigo[0] === "A" ? "B" : "A") + codigo.slice(1);
  verificar(await abrirNavaja(await leerNavaja(archivo), otro) === null);
});

Deno.test("Rechaza otros archivos y detecta cambios de tipo o contenido", async () => {
  async function rechaza(blob, motivo) {
    try { await abrirNavaja(await leerNavaja(blob), codigo); }
    catch (e) { verificar(e.message.includes(motivo)); return; }
    throw new Error("Se aceptó un archivo inválido");
  }
  await rechaza(new Blob([pdf]), "no es de Navaja");
  for (const i of [7, archivo.size - 1]) {
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    bytes[i] ^= 1;
    await rechaza(new Blob([bytes]), "dañado");
  }
});
