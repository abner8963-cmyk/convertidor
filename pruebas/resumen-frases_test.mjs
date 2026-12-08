import { partirFrases, resumirFrases } from "../lib/resumen-frases.mjs";
import { abrirTrabajo } from "../lib/trabajos-cliente.mjs";

function igual(obtenido, esperado) {
  if (JSON.stringify(obtenido) !== JSON.stringify(esperado)) {
    throw new Error(`Se esperaba ${JSON.stringify(esperado)}, se obtuvo ${JSON.stringify(obtenido)}.`);
  }
}

Deno.test("Separa frases sin cortar abreviaturas, citas bíblicas ni decimales", () => {
  const frases = [
    "El Sr. Ruiz habló con la Dra. Paz en EE. UU. durante el congreso.",
    "En la pág. 12 del cap. 3 se citan los vv. 16–17 de Juan 3:16 y Ro. 8:28.",
    "El Dr. Soto midió 3.5 metros y apuntó 2,75 en el informe.",
    "Parecía improbable... pero el registro lo confirmó.",
    "¿Quién verificó los datos?",
    "«El equipo», respondió la autora.",
  ];
  igual(partirFrases(frases.join(" ")), frases);
});

Deno.test("Respeta las viñetas y los renglones cortos y omite títulos", () => {
  igual(partirFrases("Capítulo 2: El viaje\n• Preparar los mapas\n• Revisar las rutas\n\nLlega el tren\nSale el autobús"),
    ["Preparar los mapas", "Revisar las rutas", "Llega el tren", "Sale el autobús"]);
  igual(partirFrases([
    { texto: "Un título sin signos", titulo: 2 },
    { texto: "Las lluvias sostienen las reservas de la ciudad.", titulo: 0 },
  ]), ["Las lluvias sostienen las reservas de la ciudad."]);
});

Deno.test("Detecta español, conserva el orden y evita frases casi iguales", () => {
  const texto = [
    "La restauración de los humedales recuperó las poblaciones de aves migratorias.",
    "La comunidad abrió un sendero para conocer la historia del río.",
    "La restauración de los humedales recuperó las poblaciones de aves migratorias locales.",
    "Por eso el municipio revisa los niveles de agua cada semana.",
  ];
  const { idioma, frases } = resumirFrases(texto.join(" "));
  igual(idioma, "es");
  igual(frases.length, 3);
  igual(frases.filter((f) => f.includes("aves migratorias")).length, 1);
  const indices = frases.map((f) => texto.indexOf(f));
  igual(indices, indices.toSorted((a, b) => a - b));
});

const temas = ["harbor", "library", "school", "museum", "station", "hospital", "airport", "orchard",
  "bakery", "warehouse", "office", "factory", "bridge", "hotel", "theater", "stadium", "garden",
  "market", "farm", "coast", "plaza", "park", "river", "forest", "port", "reservoir", "clinic",
  "shelter", "campus", "gallery", "courthouse", "aquarium", "workshop"];
const frasesIngles = temas.map((tema, i) =>
  `The ${tema} received a new ${tema}keeper to review ${tema} records and prepare an independent report on project ${i + 1}.`);

Deno.test("Detecta inglés y selecciona 5, 10 o 20 frases según la extensión", () => {
  const texto = frasesIngles.join(" ");
  for (const [largo, cantidad] of [["corto", 5], ["medio", 10], ["largo", 20]]) {
    const { idioma, frases } = resumirFrases(texto, largo);
    igual(idioma, "en");
    igual(frases.length, cantidad);
    igual(frases, frasesIngles.filter((frase) => frases.includes(frase)));
  }
});

Deno.test("Resume más de 1 MB de texto en menos de tres segundos", () => {
  const texto = Array.from({ length: 480 }, (_, i) => frasesIngles
    .map((frase, j) => frase.replace(" project ", ` district${i} project${j} `)).join(" ")).join("\n\n");
  const bytes = new TextEncoder().encode(texto).length;
  if (bytes < 1_000_000) throw new Error(`El documento solo pesa ${bytes} bytes.`);
  const inicio = performance.now();
  const { frases } = resumirFrases(texto, "largo");
  const tiempo = performance.now() - inicio;
  igual(frases.length, 30);
  if (tiempo >= 3000) throw new Error(`El resumen tardó ${tiempo.toFixed(1)} ms.`);
  console.log(`${bytes} bytes en ${tiempo.toFixed(1)} ms`);
});

