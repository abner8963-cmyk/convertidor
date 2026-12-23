import { zipSimple } from "../lib/trabajos.mjs";
import { portadaEpub } from "../lib/epub.mjs";
import { convertirEpub } from "../lib/epub.worker.mjs";
import * as m from "../lib/mupdf/mupdf.mjs";

const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="), c => c.charCodeAt(0));

function libro(moderno, primera = "[image]") {
  const archivos = {
    mimetype: "application/epub+zip",
    "META-INF/container.xml": '<container><rootfiles><rootfile full-path="OPS/libro.opf"/></rootfiles></container>',
    "OPS/libro.opf": `<package version="2.0">
      <metadata>${moderno ? "" : "<meta content='foto' name='cover'/>"}</metadata>
      <manifest>
        <item id="foto" href="../mi%20foto.png" media-type="image/png" ${moderno ? 'properties="cover-image"' : ""}/>
        <item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
        <item id="a" href="a.xhtml" media-type="application/xhtml+xml"/>
        <item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>
      </manifest><spine toc="toc"><itemref idref="a"/><itemref idref="b"/></spine></package>`,
    "OPS/a.xhtml": `<html><body><p>${primera}</p></body></html>`,
    "OPS/b.xhtml": "<html><body><p>Texto del libro</p></body></html>",
    "OPS/toc.ncx": '<ncx><navMap><navPoint><navLabel><text>Inicio</text></navLabel><content src="b.xhtml"/></navPoint></navMap></ncx>',
    "mi foto.png": png,
  };
  return zipSimple(Object.entries(archivos).map(([nombre, datos]) => ({
    nombre, bytes: typeof datos === "string" ? new TextEncoder().encode(datos) : datos,
  })));
}

Deno.test("EPUB elige la portada por meta o por cover-image y resuelve la ruta del OPF", async () => {
  for (const moderno of [false, true]) {
    const foto = await portadaEpub(libro(moderno));
    if (foto?.toString() !== png.toString()) throw Error("Portada incorrecta");
  }
});

Deno.test("EPUB sustituye solo la portada vacía y ajusta el marcador", async () => {
  for (const primera of ["[image]", "", "Prólogo"]) {
    const pdf = await convertirEpub(m, libro(false, primera), [432, 648], 12, () => {});
    const doc = m.Document.openDocument(pdf, "application/pdf");
    const total = primera === "Prólogo" ? 3 : 2;
    if (doc.countPages() !== total || doc.loadOutline()?.[0]?.page !== total - 1) throw Error("Paginación incorrecta");
    const pagina = doc.loadPage(0);
    const contenido = pagina.toStructuredText("preserve-images");
    let imagenes = 0;
    contenido.walk({ onImageBlock(_zona, _matriz, imagen) { imagenes++; imagen.destroy(); } });
    if (imagenes !== 1 || contenido.asText().trim()) throw Error("Falta la portada o quedó texto en ella");
    contenido.destroy();
    pagina.destroy();
    doc.destroy();
  }
});
