#!/usr/bin/env python3
"""Fotos sintéticas de una hoja con las esquinas conocidas, para medir la detección de
«Escanear documento» (app.js) frente a jscanify (pruebas/escanear-banco.html).

No hay OpenCV: la perspectiva se resuelve con numpy (homografía inversa y muestreo
bilineal) y los efectos (sombra, desenfoque, dedo) con PIL. Las hojas son páginas reales
de PDF renderizadas con pdftoppm a 80 ppp; los fondos son procedurales.

Uso:
    python3 pruebas/escanear-sinteticas.py [--cantidad 48]

Escribe en .prueba-jscanify/sinteticas/:
    s00.jpg … s47.jpg
    esquinas.json   {semilla, fotos: [{archivo, w, h, fondo, pagina, dedo, giro, area, esquinas}]}

`esquinas` son las 4 esquinas de la hoja como fracción de la foto, en el orden de la
propia hoja: arriba-izq, arriba-der, abajo-der, abajo-izq. El banco las compara con las
del motor permitiendo cualquier giro cíclico (las dos devuelven el orden de la foto).
"""

import json
import math
import random
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / ".prueba-jscanify" / "sinteticas"
CACHE = RAIZ / ".prueba-jscanify" / "paginas"
PDFS = RAIZ / ".prueba-anydoc" / "pdf"

SEMILLA = 20261221

# Páginas reales de .prueba-anydoc/pdf (texto, tablas y paper). (archivo, página, tipo)
PAGINAS = [
    ("ley-coordinacion-fiscal.pdf", 5, "texto"),
    ("ley-coordinacion-fiscal.pdf", 40, "texto"),
    ("paper-arxiv.pdf", 1, "paper"),
    ("paper-arxiv.pdf", 3, "paper"),
    ("tablas.pdf", 1, "tablas"),
]

# Cuántas fotos de cada fondo. «mesa clara» es el caso difícil: el papel casi no se
# distingue de la mesa.
FONDOS = (
    ["madera"] * 11 + ["escritorio"] * 10 + ["tela"] * 9 + ["color"] * 9 + ["mesa"] * 9
)


# ------------------------------------------------------------------ páginas

