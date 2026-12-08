import { detectarPorPalabras } from "../traducir/cliente.mjs";

const vacias = Object.fromEntries(Object.entries({
  es: "a al algo ante como con cual cuando de del desde donde el ella en era es esa ese esta este ha hasta la las le les lo los más me mi muy no nos o para pero por que se ser si sin sobre son su sus también te tiene todo tu un una uno y ya",
  en: "a about an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its may more no not of on or our she so than that the their them then there these they this those to up was we were what when where which who will with would you your",
  pt: "a ao aos as com como da das de do dos e é ela ele em era essa esse esta este foi há lhe mais mas me na nas nem no nos não o os ou para pelo pela por que se sem ser seu sua são tem um uma você",
  fr: "à au aux avec ce ces cette comme dans de des du elle en est et il je la le les leur lui mais même ne nos nous on ou par pas pour que qui se ses si son sont sous sur un une vous",
  de: "aber als am an auf aus auch bei bin bis da das dass dem den der des die du durch ein eine einer eines er es für hat ich im in ist mit nach nicht noch nun oder sein sind sie so über um und uns von vor war was weil wenn wie wir zu zum zur",
  it: "a ad al alla alle che chi ci come con da dal dei del della di dove e è era gli ha i il in io la le lo lui ma mi nei nel nella non o per più quando questo se si sia sono su sul tra un una uno vi",
}).map(([idioma, lista]) => [idioma, new Set(lista.split(" "))]));

const terminaciones = {
  es: /(?:aciones|ación|mente|ando|iendo|es|s)$/,
  en: /(?:ingly|ing|ed|ly|es|s)$/,
  pt: /(?:ações|ação|mente|ando|endo|ões|es|s)$/,
  fr: /(?:ements|ement|ées|ée|es|s|x)$/,
  de: /(?:ern|en|er|es|e|s)$/,
  it: /(?:mente|ando|endo|[aeio])$/,
};

const abreviatura = /(?:^|[^\p{L}])(?:sr(?:es)?|sras?|srtas?|dr(?:es)?|dras?|prof(?:ra)?|lic|ing|ud|vds?|p[áa]gs?|caps?|arts?|núms?|nros?|nn?|vols?|figs?|vv?|vs|mr|mrs|ms|st|jr|mme|mlle|m|sig|dott|bzw|bsp|ca|p\.\s*ej|e\.\s*g|i\.\s*e|[a-z])\.$/iu;
const sigla = /(?:^|[^\p{L}])(?:\p{Lu}{1,2}\.\s*){2,}$/u;
const parteSigla = /(?:^|[^\p{L}])\p{Lu}{1,2}\.$/u;
const titulo = /^(?:#{1,6}\s|(?:cap[ií]tulo|chapter|chapitre|kapitel|capitolo|secci[oó]n|section|se[cç][aã]o)\s+(?:\d+|[ivxlcdm]+)\b)/iu;
const encabezado = /^(?:introducci[oó]n|conclusi[oó]n(?:es)?|[ií]ndice|referencias|bibliograf[ií]a|resultados|metodolog[ií]a|introduction|conclusions?|references|bibliography|table of contents|methods|results)\s*:?$/iu;
const vineta = /^(?:[•·▪●○■◦*+➢►✓–—-]|\([a-zA-Z0-9]{1,3}\)|\d{1,3}[.)]|[a-zA-Z]\)|[a-z]\.)\s+/u;
const cantidad = { corto: 5, medio: 10, largo: 20 };

