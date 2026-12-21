# anydoc (WASM) contra PDF a Markdown actual (2026-12-21)

`@firecrawl/anydoc-wasm` 0.2.5, MIT. No usa red al convertir (su OCR «hosted» no se probó ni se usaría).
Scripts: `anydoc-banco.ts` (tiempos), `anydoc-peso.ts` (peso), `anydoc-comparar.ts` (conteos y cobertura contra `pdftotext`).
PDF públicos: un artículo de arXiv (inglés, dos columnas, 5 págs.), una ley federal mexicana (98 págs.) y un informe corto hecho con LibreOffice (títulos, listas anidadas, tabla).
La salida de la app se tomó de la página `pdf-a-markdown/` en Chrome.

## Peso y velocidad

| | anydoc | App actual |
| --- | ---: | ---: |
| Descarga extra | 2.9 MB gzip (1.9 MB brotli) | 0 (PDF.js ya está) |
| Arranque (`initSync`) | 9 ms | — |
| Ley, 98 págs. | 21.3 s, bloquea el hilo | 2.8 s |
| Artículo, 5 págs. | 0.14 s | 1.4 s |
| Informe, 3 págs. | 3 ms | 0.24 s |

## Calidad

| PDF | Motor | Títulos | Listas | Filas de tabla | Cobertura de texto |
| --- | --- | ---: | ---: | ---: | ---: |
| Ley | anydoc | 109 | 17 | 9 | 100.0 % |
| Ley | app | 34 | 56 | 100 | 99.7 % |
| Artículo | anydoc | 39 | 3 | 34 | 99.2 % |
| Artículo | app | 6 | 3 | 39 | 97.8 % |
| Informe | anydoc | 5 | 8 | 4 | 100.0 % |
| Informe | app | 1 | 11 | 3 | 100.0 % |

Lo que se ve al leer las salidas:
- anydoc marca mejor los títulos numerados del informe (`## 1. Ingresos`) y une las listas sin líneas vacías; la app los deja como lista numerada en negritas.
- anydoc deja encabezados y pies de página en el texto (96 líneas «N de 98» en la ley); la app los quita.
- anydoc convierte en títulos pedazos de fórmulas y la última línea del informe; la app también hace títulos falsos con las fórmulas de la ley.
- Tabla del informe: los dos se equivocan. anydoc junta celdas de dos columnas; la app pierde la fila de encabezados y la del total.
- Autores del artículo: la app los acomoda mejor (tabla con nombres y luego correo por autor); anydoc los mezcla en una línea.

## Decisión

No se integra en PDF a Markdown: no gana en calidad, suma 2.9 MB y es 7 veces más lento en un PDF largo.
Mejoras para la app que salieron de aquí: numerar títulos como `## 1. Ingresos` cuando el renglón es número + negritas, no perder la primera y última fila de tablas sin bordes, y quitar títulos hechos solo de fórmulas.
anydoc sí podría servir para una herramienta nueva «Word/Excel/PowerPoint/EPUB a Markdown»; eso no se midió aquí.
