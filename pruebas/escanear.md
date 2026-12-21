# jscanify contra la detección de hoja de «Escanear documento» (2026-12-21)

jscanify 1.4.3 (MIT) con su OpenCV.js (Apache-2.0): 8.98 MB, 2.74 MiB gzip, 1.95 MiB brotli; tarda unos 780 ms en arrancar en Chrome de escritorio.
Scripts: `escanear-sinteticas.py` (48 fotos con esquinas conocidas, semilla fija), `escanear-banco.html`/`.mjs` (corre en Chrome; usa `detectarHoja` tal como está en `app.js`) y `escanear-resumen.ts`.
Acierto = las 4 esquinas con error < 2 % de la diagonal.

## Fotos sintéticas (48)

| Fondo | Fotos | App (500 px) | jscanify 500 px | jscanify 1000 px |
| --- | ---: | ---: | ---: | ---: |
| Madera | 11 | 11 | 11 | 11 |
| Escritorio oscuro | 10 | 10 | 9 | 9 |
| Tela | 9 | 8 | 9 | 9 |
| Color | 9 | 9 | 8 | 8 |
| Mesa casi blanca | 9 | **0** | **6** | 4 |
| **Total** | 48 | **38 (79 %)** | **43 (90 %)** | 41 (85 %) |
| Con dedo tapando una orilla | 9 | 7 | 6 | 6 |
| Tiempo por foto (mediana) | | 23 ms | 17 ms | 59 ms |

Error mediano cuando acierta: app 0.26 %, jscanify 0.20 % (500 px) y 0.09 % (1000 px).

## Fotos reales (las 10 de ejemplo de jscanify, sin esquinas conocidas)

Revisadas a ojo: los dos encuentran la hoja en las 10. En `test10.jpg` (formulario girado) jscanify se sale de la hoja y la app no; en `test4.JPG` jscanify queda un poco corto en una orilla. En las otras 8 coinciden.

## Decisión

No se integra: en fotos reales no es mejor, empeora con dedos y suma 2.7 MiB que hay que bajar antes de escanear.
Su única ventaja es la mesa casi blanca, donde la app falla siempre porque busca «la mancha de papel»: si el fondo es del mismo color que la hoja, la mancha es toda la foto.
Mejora para la app que salió de aquí: cuando la mancha toque casi toda la orilla de la foto, buscar la hoja por bordes (gradiente) en lugar de por color, sin OpenCV.
