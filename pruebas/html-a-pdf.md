# HTML a PDF: qué se pierde y qué se arregló (2026-12-21)

Banco: `pruebas/html-banco.ts` corre **el mismo módulo del servidor** (`servidor/src/html-pagina.js`) con `puppeteer-core` y Chrome local, sobre 13 páginas públicas, en los dos diseños. Compara el texto de la página con el del PDF (`pdftotext`), cuenta hojas y busca tablas o código que se salgan de la hoja. Los PDF se revisaron también a ojo (`pdftoppm`). No mide el navegador de Cloudflare (tiempos y memoria pueden ser distintos allá).

## Qué se perdía

1. **Modo «hojas»: tablas y código más anchos que la hoja se cortaban a la derecha.** Ejemplo: la tabla de países de Wikipedia (1,667 px en una hoja de 672 px) perdía casi la mitad de sus columnas; los bloques de código de Bootstrap se cortaban.
2. **Modo «hojas»: imágenes y filas partidas entre dos hojas.**
3. **Modo «una sola hoja larga»: salía en 2 hojas**, la segunda casi vacía. Causa: Chrome calcula las unidades `vh` contra el alto de la hoja del PDF, así que los elementos con `min-height: 100vh` crecían al imprimir y empujaban el final a otra hoja.

## Qué se cambió (`servidor/src/html-pagina.js`)

- Hojas: el código (`pre`, `code`) se parte en renglones; imágenes, figuras y filas de tabla no se parten entre hojas; las cajas con barra horizontal que contienen una tabla o código se abren.
- Hojas: si una tabla o bloque de código sigue sin caber, la página se imprime más chica (`scale` de `page.pdf`, mínimo 0.5). Solo cuentan tablas y código: menús y carruseles fuera de la hoja no encogen la página.
- Larga: antes de medir se congelan las medidas que dependen del alto de la ventana y se mide el fondo real de todos los elementos.
- La lógica sobre la página pasó de `html.js` a `html-pagina.js`, sin paquetes, para que el banco pruebe exactamente el mismo código.

## Antes y después

| Página | Hojas: antes → después | Larga: hojas antes → después |
| --- | --- | --- |
| Wikipedia, tabla ancha de países | columnas cortadas → completa (escala 0.5) | 2 → 2 (más alta que el tope de 19,000 px) |
| Bootstrap, código ancho | código cortado → completo | 2 → 1 |
| Ensayo de un sitio WordPress | bien → igual | 2 → **1** |
| gob.mx | bien → igual | 2 → 1 |
| MDN `details` | bien → igual | 2 → 1 |
| dev.to | bien → igual | 2 → 1 |
| Milenio | bien → igual | 2 → 1 |
| Wikipedia, artículo largo; react.dev; BBC; El País; GitHub | bien → igual (escala 1) | igual |

El porcentaje de palabras que da el banco sirve para comparar, no como medida absoluta: baja por menús responsivos, guiones y palabras partidas al copiar del PDF.

## Lo que sigue fallando

- Carruseles: solo sale la parte visible (es lo mismo que se ve en pantalla).
- Tablas de más de ~1,350 px: aun a escala 0.5 pueden cortar las últimas columnas.
- Páginas más altas que 19,000 px en modo larga salen en varias hojas (tope de Chrome).
- Una corrida de Milenio tardó más de 20 s en cargar: en sitios lentos sigue el límite de tiempo.
