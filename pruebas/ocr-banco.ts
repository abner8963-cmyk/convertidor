// deno run -A --no-lock pruebas/ocr-banco.ts
// Para comparar idiomas de producción: deno run -A --no-lock pruebas/ocr-banco.ts --idiomas
// El banco completo requiere ImageMagick (magick) y el banco privado en .prueba-ocr/.
// Modelos: tessdata_fast 4.1.0 (grc) y @tesseract.js-data/{spa,eng}@1.0.0/4.0.0 (Scribe).
import { fileURLToPath } from "node:url";
import { Buffer } from "node:buffer";
import { join } from "node:path";
import Tesseract from "npm:tesseract.js@7.0.0";

const root = fileURLToPath(new URL("../", import.meta.url));
const banco = join(root, ".prueba-ocr");
const salidas = join(banco, "salidas");
const idiomas = join(banco, "idiomas");
const ocr = join(root, "ocr");
const soloIdiomas = Deno.args.includes("--idiomas");
const lenguas = ["spa", "eng"];
const normalizar = (text: string) =>
  text.normalize("NFC").replace(/\s+/gu, " ").trim();
const griego = /\p{Script_Extensions=Greek}/gu;

function distancia(ref: string[], salida: string[]) {
  let anterior = Uint32Array.from({ length: salida.length + 1 }, (_, i) => i);
  let actual = new Uint32Array(anterior.length);
  for (let i = 0; i < ref.length; i++) {
    actual[0] = i + 1;
    for (let j = 0; j < salida.length; j++) {
      actual[j + 1] = Math.min(
        anterior[j + 1] + 1,
        actual[j] + 1,
        anterior[j] + Number(ref[i] !== salida[j]),
      );
    }
    [anterior, actual] = [actual, anterior];
  }
  return anterior[salida.length];
}

function tasa(ref: string[], salida: string[]) {
  const errores = distancia(ref, salida);
  return {
    errores,
    unidades: ref.length,
    tasa: ref.length ? errores / ref.length : null,
  };
}

function medir(ref: string, salida: string) {
  const a = normalizar(ref);
  const b = normalizar(salida);
  const palabras = (s: string) => s ? s.split(" ") : [];
  return {
    cer: tasa([...a], [...b]),
    wer: tasa(palabras(a), palabras(b)),
    cerEs: tasa([...normalizar(a.replace(griego, ""))], [
      ...normalizar(b.replace(griego, "")),
    ]),
    cerGr: tasa(a.match(griego) ?? [], b.match(griego) ?? []),
  };
}

// Mismo filtro de confianza y mínimo de palabras que textoReconocido en app.js.
function textoApp(data: Tesseract.Page) {
  let largas = 0;
  const parrafos: string[] = [];
  for (const bloque of data.blocks ?? []) {
    for (const parrafo of bloque.paragraphs) {
      const lineas: string[] = [];
      for (const linea of parrafo.lines) {
        const palabras: string[] = [];
        for (const palabra of linea.words) {
          const letras = palabra.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
          if (
            palabra.text.trim() &&
            (palabra.confidence >= 75 ||
              (palabra.confidence >= 50 && letras >= 4))
          ) {
            palabras.push(palabra.text);
            if (letras >= 3) largas++;
          }
        }
        if (palabras.length) lineas.push(palabras.join(" "));
      }
      if (lineas.length) parrafos.push(lineas.join("\n"));
    }
  }
  return largas >= 3 ? parrafos.join("\n\n") : "";
}

async function ampliar(path: string) {
  const result = await new Deno.Command("magick", {
    args: [path, "-filter", "Triangle", "-resize", "200%", "png:-"],
    stdout: "piped",
  }).output();
  if (!result.success) throw new Error(`No se pudo ampliar ${path}`);
  return result.stdout;
}

async function listar(carpeta: string, pattern: RegExp) {
  const nombres: string[] = [];
  for await (const entry of Deno.readDir(join(banco, carpeta))) {
    if (entry.isFile && pattern.test(entry.name)) nombres.push(entry.name);
  }
  return nombres.sort();
}