Deno.test("El worker devuelve las frases y comunica el avance por Comlink", async () => {
  const trabajo = abrirTrabajo();
  const avances = [];
  try {
    const bloques = [{ texto: frasesIngles.join(" ") }];
    const resultado = await trabajo.ejecutar("resumirFrases", { bloques, largo: "corto" },
      () => { throw new Error("No se inició el worker."); }, (etapa) => avances.push(etapa));
    igual(resultado, resumirFrases(bloques, "corto"));
    igual(avances, [0, 1, 2]);
  } finally {
    trabajo.cerrar();
  }
});

Deno.test("Cancelar interrumpe el resumen en segundo plano", async () => {
  const trabajo = abrirTrabajo();
  try {
    const bloques = [{ texto: frasesIngles.join(" ").repeat(100) }];
    const resultado = await trabajo.ejecutar("resumirFrases", { bloques, largo: "largo" },
      () => { throw new Error("No se inició el worker."); }, () => trabajo.cancelar()).catch((error) => error);
    igual(resultado.name, "AbortError");
  } finally {
    trabajo.cerrar();
  }
});

Deno.test("Detecta el idioma en todo el documento y descarta griego e inglés intercalados", () => {
  const espanol = [
    "La autora explica que la paciencia se aprende en la comunidad.",
    "Los lectores comprenden por qué la atención al prójimo orienta el comentario.",
    "En esta sección se examina la relación entre el diálogo y la paciencia.",
  ];
  const ajenas = [
    "The author explains that this passage belongs to the earliest part of the commentary.",
    "Πρὸ πάντων δέ, ἀδελφοί μου, μὴ ὀμνύετε μήτε τὸν οὐρανόν.",
    "Las citas dicen ὅτι πᾶσα φύσις θηρίων τε καὶ πετεινῶν δαμάζεται.",
    "שָׁלוֹם לָכֶם וּלְכָל הַמִּשְׁפָּחָה.",
  ];
  const resultado = resumirFrases([ajenas[0], espanol[0], ...ajenas.slice(1), ...espanol.slice(1)].join("\n\n"));
  igual(resultado, { idioma: "es", frases: espanol });
});

Deno.test("Reconstruye renglones y bloques partidos y descarta fragmentos", () => {
  const bloques = [
    { texto: "fragmento en minúscula que quedó de una cita.", pagina: 0 },
    { texto: "La autora analiza la perse-\nverancia con sus lectores", pagina: 0 },
    { texto: "y la relaciona con el cuidado de los demás.", pagina: 0 },
    { texto: "«El comentario vuelve al tema de la paciencia».", pagina: 1 },
    { texto: "Interrumpido al final de la hoja", pagina: 1 },
  ];
  igual(resumirFrases(bloques).frases, [
    "La autora analiza la perseverancia con sus lectores y la relaciona con el cuidado de los demás.",
    "«El comentario vuelve al tema de la paciencia».",
  ]);
});

Deno.test("Filtra referencias, índices, listas de abreviaturas y páginas auxiliares por densidad", () => {
  const cuerpo = [
    "La autora compara las dos lecturas del pasaje en esta sección.",
    "En la última hoja del capítulo se explica la relación entre la fe y las obras.",
  ];
  const texto = [
    "COMENTARIO DE SANTIAGO\nEDICIÓN REVISADA\nLa edición se preparó en Madrid.",
    "Índice general\nPrólogo ...... 3\nPrimera sección ...... 21",
    "Abreviaturas\nvg = Vulgata latina.\nLXX — Septuaginta griega.",
    cuerpo[0] + "\nBruce, F. F. Un comentario sobre el texto.\n" + cuerpo[1],
    "Bibliografía\nPaz, R. M. La historia de la lectura. Ed. Sur, 1998.\nLa edición consultada está en la biblioteca.",
  ].join("\f");
  igual(resumirFrases(texto).frases, cuerpo);
});

Deno.test("Descarta frases con tramos de texto corrupto o muchos símbolos raros", () => {
  const valida = "La autora cita Juan 3:16–17 y compara la edición E2 con la anterior.";
  const texto = [
    `Mateo escribe que a sus ruegos Jesús "41k ,1'%kp-#03 ,41t3/0 7"#y"+ no le dio “ni una palabra”.`,
    "El copista dejó a7#b en medio de una frase que por lo demás se entiende.",
    "El texto dice ## @@ %% ++ ### que sí.",
    valida,
  ].join("\n\n");
  igual(resumirFrases(texto).frases, [valida]);
});

