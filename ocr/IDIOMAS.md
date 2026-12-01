# Modelos y fuente del OCR

## Modelos LSTM

Tesseract.js 7.0.0 usa OEM 1. Los cuatro archivos son de la variante `4.0.0_best_int` distribuida por `@tesseract.js-data/<idioma>@1.0.0`, derivada de los modelos `tessdata_best` y cuantizada a enteros. Los modelos Tesseract se distribuyen bajo [Apache-2.0](traineddata.LICENSE). El directorio de [tessdata de Project Naptha](https://github.com/naptha/tessdata/tree/gh-pages/4.0.0_best_int) contiene la misma variante.

| Idioma | Origen | Bytes del gzip | SHA-256 del gzip |
|---|---|---:|---|
| Español | [spa](https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa@1.0.0/4.0.0_best_int/spa.traineddata.gz) | 2 100 190 | `40be52f97b5d4eb7460073dc1f94cd546b27150333c0bf854ed7e7132db6bceb` |
| Inglés | [eng](https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz) | 2 952 873 | `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91` |
| Griego antiguo | [grc](https://cdn.jsdelivr.net/npm/@tesseract.js-data/grc@1.0.0/4.0.0_best_int/grc.traineddata.gz) | 1 091 626 | `5900b2bf126da1d98f3d5aabeea871f3e7386323ee6292be069bc7ed2b6a15cf` |
| Hebreo | [heb](https://cdn.jsdelivr.net/npm/@tesseract.js-data/heb@1.0.0/4.0.0_best_int/heb.traineddata.gz) | 580 576 | `9c70b524200dae77fb25e3567566eee600ccbcae9aeb89722990ccae0e84e805` |

Comparación de `spa.traineddata` **descomprimido** con los modelos originales etiquetados como 4.1.0. El gzip local coincide byte por byte con el paquete `best_int`, al igual que el de inglés.

| Variante | Bytes descomprimidos | SHA-256 descomprimido |
|---|---:|---|
| Local y `4.0.0_best_int` | 3 379 457 | `0062377729b81cc268b1822f09eb1c08c09f3f7f1c6b422540b51555a7eeea70` |
| [tessdata](https://github.com/tesseract-ocr/tessdata/blob/4.1.0/spa.traineddata) | 18 256 019 | `0b0fcbb4665189e01ab8019e591f014dd7260460de072543edd4b2cb4ede7c96` |
| [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast/blob/4.1.0/spa.traineddata) | 2 294 433 | `6f2e04d02774a18f01bed44b1111f2cd7f3ba7ac9dc4373cd3f898a40ea6b464` |
| [tessdata_best](https://github.com/tesseract-ocr/tessdata_best/blob/4.1.0/spa.traineddata) | 13 570 187 | `e2c1ffdad8b30f26c45d4017a9183d3a7f9aa69e59918be4f88b126fac99ab2c` |

## Fuente de la capa invisible

`navaja-ocr.woff` es una fuente TrueType en contenedor WOFF, de 70 696 bytes, bajo SIL Open Font License 1.1. Combina las instancias Regular (`wght=400`, `wdth=100`) de Noto Sans para latín y griego politónico y Noto Sans Hebrew para hebreo, incluidas las marcas vocálicas. Se recortaron las coberturas con FontTools, se quitaron las instrucciones de ajuste a píxel y las tablas de sustitución y posicionamiento, y se renombró a Navaja OCR. El PDF incorpora un subconjunto adicional con los glifos usados. [Noto Sans original](https://github.com/google/fonts/tree/2984c575fdce412ee02b2baaba67672b9a9434d8/ofl/notosans), [Noto Sans Hebrew original](https://github.com/google/fonts/tree/4c1913251a6dd1ba34a6ef4b7a630178d01b88ff/ofl/notosanshebrew), [licencia Noto Sans](NotoSans.OFL.txt), [licencia Noto Sans Hebrew](NotoSansHebrew.OFL.txt).

- `navaja-ocr.woff` · SHA-256 `1b050f49ab2ead94c042a8ce668880bd8b275ba7f84dc06a045af6938bf4a71c`
- `fontkit-1.1.1.min.js` · 758 440 bytes · SHA-256 `d8df561b9fba98e24f2e5130e40948809281bbbc55a20c412359f1a0a5eb35a6`. [Distribución UMD de @pdf-lib/fontkit 1.1.1](https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js), [licencia MIT](fontkit.LICENSE).