function* segmentos(texto) {
  let inicio = 0;
  for (const fin of texto.matchAll(/[.!?…]+(?:["'»”’\)\]]+)?(?=\s|$)/gu)) {
    const hasta = fin.index + fin[0].length;
    const resto = texto.slice(hasta, hasta + 40).trimStart();
    if (fin[0] === "." && resto) {
      const antes = texto.slice(Math.max(inicio, hasta - 32), hasta);
      if (abreviatura.test(antes) || sigla.test(antes) ||
          parteSigla.test(antes) && /^\p{Lu}{1,2}\./u.test(resto) ||
          /^\d+\s*:\s*\d/.test(resto) && /(?:^|[^\p{L}])\p{L}{1,5}\.$/u.test(antes) ||
          /(?:etc|approx|aprox)\.$/iu.test(antes) && /^\p{Ll}/u.test(resto)) continue;
    }
    if (/^(?:\.{2,}|…)/.test(fin[0]) && /^\p{Ll}/u.test(resto)) continue;
    yield texto.slice(inicio, hasta).trim();
    inicio = hasta;
  }
  const final = texto.slice(inicio).trim();
  if (final) yield final;
}

function pareceTitulo(linea) {
  if (titulo.test(linea) || encabezado.test(linea)) return true;
  if (linea.length > 90 || /[.!?…]$/.test(linea)) return false;
  return /^[\d\s\p{P}]+$/u.test(linea) ||
    /\p{Lu}/u.test(linea) && !/\p{Ll}/u.test(linea) ||
    linea.split(/\s+/).length <= 7 && /:$/.test(linea);
}

const finalDeFrase = /[.!?…]+["'»”’)\]]*$/u;
const inicioDeFrase = /^[¿¡"'«“‘(\[]*[\p{Lu}\p{Lt}\p{N}]/u;
// «8, por tanto…»: número suelto con coma o punto y coma = resto de una cita cortada
const inicioDeVersiculo = /^[¿¡"'«“‘(\[]*\d{1,3}(?:\s*[:–—-]\s*\d|\s*[,;]|\s+(?:[«“"]|\p{Lu}\p{Ll}))/u;
const simboloRaro = /[^\p{L}\p{M}\p{N}\s.,;:!?…¿¡"'«»“”‘’()\[\]–—\-]/gu;
const cierreDeRenglon = /[.!?…:]["'»”’)\]]*$/u;
const tituloAuxiliar = /^(?:[ií]ndice(?:\s+(?:general|tem[aá]tico|de\s+.+))?|contenido|bibliograf[ií]a(?:\s+.+)?|referencias(?:\s+bibliogr[aá]ficas)?|(?:lista de\s+)?(?:abreviaturas|siglas)|table of contents|bibliography|references|abbreviations)\s*:?$/iu;
const entradaIndice = /(?:\.{2,}|…|\t)\s*\d+\s*$/u;
const iniciales = /(?:^|[^\p{L}])(?:\p{Lu}\.\s*){2,}/u;
const editorial = /\b(?:eds?\.|editor(?:ial|es)?\b|press\b|publishers?\b|isbn\b|(?:vol|tomo)\s*\.?\s*\d)/iu;
const anno = /\b(?:1[5-9]\d{2}|20\d{2})\b/;
const listaSiglas = /^(?:[-•]\s*)?[\p{L}\d]{1,6}(?:\s*[=–—:]\s+|\s+-\s+|\t+| {2,})\p{Lu}/u;
const citaBiblica = /^(?:(?:[1-3]\s*)?\p{Lu}[\p{L}.]+\s+\d{1,3}:\d{1,3}\b|\d{1,3}[:.]?\s+[«“"])|\(\s*(?:(?:[1-3]\s*)?\p{L}{2,16}\.?\s+)?\d{1,3}:\d{1,3}(?:\s*[-–]\s*\d+)?\s*\)[.!?…]$/u;

function esReferencia(linea) {
  const comas = (linea.match(/,/g) || []).length;
  const apellido = /^\p{Lu}[\p{L}'’-]+,\s+\p{Lu}/u.test(linea);
  return entradaIndice.test(linea) || listaSiglas.test(linea) ||
    iniciales.test(linea) && (apellido || editorial.test(linea) || /^(?:\p{Lu}[\p{L}'’-]+\s*){1,3}[,.]/u.test(linea)) ||
    anno.test(linea) && (editorial.test(linea) || apellido || comas >= 3) ||
    comas >= 3 && editorial.test(linea);
}

function prepararBloques(entrada, filtrar) {
  const bloques = typeof entrada === "string"
    ? entrada.split(/\f/).flatMap((texto, pagina) => texto.split(/\n[ \t]*\n/).map((texto) => ({ texto, pagina })))
    : entrada;
  const paginas = new Map();
  const repetidos = new Map();
  const preparados = bloques.map((bloque) => {
    const pagina = bloque.pagina ?? 0;
    if (!paginas.has(pagina)) paginas.set(pagina, { total: 0, auxiliares: 0, titulo: false });
    const datos = paginas.get(pagina);
    const lineas = (bloque.texto ?? bloque).split(/\r?\n/).map((linea) => {
      const texto = linea.trim();
      if (!filtrar || !texto) return { texto };
      const auxiliar = tituloAuxiliar.test(texto);
      const referencia = esReferencia(texto);
      const clave = texto.length <= 120 && !titulo.test(texto) ? texto.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ") : "";
      if (clave) {
        if (!repetidos.has(clave)) repetidos.set(clave, new Set());
        repetidos.get(clave).add(pagina);
      }
      datos.total++;
      datos.auxiliares += Number(referencia || auxiliar || pareceTitulo(texto) || !!bloque.titulo);
      datos.titulo ||= auxiliar;
      return { texto, auxiliar, referencia, clave };
    });
    return { pagina, titulo: bloque.titulo, lineas };
  });

  const omitir = new Set();
  if (paginas.size > 1) {
    const orden = [...paginas];
    const revisarExtremo = (extremo) => {
      for (const [pagina, datos] of extremo) {
        if (!datos.total || datos.auxiliares / datos.total >= 0.6 ||
            datos.titulo && datos.auxiliares / datos.total >= 0.4) omitir.add(pagina);
        else break;
      }
    };
    revisarExtremo(orden);
    revisarExtremo(orden.reverse());
  }
  const minimo = Math.max(3, Math.ceil(paginas.size * 0.08));
  return preparados.filter(({ pagina }) => !omitir.has(pagina)).map((bloque) => ({
    ...bloque,
    lineas: bloque.lineas.map((linea) => ({
      ...linea,
      repetida: repetidos.get(linea.clave)?.size >= minimo,
    })),
  }));
}

function fraseCompleta(texto) {
  if (!inicioDeFrase.test(texto) || !finalDeFrase.test(texto) || inicioDeVersiculo.test(texto)) return false;
  let parentesis = 0;
  for (const signo of texto.match(/[()]/g) || []) {
    parentesis += signo === "(" ? 1 : -1;
    if (parentesis < 0) return false;
  }
  if (parentesis) return false;

  const raros = texto.match(simboloRaro) || [];
  if (!raros.length) return true;
  if (raros.length >= 3 && raros.length / texto.replace(/\s/g, "").length > 0.15) return false;
  return !texto.split(/\s+/).some((token) =>
    /\p{L}/u.test(token) && /\p{N}/u.test(token) &&
    token.search(simboloRaro) !== -1);
}

function* recorrerFrases(entrada, filtrar = false) {
  let parrafo = "", seccion = 0, pagina;
  function* emitir() {
    let primera = true;
    for (const texto of segmentos(parrafo)) {
      if (/\p{L}/u.test(texto) &&
          (!filtrar || fraseCompleta(texto))) {
        yield { texto, primera, seccion, pagina };
        primera = false;
      }
    }
    parrafo = "";
  }

  for (const bloque of prepararBloques(entrada, filtrar)) {
    for (const [i, linea] of bloque.lineas.entries()) {
      const marca = linea.texto.match(vineta);
      const contenido = marca ? linea.texto.slice(marca[0].length) : linea.texto;
      const esTitulo = bloque.titulo || !marca && pareceTitulo(contenido);
      if (linea.repetida) continue;
      if (linea.referencia || linea.auxiliar || esTitulo || !contenido) {
        yield* emitir();
        if (!linea.auxiliar &&
            (titulo.test(contenido) || encabezado.test(contenido) || bloque.titulo && i === 0)) seccion++;
        continue;
      }
      const continua = /^\p{Ll}/u.test(contenido) && !cierreDeRenglon.test(parrafo);
      if (parrafo && (marca || !continua && (i === 0 || cierreDeRenglon.test(parrafo) ||
          parrafo.length < 55 && contenido.length < 55 && /^\p{Lu}/u.test(contenido)))) yield* emitir();
      if (!parrafo) pagina = bloque.pagina;
      if (/\p{L}-$/u.test(parrafo) && /^\p{Ll}/u.test(contenido)) parrafo = parrafo.slice(0, -1) + contenido;
      else parrafo = parrafo ? parrafo + " " + contenido : contenido;
    }
    if (!filtrar || cierreDeRenglon.test(parrafo)) yield* emitir();
  }
  yield* emitir();
}

export function partirFrases(entrada) {
  return Array.from(recorrerFrases(entrada), ({ texto }) => texto);
}

const alfabetos = [
  /\p{Script=Latin}/gu, /\p{Script=Greek}/gu, /\p{Script=Cyrillic}/gu, /\p{Script=Hebrew}/gu,
  /\p{Script=Arabic}/gu, /\p{Script=Devanagari}/gu, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,
  /\p{Script=Hangul}/gu, /\p{Script=Bengali}/gu, /\p{Script=Thai}/gu, /\p{Script=Armenian}/gu,
  /\p{Script=Georgian}/gu,
];
const idiomas = Object.keys(vacias);
const porPalabra = new Map();
for (const [i, idioma] of idiomas.entries()) {
  for (const palabra of vacias[idioma]) {
    if (!porPalabra.has(palabra)) porPalabra.set(palabra, []);
    porPalabra.get(palabra).push(i);
  }
}

function idiomaDistinto(palabras, idioma) {
  const propio = idiomas.indexOf(idioma);
  const puntos = idiomas.map(() => 0);
  for (const palabra of palabras) {
    const coinciden = porPalabra.get(palabra);
    if (coinciden) for (const i of coinciden) puntos[i] += 1 / coinciden.length;
  }
  return puntos.some((punto, i) => i !== propio && punto >= 2 &&
    punto >= puntos[propio] * 1.8 && punto - puntos[propio] >= 1.5);
}

function casiIguales(a, b) {
  const [menor, mayor] = a.palabras.length <= b.palabras.length ? [a, b] : [b, a];
  if (menor.clave === mayor.clave) return true;
  if (menor.palabras.length < 4) return false;
  if (mayor.clave.includes(menor.clave)) return true;
  let coincidencias = 0, posicion = 0;
  for (const palabra of menor.palabras) {
    const siguiente = mayor.palabras.indexOf(palabra, posicion);
    if (siguiente < 0) continue;
    coincidencias++;
    posicion = siguiente + 1;
  }
  return coincidencias >= Math.ceil(menor.palabras.length * 0.88);
}

function gruposDe(frases, limite) {
  const secciones = Map.groupBy(frases, (frase) => frase.seccion);
  if (secciones.size > 1 && secciones.size <= limite) return [...secciones.values()];
  const hayPaginas = frases[0]?.pagina !== frases.at(-1)?.pagina;
  const primera = frases[0]?.pagina, ultima = frases.at(-1)?.pagina;
  return [...Map.groupBy(frases, (frase, i) => Math.floor(limite * (hayPaginas
    ? (frase.pagina - primera) / (ultima - primera + 1)
    : i / frases.length))).values()];
}

function sumarVector(centro, vector) {
  for (const [termino, peso] of vector) centro.set(termino, (centro.get(termino) || 0) + peso);
}

// La suma de similitudes coseno equivale al producto con la suma de vectores unitarios.
function centralidad(centro, vector, total) {
  let suma = 0;
  for (const [termino, peso] of vector) suma += centro.get(termino) * peso;
  return total > 1 ? Math.max(0, suma - 1) / (total - 1) : 0;
}

export function resumirFrases(entrada, largo = "medio", avance = () => {}) {
  avance(0);
  const candidatas = Array.from(recorrerFrases(entrada, true));
  const muestra = candidatas.filter((_, i) => i % Math.max(1, Math.floor(candidatas.length / 180)) === 0)
    .map(({ texto }) => texto.slice(0, 240)).join(" ");
  const alfabeto = alfabetos.map((patron) => ({ patron, total: (muestra.match(patron) || []).length }))
    .sort((a, b) => b.total - a.total)[0].patron;
  const idioma = alfabeto === alfabetos[0] ? detectarPorPalabras(muestra) : null;
  const vaciasIdioma = vacias[idioma], sufijo = terminaciones[idioma];
  const frecuencias = new Map();
  const frases = [];
  avance(1);
  for (const [indice, frase] of candidatas.entries()) {
    const texto = frase.texto.normalize("NFC");
    const letras = texto.match(/\p{L}/gu) || [];
    if ((texto.match(alfabeto) || []).length <= letras.length / 2) continue;
    const palabras = texto.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
    if (idioma && idiomaDistinto(palabras, idioma)) continue;
    const vector = new Map();
    for (const palabra of palabras) {
      if (!/^\p{L}[\p{L}\p{M}]{2,}$/u.test(palabra) || vaciasIdioma?.has(palabra)) continue;
      const raiz = sufijo ? palabra.replace(sufijo, "") : palabra;
      const termino = raiz.length >= 3 ? raiz : palabra;
      vector.set(termino, 1);
    }
    if (!vector.size) continue;
    for (const termino of vector.keys()) frecuencias.set(termino, (frecuencias.get(termino) || 0) + 1);
    frases.push({ ...frase, indice, palabras, clave: " " + palabras.join(" ") + " ", vector });
  }
  avance(2);
  const base = cantidad[largo] || cantidad.medio;
  const limite = Math.min(30, base + Math.min(Math.ceil(base / 2), Math.floor(frases.length / 400)));
  const grupos = gruposDe(frases, limite);
  const global = new Map();
  for (const [termino, frecuencia] of frecuencias) {
    frecuencias.set(termino, Math.min(2, 1 + Math.log((frases.length + 1) / (frecuencia + 1))));
  }
  for (const frase of frases) {
    let norma = 0;
    for (const termino of frase.vector.keys()) norma += frecuencias.get(termino) ** 2;
    norma = Math.sqrt(norma);
    for (const termino of frase.vector.keys()) frase.vector.set(termino, frecuencias.get(termino) / norma);
    sumarVector(global, frase.vector);
  }
  for (const grupo of grupos) {
    const local = new Map();
    for (const frase of grupo) sumarVector(local, frase.vector);
    for (const frase of grupo) {
      const largo = frase.palabras.length;
      const longitud = Math.min(1, largo / 10, 42 / largo);
      const cita = citaBiblica.test(frase.texto) || /^[«“"].{75,}[»”"][.!?…]?$/u.test(frase.texto);
      const centro = 0.65 * centralidad(local, frase.vector, grupo.length) +
        0.35 * centralidad(global, frase.vector, frases.length);
      frase.puntos = (0.02 + centro) * longitud * (frase.primera ? 1.05 : 1) * (cita ? 0.65 : 1);
    }
    grupo.sort((a, b) => b.puntos - a.puntos);
  }
  const elegidas = [];
  const posiciones = grupos.map(() => 0);
  let quedan = true;
  while (elegidas.length < limite && quedan) {
    quedan = false;
    for (const [i, grupo] of grupos.entries()) {
      while (posiciones[i] < grupo.length) {
        const frase = grupo[posiciones[i]++];
        if (elegidas.some((otra) => casiIguales(frase, otra))) continue;
        elegidas.push(frase);
        quedan = true;
        break;
      }
      if (elegidas.length === limite) break;
    }
  }
  elegidas.sort((a, b) => a.indice - b.indice);
  return { idioma, frases: elegidas.map(({ texto }) => texto) };
}
