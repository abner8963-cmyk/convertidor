import { archivosDelZip } from "./zip.mjs";

// Los workers no tienen DOMParser. Solo leemos etiquetas y atributos del paquete.
function etiquetas(xml, nombre) {
  const patron = new RegExp(`<(?:[\\w.-]+:)?${nombre}(?=[\\s/>])(?:[^"'>]|"[^"]*"|'[^']*')*>`, "g");
  return Array.from(xml.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, "").matchAll(patron), ([tag]) => {
    const atributos = Object.create(null);
    for (const [, clave, , valor] of tag.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) {
      atributos[clave] = valor.replace(/&(amp|lt|gt|quot|apos|#x[\da-fA-F]+|#\d+);/g, (_, entidad) =>
        entidad.startsWith("#") ? String.fromCodePoint(Number(entidad.slice(1).replace(/^x/, "0x"))) :
          { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entidad]);
    }
    return atributos;
  });
}

export async function portadaEpub(bytes) {
  async function leer(ruta) {
    return (await archivosDelZip(bytes, (nombre) => nombre === ruta))[0]?.datos;
  }
  const texto = new TextDecoder();
  const contenedor = texto.decode(await leer("META-INF/container.xml"));
  const ruta = etiquetas(contenedor, "rootfile")[0]?.["full-path"];
  if (!ruta) return;
  const opf = texto.decode(await leer(ruta));
  const id = etiquetas(opf, "meta").find((m) => m.name === "cover")?.content;
  const items = etiquetas(opf, "item");
  const portada = items.find((i) => i.properties?.split(/\s+/).includes("cover-image")) ||
    items.find((i) => id && i.id === id);
  if (!portada?.href) return;
  // URL resuelve ../ y escapes. Nunca se hace una petición de red.
  const url = new URL(portada.href, new URL(ruta, "https://epub.invalid/"));
  if (url.origin === "https://epub.invalid") return leer(decodeURIComponent(url.pathname.slice(1)));
}