Deno.test("Descarta fragmentos que empiezan con versículos o tienen paréntesis desbalanceados", () => {
  const validas = [
    "2026 fue el año en que se publicó el comentario.",
    "El comentario relaciona la paciencia con el juicio (Ap. 6:16–17).",
  ];
  const texto = [
    "6:16-17; 11:18; 14:19; 15:1, 7; 16:1, 19); tiempo de juicio de Dios (Ap.",
    "6:16–17 introduce una reflexión sobre el juicio de Dios.",
    "17 «La autora comenta la enseñanza sobre la paciencia».",
    "17 Entonces la autora comenta la enseñanza sobre la paciencia.",
    "El comentario termina la cita) y vuelve a explicar el pasaje.",
    "La autora cita el tiempo de juicio de Dios (Ap.",
    "El texto cierra) antes de abrir otro paréntesis (sin terminar.",
    ...validas,
  ].join("\n\n");
  igual(resumirFrases(texto).frases, validas);
});

Deno.test("Descarta frases contenidas aunque la más larga tenga muchas palabras adicionales", () => {
  const corta = "La paciencia sostiene la convivencia de todos.";
  const larga = "La paciencia sostiene la convivencia de todos en los barrios que sufren por la falta de trabajo y cuentan con pocas oportunidades.";
  igual(resumirFrases(corta + "\n\n" + larga).frases.length, 1);
  igual(resumirFrases(larga + "\n\n" + corta).frases.length, 1);
});

Deno.test("Identifica encabezados y pies repetidos en páginas distintas y mantiene la cobertura", () => {
  const esperadas = [
    "El capítulo describe cómo las familias protegen los recursos del valle.",
    "Los agricultores restauran el suelo con abonos y cultivos variados.",
    "La autora explica cómo los vecinos acordaron compartir el agua del río.",
    "Las escuelas organizan recorridos para observar las aves del lago.",
    "En el desierto las lluvias permiten que germinen las plantas.",
    "Las inundaciones del delta afectan a los pescadores de la región.",
  ];
  const bloques = esperadas.flatMap((texto, pagina) => [
    { texto: `Estudios de la región · ${pagina + 1}`, pagina },
    { texto: `Capítulo ${pagina + 1}`, titulo: 1, pagina },
    { texto, pagina },
    { texto: "Esta es una publicación de la universidad.", pagina },
  ]);
  const { frases } = resumirFrases(bloques, "medio");
  igual(frases, esperadas);
});

Deno.test("La centralidad favorece explicaciones relacionadas y conserva ambos capítulos", () => {
  const texto = [
    "Capítulo 1",
    "La paciencia protege la convivencia cuando surgen conflictos entre los vecinos.",
    "Los conflictos entre vecinos exigen paciencia para sostener la convivencia.",
    "La convivencia entre los vecinos se fortalece con paciencia y diálogo.",
    "Los vecinos resuelven conflictos con paciencia al discutir las reglas de convivencia.",
    "La encuadernación usa pigmentos, resinas, barnices, adhesivos y láminas brillantes.",
    "Capítulo 2",
    "El autor relaciona el cuidado mutuo con la responsabilidad de toda la comunidad.",
  ].join("\n");
  const { frases } = resumirFrases(texto, "corto");
  igual(frases.length, 5);
  igual(frases.some((frase) => frase.includes("encuadernación")), false);
  igual(frases.at(-1), texto.split("\n").at(-1));
});

Deno.test("Prefiere explicaciones del autor cuando compiten con una cita bíblica", () => {
  const explicaciones = [
    "La paciencia y la constancia del lector orientan la interpretación del pasaje.",
    "El pasaje relaciona la paciencia con la constancia de quienes escuchan.",
    "La interpretación de la autora vincula la constancia con la práctica de la paciencia.",
    "Al estudiar el pasaje, los lectores reconocen la paciencia y la constancia.",
    "La autora explica que la paciencia y la constancia forman parte de la enseñanza.",
  ];
  const cita = "Hermanos, tened paciencia y constancia hasta que llegue el tiempo señalado (Santiago 5:7).";
  const texto = ["Capítulo 1", ...explicaciones.slice(0, -1), cita, "Capítulo 2", explicaciones.at(-1)].join("\n");
  igual(resumirFrases(texto, "corto").frases, explicaciones);
  igual(resumirFrases([explicaciones[0], cita].join("\n"), "corto").frases, [explicaciones[0], cita]);
});
