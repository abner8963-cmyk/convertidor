// Resumen del banco de «Escanear documento» (pruebas/escanear-banco.html):
// lee el resultado.json que guarda la página y saca tablas Markdown por motor.
//
// Uso (desde cualquier sitio):
//   deno run -A pruebas/escanear-resumen.ts [ruta/resultado.json]
// Por defecto lee .prueba-jscanify/resultado.json (carpeta no versionada).

type Motor = "app" | "jscanify500" | "jscanify1000";

interface Medida {
  esquinas: [number, number][] | null;
  ms: number;
  error?: string | null;
  errorMedio?: number | null;
  errorMax?: number | null;
  acierto?: boolean;
}
interface Sintetica {
  archivo: string; fondo: string; pagina: string; dedo: boolean;
  giro: number; area: number; w: number; h: number;
  verdad: [number, number][];
  app: Medida; jscanify500: Medida; jscanify1000: Medida;
}
interface Foto {
  archivo: string; w: number; h: number;
  app: Medida; jscanify500: Medida; jscanify1000: Medida;
}
interface Resultado {
  fecha: string; navegador: string;
  cargas: { opencvMs: number; jscanifyMs: number; detectarHojaMs: number };
  sinteticas: Sintetica[]; fotos: Foto[];
  vistas?: { archivo: string; dataUrl: string }[];
}

const MOTORES: { id: Motor; nombre: string }[] = [
  { id: "app", nombre: "app · detectarHoja (500 px)" },
  { id: "jscanify500", nombre: "jscanify a 500 px" },
  { id: "jscanify1000", nombre: "jscanify a 1000 px" },
];
// Orden fijo de fondos; cualquier otro que aparezca se añade al final.
const FONDOS = ["madera", "escritorio", "tela", "color", "mesa"];

const raiz = new URL("../", import.meta.url);
const ruta = Deno.args[0] ?? new URL(".prueba-jscanify/resultado.json", raiz).pathname;
const datos: Resultado = JSON.parse(await Deno.readTextFile(ruta));

const num = (x: number, dec = 2) => x.toFixed(dec);
const mediana = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const media = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;

// Un fallo es no devolver esquinas (null o excepción). Un no acierto es devolver
// esquinas con error máximo ≥ 2 % de la diagonal.
const esFallo = (m: Medida) => !m.esquinas;
const acierta = (m: Medida) => !!m.esquinas && m.acierto === true;

function grupo(medidas: Medida[]) {
  const n = medidas.length;
  const aciertos = medidas.filter(acierta).length;
  const fallos = medidas.filter(esFallo).length;
  const errores = medidas.filter((m) => m.esquinas && m.errorMedio != null).map((m) => m.errorMedio!);
  const ms = medidas.map((m) => m.ms);
  return {
    n, aciertos, fallos,
    pct: n ? (aciertos / n) * 100 : NaN,
    errorMedio: media(errores),
    errorMediano: mediana(errores),
    msMediano: mediana(ms),
    msMedio: media(ms),
  };
}

function filaGrupo(nombre: string, g: ReturnType<typeof grupo>, negrita = false) {
  const celda = (t: string) => negrita ? `**${t}**` : t;
  const hayError = g.n - g.fallos > 0 && Number.isFinite(g.errorMedio);
  return "| " + [
    celda(nombre),
    celda(String(g.n)),
    celda(`${g.aciertos} (${num(g.pct, 1)} %)`),
    celda(hayError ? `${num(g.errorMedio)} %` : "—"),
    celda(hayError ? `${num(g.errorMediano)} %` : "—"),
    celda(String(g.fallos)),
    celda(`${num(g.msMediano, 1)} ms`),
  ].join(" | ") + " |";
}

const out: string[] = [];
const escribe = (s = "") => out.push(s);

escribe("# «Escanear documento» · app frente a jscanify");
escribe();
escribe(`Resultado del ${datos.fecha} · ${ruta}`);
escribe();
escribe(`Navegador: \`${datos.navegador}\``);
escribe();
escribe("## Cargas (una vez)");
escribe();
escribe("| Pieza | Tiempo |");
escribe("|---|---:|");
escribe(`| OpenCV.js (descarga, compilación e inicio) | ${num(datos.cargas.opencvMs, 1)} ms |`);
escribe(`| jscanify.js | ${num(datos.cargas.jscanifyMs, 1)} ms |`);
escribe(`| detectarHoja sacada de app.js | ${num(datos.cargas.detectarHojaMs, 1)} ms |`);
escribe();
escribe("## Fotos sintéticas");
escribe();
escribe(`${datos.sinteticas.length} fotos con esquinas conocidas. Acierto: las 4 esquinas con error máximo < 2 % de la diagonal`);
escribe("de la foto (comparación con cualquier giro cíclico). Error = media de las 4 esquinas. Fallo = no devolvió esquinas.");
escribe("El tiempo es por foto sin contar la lectura del archivo ni el achicado; en jscanify incluye");
escribe("cv.imread y liberar los Mat. A 1000 px, las fotos que ya miden 1000 px o menos no se agrandan.");
escribe();