const digital = await listar("digital", /^santiago-\d+-(72|150|300)ppp\.png$/);
const escaneos = soloIdiomas ? [] : await listar("escaneos", /\.png$/i);
if (!digital.length || (!soloIdiomas && !escaneos.length)) {
  throw new Error("El banco requiere imágenes en digital y escaneos.");
}
await Deno.mkdir(salidas, { recursive: true });
const resultados: object[] = [];
async function correr(
  variante: string,
  procesar: (path: string) => Promise<string>,
  ampliada = false,
  incluirEscaneos = true,
) {
  for (const imagen of digital) {
    const ppp = Number(imagen.match(/-(\d+)ppp\.png$/)![1]);
    if (ampliada && ppp === 300) continue;
    const referencia = await Deno.readTextFile(
      join(banco, "digital", imagen.replace(/-\d+ppp\.png$/, ".txt")),
    );
    const inicio = performance.now();
    const texto = await procesar(join(banco, "digital", imagen));
    const segundos = (performance.now() - inicio) / 1000;
    resultados.push({
      imagen,
      ppp,
      variante,
      segundos,
      ...medir(referencia, texto),
    });
    console.log(variante, imagen, segundos.toFixed(2), "s");
  }
  if (incluirEscaneos) {
    for (const imagen of escaneos) {
      const inicio = performance.now();
      const texto = await procesar(join(banco, "escaneos", imagen));
      const segundos = (performance.now() - inicio) / 1000;
      await Deno.writeTextFile(
        join(salidas, `${imagen}.${variante}.txt`),
        texto,
      );
      resultados.push({
        imagen,
        variante,
        segundos,
        caracteres: [...normalizar(texto)].length,
      });
      console.log(variante, imagen, segundos.toFixed(2), "s");
    }
  }
  await Deno.writeTextFile(
    join(salidas, soloIdiomas ? "metricas-idiomas.json" : "metricas.json"),
    JSON.stringify(resultados, null, 2) + "\n",
  );
}

async function correrTesseract(conGriego: boolean, combinacion?: string) {
  const langPath = conGriego ? join(idiomas, "tesseract") : ocr;
  if (conGriego) {
    await Deno.mkdir(langPath, { recursive: true });
    for (const code of [...lenguas, "grc"]) {
      const modelo = `${code}.traineddata.gz`;
      await Deno.copyFile(
        join(code === "grc" ? idiomas : ocr, modelo),
        join(langPath, modelo),
      );
    }
  }
  const worker = await Tesseract.createWorker(
    combinacion ?? (conGriego ? "spa+eng+grc" : "spa+eng"),
    1,
    {
      langPath,
      cacheMethod: "none",
      gzip: true,
    },
  );
  try {
    const reconocer = async (image: string | Uint8Array) =>
      textoApp(
        (await worker.recognize(
          typeof image === "string" ? image : Buffer.from(image),
          {},
          { text: true, blocks: true },
        )).data,
      );
    if (combinacion) {
      await correr(combinacion, reconocer, false, false);
      return;
    }
    await correr(conGriego ? "tess-grc" : "tess", reconocer, false, !conGriego);
    if (!conGriego) {
      await correr(
        "tess-2x",
        async (path) => reconocer(await ampliar(path)),
        true,
        false,
      );
    }
  } finally {
    await worker.terminate();
  }
}

if (soloIdiomas) {
  const combinaciones = ["spa+eng", "spa+grc", "spa+grc+eng", "spa+eng+grc"];
  for (const combinacion of combinaciones) {
    await correrTesseract(false, combinacion);
  }
} else {
  await correrTesseract(false);
  await correrTesseract(true);

  const paqueteScribe = "npm:scribe.js-ocr@0.19.1";
  const { default: scribe } = await import(paqueteScribe);
  scribe.opt.workerN = 1;
  scribe.opt.dev.disableGPU = true;
  scribe.opt.langPath = join(idiomas, "scribe");
  // El motor de Scribe guarda los traineddata descomprimidos en el directorio de trabajo.
  Deno.chdir(scribe.opt.langPath);
  try {
    for (const modeAdv of ["lstm", "combined"] as const) {
      await correr(`scribe-${modeAdv}`, async (path) => {
        const doc = await scribe.openDocument([path]);
        try {
          await doc.recognize({ langs: lenguas, modeAdv });
          const texto = await doc.exportData("txt");
          if (typeof texto !== "string") {
            throw new Error(`Scribe no devolvió TXT para ${path}`);
          }
          return texto;
        } finally {
          await doc.close();
        }
      });
    }
  } finally {
    await scribe.terminate();
  }
}
