import { lineasWord, separarTablasWord } from "../lib/tablas-word.mjs";

function igual(obtenido, esperado) {
  if (JSON.stringify(obtenido) !== JSON.stringify(esperado)) {
    throw new Error(`Se esperaba ${JSON.stringify(esperado)}, se obtuvo ${JSON.stringify(obtenido)}.`);
  }
}

const h = (eje, ini = 0, fin = 120) => ({ horizontal: true, eje, ini, fin });
const v = (eje, ini = 0, fin = 60) => ({ horizontal: false, eje, ini, fin });
const rejilla = () => [h(0), h(20), h(40), h(60), v(0), v(40), v(80), v(120)];
const trozo = (t, x0, base, estilo) => ({ t, x0, x1: x0 + 10, base, size: 10,
  familia: "Arial", negrita: false, cursiva: false, ...estilo });
const renglon = (...posiciones) => {
  const [{ x0, base, size }] = posiciones;
  return { base, size, x0, x1: posiciones.at(-1).x1, posiciones,
    trozos: posiciones.map(({ t }) => ({ t })) };
};

Deno.test("Detecta la rejilla 3 × 3 con bordes partidos", () => {
  const lineas = rejilla().filter((l) => !l.horizontal || l.eje !== 20);
  lineas.push(h(19.8, 0, 41), h(20.2, 42, 120));
  const { tablas } = separarTablasWord(lineas, []);
  igual(tablas.length, 1);
  igual(tablas[0].anchos, [40, 40, 40]);
  igual(tablas[0].filas.map((f) => [f.alto, f.celdas.map((c) => c.span)]),
    [[20, [1, 1, 1]], [20, [1, 1, 1]], [20, [1, 1, 1]]]);
});

Deno.test("Combina horizontalmente cuando falta una división vertical", () => {
  const lineas = rejilla().filter((l) => l.horizontal || l.eje !== 40);
  lineas.push(v(40, 20));
  const rs = [renglon(trozo("Cabecera", 35, 15)), renglon(trozo("Izquierda", 4, 35))];
  const { tablas } = separarTablasWord(lineas, rs);
  const filas = tablas[0].filas;
  igual(filas.map((f) => f.celdas.map((c) => c.span)), [[2, 1], [1, 1, 1], [1, 1, 1]]);
  igual(filas[0].celdas[0].parrafos[0][0].t, "Cabecera");
  igual(filas[0].celdas[0].alin, "center");
  igual(filas[1].celdas[0].alin, "left");
});

Deno.test("Mide el texto visible y centra la palabra ambigua por su columna", () => {
  const rs = [
    renglon(trozo(" ", 2, 15), trozo(" Frase ", 10, 15, { x1: 31 }), trozo(" ", 31, 15, { x1: 44 })),
    renglon(trozo("Sí", 11, 35, { x1: 18 })),
    renglon(trozo("\tOtra frase", 9, 55, { x1: 31, textoPDF: "Otra frase" })),
  ];
  const { tablas } = separarTablasWord(rejilla(), rs);
  const celdas = tablas[0].filas.map((f) => f.celdas[0]);
  igual(celdas.map((c) => c.alin), ["center", "center", "center"]);
  igual(celdas[0].parrafos[0].map((t) => t.t), ["Frase"]);
});

Deno.test("Vota por columna sin el encabezado y sin las celdas que llenan el ancho", () => {
  const rs = [
    renglon(trozo("Texto", 15, 15, { negrita: true }), trozo("Importe", 55, 15, { negrita: true })),
    renglon(trozo("Lectura", 4, 35), trozo("125", 66, 35)),
    renglon(trozo("Texto casi de borde a borde", 11, 55, { x1: 39 }), trozo("1024.00", 42, 55, { x1: 78 })),
  ];
  const { tablas } = separarTablasWord(rejilla(), rs);
  igual(tablas[0].filas.map((f) => f.celdas.slice(0, 2).map((c) => c.alin)),
    [["center", "center"], ["left", "right"], ["left", "right"]]);
  const sinVotos = separarTablasWord(rejilla(), [rs[2]]);
  igual(sinVotos.tablas[0].filas[2].celdas.map((c) => c.alin), [null, null, null]);
});

Deno.test("Combina verticalmente cuando falta parte de una división horizontal", () => {
  const lineas = rejilla().filter((l) => !l.horizontal || l.eje !== 20);
  lineas.push(h(20, 40));
  const { tablas } = separarTablasWord(lineas, [renglon(trozo("Celda alta", 8, 34))]);
  const col = tablas[0].filas.map((f) => f.celdas[0]);
  igual(col.map((c) => c.vmerge), ["restart", "continue", null]);
  igual(col[0].parrafos[0][0].t, "Celda alta");
  igual(col[1].parrafos, []);
});

Deno.test("Ignora el marco de página y el subrayado que quedan sueltos", () => {
  const texto = [renglon(trozo("Texto", 30, 30))];
  for (const lineas of [[h(0), h(60), v(0), v(120)], [h(32, 25, 70)]]) {
    igual(separarTablasWord(lineas, texto), { tablas: [], fuera: texto });
  }
});

Deno.test("Reparte un renglón entre celdas y conserva el texto exterior y los estilos", () => {
  const antes = renglon(trozo("Antes", 20, -12));
  const mixto = renglon(trozo("Uno", 8, 16, { negrita: true }), trozo(" Dos", 50, 16, { cursiva: true }),
    trozo(" Fuera", 130, 16));
  const despues = renglon(trozo("Después", 20, 85));
  const { tablas, fuera } = separarTablasWord(rejilla(), [antes, mixto, despues]);
  igual(fuera.map((r) => r.trozos.map((t) => t.t)), [["Antes"], ["Fuera"], ["Después"]]);
  igual(tablas[0].filas[0].celdas.slice(0, 2).map((c) => c.parrafos[0][0]), [
    { t: "Uno", size: 10, familia: "Arial", negrita: true, cursiva: false },
    { t: "Dos", size: 10, familia: "Arial", negrita: false, cursiva: true },
  ]);
});

Deno.test("Une renglones próximos y abre otro párrafo si hay espacio en la celda", () => {
  const lineas = [h(0), h(55), h(60), v(0), v(40), v(80), v(120)];
  const rs = [renglon(trozo("uno", 5, 12)), renglon(trozo("dos", 5, 24)), renglon(trozo("tres", 5, 48))];
  const { tablas } = separarTablasWord(lineas, rs);
  igual(tablas[0].filas[0].celdas[0].parrafos.map((p) => p.map((t) => t.t).join("")), ["uno dos", "tres"]);
});

Deno.test("Lee rectángulos rellenos y trazos con las transformaciones de pdf.js", async () => {
  const pdfjs = await import("../lib/pdf.min.mjs");
  const O = pdfjs.OPS;
  const ops = {
    fnArray: [O.save, O.transform, O.constructPath, O.fill, O.constructPath, O.fill, O.restore,
      O.constructPath, O.stroke, O.constructPath, O.endPath],
    argsArray: [null, [1, 0, 0, 1, 5, 10], [[O.rectangle], [0, 0, 40, 1]], null,
      [[O.rectangle], [0, 5, 40, 20]], null, null,
      [[O.moveTo, O.lineTo], [0, 10, 0, 60]], null, [[O.rectangle], [0, 0, 300, 300]], null],
  };
  igual(lineasWord(pdfjs, ops, [1, 0, 0, 1, 0, 0]), [
    h(10.5, 5, 45), h(15, 5, 45), v(45, 15, 35), h(35, 5, 45), v(5, 15, 35), v(0, 10, 60),
  ]);
});