def renderizar_paginas():
    """Renderiza una vez cada página a 80 ppp (como una foto de 680 px de ancho)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    salida = []
    for i, (pdf, pag, tipo) in enumerate(PAGINAS):
        destino = CACHE / f"p{i}-{Path(pdf).stem}-{pag}.png"
        if not destino.exists():
            subprocess.run(
                ["pdftoppm", "-r", "80", "-f", str(pag), "-l", str(pag),
                 "-png", "-singlefile", str(PDFS / pdf), str(destino.with_suffix(""))],
                check=True,
            )
        salida.append((destino, tipo))
    return salida


def leer_pagina(ruta):
    """La página como float32 (alto, ancho, 3)."""
    with Image.open(ruta) as im:
        return np.asarray(im.convert("RGB"), np.float32)


# ------------------------------------------------------------------ geometría

def homografia(de, a):
    """Matriz 3×3 que lleva los puntos «de» a los puntos «a» (en coordenadas de imagen)."""
    filas = []
    for (x, y), (u, v) in zip(de, a):
        filas.append([-x, -y, -1, 0, 0, 0, u * x, u * y, u])
        filas.append([0, 0, 0, -x, -y, -1, v * x, v * y, v])
    _, _, vt = np.linalg.svd(np.array(filas, np.float64))
    return vt[-1].reshape(3, 3)


def muestrear(img, sx, sy):
    """Muestreo bilineal de img (float32) en las coordenadas sx, sy (mismo tamaño)."""
    ph, pw = img.shape[:2]
    x = np.clip(sx, 0, pw - 1.001)
    y = np.clip(sy, 0, ph - 1.001)
    x0 = x.astype(np.int32)
    y0 = y.astype(np.int32)
    ax = (x - x0)[..., None]
    ay = (y - y0)[..., None]
    x1 = np.minimum(x0 + 1, pw - 1)
    y1 = np.minimum(y0 + 1, ph - 1)
    arriba = img[y0, x0] * (1 - ax) + img[y0, x1] * ax
    abajo = img[y1, x0] * (1 - ax) + img[y1, x1] * ax
    return arriba * (1 - ay) + abajo * ay


def deformar(pagina, quad, W, H):
    """La página doblada al cuadrilátero, recortada a su caja envolvente dentro de la foto."""
    ph, pw = pagina.shape[:2]
    inv = np.linalg.inv(homografia([(0, 0), (pw, 0), (pw, ph), (0, ph)], quad))
    x0 = max(0, int(math.floor(quad[:, 0].min())) - 1)
    x1 = min(W, int(math.ceil(quad[:, 0].max())) + 2)
    y0 = max(0, int(math.floor(quad[:, 1].min())) - 1)
    y1 = min(H, int(math.ceil(quad[:, 1].max())) + 2)
    xs = np.arange(x0, x1, dtype=np.float64)[None, :]
    ys = np.arange(y0, y1, dtype=np.float64)[:, None]
    den = inv[2, 0] * xs + inv[2, 1] * ys + inv[2, 2]
    sx = (inv[0, 0] * xs + inv[0, 1] * ys + inv[0, 2]) / den
    sy = (inv[1, 0] * xs + inv[1, 1] * ys + inv[1, 2]) / den
    return muestrear(pagina, sx, sy), (x0, y0, x1, y1)


def convexo(q):
    """True si los 4 puntos, en orden, forman un cuadrilátero convexo."""
    signos = []
    for i in range(4):
        a, b, c = q[i], q[(i + 1) % 4], q[(i + 2) % 4]
        signos.append((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]))
    return all(s > 0 for s in signos) or all(s < 0 for s in signos)


def area_poligono(q):
    x, y = q[:, 0], q[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


def cuadrilatero(pw, ph, W, H, rng, area):
    """Esquinas de la hoja (px de la foto): giro ±25°, inclinación en perspectiva, entre
    35 y 85 % del área de la foto y siempre dentro del cuadro."""
    for _ in range(400):
        k = math.sqrt(area * W * H / (pw * ph))
        q = np.array([[-pw / 2, -ph / 2], [pw / 2, -ph / 2],
                      [pw / 2, ph / 2], [-pw / 2, ph / 2]], np.float64) * k
        # perspectiva: los lados de arriba y abajo no miden lo mismo, ni los laterales
        arriba, abajo = 1 + rng.uniform(-0.15, 0.15), 1 + rng.uniform(-0.15, 0.15)
        izq, der = 1 + rng.uniform(-0.10, 0.10), 1 + rng.uniform(-0.10, 0.10)
        q[0, 0] *= arriba; q[1, 0] *= arriba; q[2, 0] *= abajo; q[3, 0] *= abajo
        q[0, 1] *= izq; q[3, 1] *= izq; q[1, 1] *= der; q[2, 1] *= der
        giro = math.radians(rng.uniform(-25, 25))
        c, s = math.cos(giro), math.sin(giro)
        q = q @ np.array([[c, -s], [s, c]])
        if not convexo(q):
            continue
        # achicar si no cabe (con 3 % de margen a la orilla de la foto)
        m = 0.03 * min(W, H)
        for _ in range(6):
            ancho = q[:, 0].max() - q[:, 0].min()
            alto = q[:, 1].max() - q[:, 1].min()
            f = min((W - 2 * m) / ancho, (H - 2 * m) / alto, 1.0)
            if f >= 0.999:
                break
            q *= f
        # centrar con algo de libertad, sin salirse del cuadro
        ancho = q[:, 0].max() - q[:, 0].min()
        alto = q[:, 1].max() - q[:, 1].min()
        libre_x = max(0.0, (W - 2 * m - ancho) / 2)
        libre_y = max(0.0, (H - 2 * m - alto) / 2)
        q += [W / 2 - (q[:, 0].min() + q[:, 0].max()) / 2 + rng.uniform(-1, 1) * libre_x,
              H / 2 - (q[:, 1].min() + q[:, 1].max()) / 2 + rng.uniform(-1, 1) * libre_y]
        if q[:, 0].min() < m or q[:, 1].min() < m or q[:, 0].max() > W - m or q[:, 1].max() > H - m:
            continue
        # si al encajarla en la foto quedó fuera del 32–88 %, se prueba otra vez
        if not 0.32 <= area_poligono(q) / (W * H) <= 0.88:
            continue
        return q, math.degrees(giro)
    raise RuntimeError("No se pudo acomodar la hoja")


# ------------------------------------------------------------------ fondos

def ruido_suave(rng, W, H, celdas=9):
    """Ruido de baja frecuencia en 0..1 (nubes de textura)."""
    filas = max(3, round(celdas * H / W))
    chico = rng.normal(0.5, 0.22, (filas, celdas))
    im = Image.fromarray((np.clip(chico, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.resize((W, H), Image.BICUBIC), np.float32) / 255


def fondo_madera(rng, W, H):
    base = np.array([148, 106, 68], np.float32) * rng.uniform(0.78, 1.12)
    x = np.arange(W, dtype=np.float32)[None, :]
    y = np.arange(H, dtype=np.float32)[:, None]
    # vetas: ondas alargadas en una dirección, con ondulación
    fase = rng.uniform(0, 6.28)
    veta = np.sin(x * rng.uniform(0.010, 0.028) + 2.4 * np.sin(y * rng.uniform(0.0015, 0.004) + fase))
    veta += 0.45 * np.sin(x * rng.uniform(0.07, 0.15) + y * 0.002)
    tono = 0.80 + 0.20 * (veta * 0.5 + 0.5)
    img = base[None, None, :] * tono[..., None]
    img *= (0.88 + 0.24 * ruido_suave(rng, W, H, 6))[..., None]
    img += rng.normal(0, 3.5, (H, W, 1))
    return img


def fondo_escritorio(rng, W, H):
    base = np.array([38, 40, 46], np.float32) * rng.uniform(0.8, 1.25)
    img = np.ones((H, W, 3), np.float32) * base[None, None, :]
    img *= (0.85 + 0.3 * ruido_suave(rng, W, H, 7))[..., None]
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for _ in range(int(rng.integers(2, 6))):   # rayones y polvo
        x0, y0 = rng.uniform(0, W), rng.uniform(0, H)
        largo = rng.uniform(40, 260)
        ang = rng.uniform(0, math.pi)
        gris = int(rng.integers(70, 120))
        d.line([(x0, y0), (x0 + largo * math.cos(ang), y0 + largo * math.sin(ang))],
               fill=(gris, gris, gris + 4), width=int(rng.integers(1, 3)))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.7)), np.float32)


def fondo_mesa(rng, W, H):
    """Mesa clara casi blanca: el caso difícil."""
    base = np.array([231, 228, 219], np.float32) * rng.uniform(0.94, 1.03)
    img = np.ones((H, W, 3), np.float32) * base[None, None, :]
    img *= (0.95 + 0.10 * ruido_suave(rng, W, H, 5))[..., None]   # manchas suaves
    img += rng.normal(0, 1.8, (H, W, 1))
    return img


def fondo_tela(rng, W, H):
    x = np.arange(W, dtype=np.float32)[None, :]
    y = np.arange(H, dtype=np.float32)[:, None]
    ang = rng.uniform(0, math.pi)
    u = x * math.cos(ang) + y * math.sin(ang)
    v = -x * math.sin(ang) + y * math.cos(ang)
    trama = 0.5 + 0.5 * np.sin(u * rng.uniform(0.09, 0.22)) * np.sin(v * rng.uniform(0.09, 0.22))
    a = np.array([rng.integers(30, 120), rng.integers(40, 120), rng.integers(60, 150)], np.float32)
    b = a * rng.uniform(0.45, 0.8) + 25
    img = a[None, None, :] * trama[..., None] + b[None, None, :] * (1 - trama[..., None])
    img *= (0.9 + 0.2 * ruido_suave(rng, W, H, 12))[..., None]
    img += rng.normal(0, 3, (H, W, 1))
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)), np.float32)


def fondo_color(rng, W, H):
    """Fondo de color liso (azul, verde, vino…) con degradado."""
    while True:
        col = np.array([rng.integers(0, 256) for _ in range(3)], np.float32)
        if col.max() > 40 and (col.max() - col.min()) > 35:   # que tenga color de verdad
            break
    img = np.ones((H, W, 3), np.float32) * col[None, None, :] * rng.uniform(0.75, 1.15)
    img *= (0.9 + 0.2 * ruido_suave(rng, W, H, 4))[..., None]
    img += rng.normal(0, 2.5, (H, W, 1))
    return img


FONDOS_FN = {
    "madera": fondo_madera,
    "escritorio": fondo_escritorio,
    "mesa": fondo_mesa,
    "tela": fondo_tela,
    "color": fondo_color,
}


def degradado_luz(rng, W, H):
    """Multiplicador de luz (0.80 a 1.18) en una dirección al azar."""
    ang = rng.uniform(0, 2 * math.pi)
    x = np.linspace(-1, 1, W, dtype=np.float32)[None, :] * math.cos(ang)
    y = np.linspace(-1, 1, H, dtype=np.float32)[:, None] * math.sin(ang)
    t = (x + y) / (abs(math.cos(ang)) + abs(math.sin(ang)) + 1e-6)
    return 0.99 + rng.uniform(0.10, 0.18) * t


def mascara_poligono(quad, W, H):
    """Máscara suave (0..1) del cuadrilátero, con el borde de ~1 px."""
    E = 2
    capa = Image.new("L", (W * E, H * E), 0)
    ImageDraw.Draw(capa).polygon([(float(x) * E, float(y) * E) for x, y in quad], fill=255)
    return np.asarray(capa.resize((W, H), Image.LANCZOS), np.float32)[..., None] / 255


def sombra_de_hoja(foto, quad, rng, W, H):
    """Oscurece el fondo alrededor de la hoja (sombra suave corrida hacia un lado)."""
    capa = Image.new("L", (W, H), 0)
    ImageDraw.Draw(capa).polygon([(float(x), float(y)) for x, y in quad], fill=255)
    dx, dy = rng.uniform(5, 20), rng.uniform(5, 20)
    capa = capa.transform(capa.size, Image.AFFINE, (1, 0, -dx, 0, 1, -dy), resample=Image.BILINEAR)
    capa = capa.filter(ImageFilter.GaussianBlur(rng.uniform(6, 16)))
    s = np.asarray(capa, np.float32)[..., None] / 255
    foto *= (1 - rng.uniform(0.22, 0.45) * s)


def poner_dedo(im, quad, rng):
    """Un dedo (óvalo color piel) tapando parte de una orilla de la hoja."""
    W, H = im.size
    i = rng.randrange(4)
    p, q = quad[i], quad[(i + 1) % 4]
    t = rng.uniform(0.3, 0.7)
    cx, cy = p + (q - p) * t
    centro = quad.mean(axis=0)
    ux, uy = centro[0] - cx, centro[1] - cy
    n = math.hypot(ux, uy) or 1
    ux, uy = ux / n, uy / n
    ancho = rng.uniform(0.035, 0.055) * min(W, H)
    largo = ancho * rng.uniform(2.0, 3.0)
    # el dedo entra desde afuera: su centro queda un poco afuera de la orilla
    cx, cy = cx - ux * ancho * 0.7, cy - uy * ancho * 0.7
    piel = np.array([rng.randrange(150, 235), rng.randrange(105, 190), rng.randrange(80, 165)], np.float32)

    def ovalo(semiejes, color, alfa):
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pts = []
        for k in range(48):
            a = 2 * math.pi * k / 48
            # el semieje largo va por (ux, uy); el corto, perpendicular
            pts.append((cx + semiejes[0] * math.cos(a) * ux - semiejes[1] * math.sin(a) * uy,
                        cy + semiejes[0] * math.cos(a) * uy + semiejes[1] * math.sin(a) * ux))
        ImageDraw.Draw(capa).polygon(pts, fill=(int(color[0]), int(color[1]), int(color[2]), alfa))
        return capa

    capa = ovalo((largo, ancho), piel, 255)
    # brillo en el centro del dedo, como la luz sobre la piel
    capa = Image.alpha_composite(capa, ovalo((largo * 0.7, ancho * 0.5),
                                             np.clip(piel * 1.08 + 8, 0, 255), 90))
    capa = capa.filter(ImageFilter.GaussianBlur(2.2))
    return Image.alpha_composite(im.convert("RGBA"), capa).convert("RGB")


# ------------------------------------------------------------------ una foto

def hacer_foto(i, rng, rng_np, paginas, fondo, cantidad):
    if rng.random() < 0.5:
        W, H = 1600, 1200
    else:
        W, H = 1200, 1600
    ruta, tipo = paginas[i % len(paginas)]
    pagina = leer_pagina(ruta)
    ph, pw = pagina.shape[:2]

    foto = FONDOS_FN[fondo](rng_np, W, H)
    foto *= degradado_luz(rng_np, W, H)[..., None]

    area = rng.uniform(0.35, 0.85)
    quad, giro = cuadrilatero(pw, ph, W, H, rng, area)
    sombra_de_hoja(foto, quad, rng_np, W, H)

    parche, (x0, y0, x1, y1) = deformar(pagina, quad, W, H)
    # la luz del papel también es desigual: más claro del lado de la lámpara
    ys = np.arange(y0, y1, dtype=np.float32)[:, None, None]
    xs = np.arange(x0, x1, dtype=np.float32)[None, :, None]
    ang = rng.uniform(0, 2 * math.pi)
    luz = 1 + 0.12 * ((xs / W - 0.5) * math.cos(ang) + (ys / H - 0.5) * math.sin(ang)) * 2
    parche = np.clip(parche * luz, 0, 255)
    # un pelín de tinta corrida por el muestreo: el papel no es perfecto
    parche += rng_np.normal(0, 1.2, parche.shape).astype(np.float32)

    a = mascara_poligono(quad, W, H)[y0:y1, x0:x1]
    foto[y0:y1, x0:x1] = foto[y0:y1, x0:x1] * (1 - a) + parche * a

    # viñeta suave
    xx = np.linspace(-1, 1, W, dtype=np.float32)[None, :]
    yy = np.linspace(-1, 1, H, dtype=np.float32)[:, None]
    foto *= (1 - rng.uniform(0.05, 0.14) * (xx * xx + yy * yy) / 2)[..., None]

    im = Image.fromarray(np.clip(foto, 0, 255).astype(np.uint8))
    dedo = rng.random() < 0.22
    if dedo:
        im = poner_dedo(im, quad, rng)

    im = im.filter(ImageFilter.GaussianBlur(rng.uniform(0.4, 1.1)))
    arreglo = np.asarray(im, np.float32) + rng_np.normal(0, rng.uniform(2.0, 5.0), (H, W, 1))
    im = Image.fromarray(np.clip(arreglo, 0, 255).astype(np.uint8))

    SALIDA.mkdir(parents=True, exist_ok=True)
    archivo = f"s{i:02d}.jpg"
    im.save(SALIDA / archivo, "JPEG", quality=rng.randrange(72, 90), optimize=True)

    return {
        "archivo": archivo,
        "w": W,
        "h": H,
        "fondo": fondo,
        "pagina": tipo,
        "dedo": dedo,
        "giro": round(giro, 1),
        "area": round(float(area_poligono(quad) / (W * H)), 3),
        "esquinas": [[round(float(x) / W, 5), round(float(y) / H, 5)] for x, y in quad],
    }


def main():
    cantidad = 48
    if "--cantidad" in sys.argv:
        cantidad = int(sys.argv[sys.argv.index("--cantidad") + 1])

    rng = random.Random(SEMILLA)
    rng_np = np.random.default_rng(SEMILLA)
    paginas = renderizar_paginas()
    fondos = (FONDOS * ((cantidad + len(FONDOS) - 1) // len(FONDOS)))[:cantidad]
    rng.shuffle(fondos)

    fotos = []
    for i, fondo in enumerate(fondos):
        datos = hacer_foto(i, rng, rng_np, paginas, fondo, cantidad)
        fotos.append(datos)
        print(f"  {datos['archivo']}  {datos['fondo']:<11} {datos['pagina']:<7} "
              f"giro {datos['giro']:>6}°  área {datos['area']:.2f}"
              f"{'  dedo' if datos['dedo'] else ''}")

    (SALIDA / "esquinas.json").write_text(json.dumps(
        {"semilla": SEMILLA, "cantidad": len(fotos), "fotos": fotos},
        ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"\n{len(fotos)} fotos y esquinas.json en {SALIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
