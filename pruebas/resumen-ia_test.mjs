import { leerResumen, solicitudResumen } from "../lib/resumen-ia.mjs";

Deno.test("El prompt usa el idioma de destino y conserva el texto del PDF", () => {
  const idiomas = { es: "español", en: "English", pt: "português", fr: "français", de: "Deutsch", it: "italiano" };
  const texto = "Acta del comité\nPresupuesto: 123 €.";
  for (const [idioma, nombre] of Object.entries(idiomas)) {
    const { messages } = solicitudResumen(texto, idioma, "medio");
    const [prompt, entrada] = messages[0].content.split("\n\n");
    if (!prompt.includes(nombre) || !prompt.includes("Markdown") || entrada !== texto) {
      throw new Error(`Solicitud incorrecta para ${idioma}`);
    }
  }
});

Deno.test("La extensión cambia los puntos solicitados y el límite de generación", () => {
  let anterior = 0;
  for (const [largo, puntos] of [["corto", 4], ["medio", 6], ["largo", 10]]) {
    const { messages, max_tokens } = solicitudResumen("Acta", "es", largo);
    if (!messages[0].content.includes(`${puntos} puntos clave`) || max_tokens <= anterior) {
      throw new Error(`Extensión incorrecta para ${largo}`);
    }
    anterior = max_tokens;
  }
});

Deno.test("Omite viñetas sobrantes y líneas cortadas por el límite de tokens", () => {
  const lista = "- Uno.\n- Dos.\n- Tres.\n- Cuatro.";
  const message = { content: "Aquí está la lista:\n" + lista + "\n- Cinco.\n- Se" };
  if (leerResumen({ message, finish_reason: "length" }, "medio") !== lista + "\n- Cinco." ||
      leerResumen({ message, finish_reason: "stop" }, "corto") !== lista) {
    throw new Error("La lista no respeta la extensión o quedó incompleta");
  }
});