const fondosPresentes = [...FONDOS.filter((f) => datos.sinteticas.some((s) => s.fondo === f))];
for (const s of datos.sinteticas) if (!fondosPresentes.includes(s.fondo)) fondosPresentes.push(s.fondo);

for (const motor of MOTORES) {
  escribe(`### ${motor.nombre}`);
  escribe();
  escribe("| Fondo | Fotos | Aciertos | Error medio | Error mediano | Fallos | Tiempo mediano |");
  escribe("|---|---:|---:|---:|---:|---:|---:|");
  for (const fondo of fondosPresentes) {
    const g = grupo(datos.sinteticas.filter((s) => s.fondo === fondo).map((s) => s[motor.id]));
    escribe(filaGrupo(fondo, g));
  }
  escribe(filaGrupo("Todas", grupo(datos.sinteticas.map((s) => s[motor.id])), true));
  escribe();
}

// Lo mismo, separando las fotos con dedo (tapan parte de una orilla).
escribe("### Por dedo");
escribe();
escribe("| Dedo | Motor | Fotos | Aciertos | Error medio | Fallos | Tiempo mediano |");
escribe("|---|---|---:|---:|---:|---:|---:|");
for (const [etiqueta, conDedo] of [["sin dedo", false], ["con dedo", true]] as const) {
  for (const motor of MOTORES) {
    const g = grupo(datos.sinteticas.filter((s) => s.dedo === conDedo).map((s) => s[motor.id]));
    escribe("| " + [
      etiqueta, motor.nombre, String(g.n), `${g.aciertos} (${num(g.pct, 1)} %)`,
      Number.isFinite(g.errorMedio) ? `${num(g.errorMedio)} %` : "—",
      String(g.fallos), `${num(g.msMediano, 1)} ms`,
    ].join(" | ") + " |");
  }
}
escribe();

// Fotos donde cada motor no acertó, para revisar a mano.
escribe("### Fotos sin acierto");
escribe();
escribe("| Foto | Fondo | Página | Dedo | Giro | Área | app | jscanify 500 | jscanify 1000 |");
escribe("|---|---|---|---|---:|---:|---:|---:|---:|");
const valor = (m: Medida) => esFallo(m) ? "fallo" : `${num(m.errorMax ?? NaN)} %`;
let sinAcierto = 0;
for (const s of datos.sinteticas) {
  if (MOTORES.every((m) => acierta(s[m.id]))) continue;
  sinAcierto++;
  escribe(`| ${s.archivo} | ${s.fondo} | ${s.pagina} | ${s.dedo ? "sí" : "no"} | ${num(s.giro, 1)}° | ${num(s.area * 100, 0)} % | ` +
    `${valor(s.app)} | ${valor(s.jscanify500)} | ${valor(s.jscanify1000)} |`);
}
if (!sinAcierto) escribe("| — | | | | | | | | |");
escribe();

// Fotos reales de jscanify: sin esquinas conocidas, solo se informa si detectaron hoja.
escribe("## Fotos de jscanify (sin esquinas conocidas)");
escribe();
escribe("Las 10 fotos de prueba de jscanify. No hay verdad con la que medir, así que solo se cuenta si");
escribe("devolvió esquinas y cuánto tardó; las vistas están en `resultado.vistas` (app en verde, jscanify en magenta).");
escribe();
escribe("| Foto | Tamaño | app | jscanify 500 | jscanify 1000 |");
escribe("|---|---:|:---:|:---:|:---:|");
const marca = (m: Medida) => `${m.esquinas ? "hoja" : "sin hoja"} · ${num(m.ms, 1)} ms`;
for (const f of datos.fotos) {
  escribe(`| ${f.archivo} | ${f.w}×${f.h} | ${marca(f.app)} | ${marca(f.jscanify500)} | ${marca(f.jscanify1000)} |`);
}
escribe();
escribe("| Motor | Detectan hoja | Tiempo mediano | Tiempo medio |");
escribe("|---|---:|---:|---:|");
for (const motor of MOTORES) {
  const ms = datos.fotos.map((f) => f[motor.id]);
  const n = ms.filter((m) => !esFallo(m)).length;
  const t = ms.map((m) => m.ms);
  escribe(`| ${motor.nombre} | ${n}/${ms.length} | ${num(mediana(t), 1)} ms | ${num(media(t), 1)} ms |`);
}
escribe();

console.log(out.join("\n"));
