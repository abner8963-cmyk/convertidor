// pdf.js entrega constructPath como [operaciones, coordenadas, límites].
export function lineasWord({ OPS: O, Util }, { fnArray, argsArray }, transformacion) {
  const lineas = [], pila = [];
  const trazos = new Set([O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke]);
  const cierres = new Set([O.closeStroke, O.closeFillStroke, O.closeEOFillStroke]);
  let m = transformacion, caminos = [], camino;
  const punto = (d, i) => Util.applyTransform([d[i], d[i + 1]], m);
  const empezar = (p) => { camino = { puntos: [p], recto: true }; caminos.push(camino); };
  const agregar = (p) => { if (camino) camino.puntos.push(p); else empezar(p); };
  const cerrar = () => { if (camino) agregar(camino.puntos[0]); };
  const segmento = ([x, y], [xx, yy]) => {
    if (Math.abs(y - yy) <= 0.5 && Math.abs(x - xx) > 2)
      lineas.push({ horizontal: true, eje: (y + yy) / 2, ini: Math.min(x, xx), fin: Math.max(x, xx) });
    if (Math.abs(x - xx) <= 0.5 && Math.abs(y - yy) > 2)
      lineas.push({ horizontal: false, eje: (x + xx) / 2, ini: Math.min(y, yy), fin: Math.max(y, yy) });
  };
  for (const [k, op] of fnArray.entries()) {
    const a = argsArray[k];
    if (op === O.save || op === O.paintFormXObjectBegin) {
      pila.push(m);
      if (op === O.paintFormXObjectBegin && a?.[0]) m = Util.transform(m, a[0]);
    } else if (op === O.restore || op === O.paintFormXObjectEnd) m = pila.pop() || transformacion;
    else if (op === O.transform) m = Util.transform(m, a);
    else if (op === O.constructPath) {
      const [subs, d] = a;
      let i = 0;
      for (const sub of subs) {
        if (sub === O.rectangle) {
          const [x, y, w, h] = d.slice(i, i + 4);
          empezar(punto([x, y], 0));
          for (const p of [[x + w, y], [x + w, y + h], [x, y + h]]) agregar(punto(p, 0));
          cerrar();
          i += 4;
        } else if (sub === O.moveTo) { empezar(punto(d, i)); i += 2; }
        else if (sub === O.lineTo) { agregar(punto(d, i)); i += 2; }
        else if (sub === O.closePath) cerrar();
        else if (sub === O.curveTo || sub === O.curveTo2 || sub === O.curveTo3) {
          i += sub === O.curveTo ? 6 : 4;
          if (camino) agregar(null);
          agregar(punto(d, i - 2));
          camino.recto = false;
        }
      }
    } else if (trazos.has(op) || op === O.fill || op === O.eoFill || op === O.endPath) {
      if (cierres.has(op)) cerrar();
      if (op !== O.endPath) for (const { puntos, recto } of caminos) {
        const bordes = puntos.slice(1).map((p, i) => [puntos[i], p]);
        const esquinas = puntos.slice(0, 4);
        if (recto && (puntos.length === 4 || (puntos.length === 5 &&
            puntos[0].every((coord, i) => Math.abs(coord - puntos[4][i]) <= 0.5)))) {
          const xs = esquinas.map((p) => p[0]), ys = esquinas.map((p) => p[1]);
          const x = Math.min(...xs), xx = Math.max(...xs), y = Math.min(...ys), yy = Math.max(...ys);
          const caja = esquinas.every(([px, py], i) => {
            const [sx, sy] = esquinas[(i + 1) % 4];
            return Math.min(Math.abs(px - sx), Math.abs(py - sy)) <= 0.5;
          });
          if (caja && (xx - x < 2 || yy - y < 2)) {
            if (yy - y < 2) segmento([x, (y + yy) / 2], [xx, (y + yy) / 2]);
            if (xx - x < 2) segmento([(x + xx) / 2, y], [(x + xx) / 2, yy]);
            continue;
          }
          if (!trazos.has(op)) {
            if (!caja) continue;
            if (puntos.length === 4) bordes.push([esquinas[3], esquinas[0]]);
          }
        } else if (!trazos.has(op)) continue;
        for (const [p, q] of bordes) if (p && q) segmento(p, q);
      }
      caminos = []; camino = null;
    }
  }
  return lineas;
}

const TOL = 2;

function agruparEjes(lineas) {
  const ejes = [];
  for (const linea of lineas.sort((a, b) => a.eje - b.eje)) {
    const grupo = ejes.at(-1);
    if (grupo && linea.eje - grupo[0].eje <= TOL) grupo.push(linea);
    else ejes.push([linea]);
  }
  return ejes.flatMap((grupo) => {
    const eje = (grupo[0].eje + grupo.at(-1).eje) / 2, unidas = [];
    for (const { ini, fin } of grupo.sort((a, b) => a.ini - b.ini)) {
      const anterior = unidas.at(-1);
      if (anterior && ini <= anterior.fin + TOL) anterior.fin = Math.max(anterior.fin, fin);
      else unidas.push({ eje, ini, fin });
    }
    return unidas;
  });
}

function grupos(n) {
  const padres = Array.from({ length: n }, (_, i) => i);
  const raiz = (i) => {
    while (i !== padres[i]) { padres[i] = padres[padres[i]]; i = padres[i]; }
    return i;
  };
  return {
    unir(a, b) { padres[raiz(a)] = raiz(b); },
    separar() {
      const partes = new Map();
      for (let i = 0; i < n; i++) {
        const r = raiz(i);
        if (!partes.has(r)) partes.set(r, []);
        partes.get(r).push(i);
      }
      return [...partes.values()];
    },
  };
}

const cubre = (l, a, b = a) => l.ini - TOL <= a && l.fin + TOL >= b;

function componentes(lineas) {
  const hs = agruparEjes(lineas.filter((l) => l.horizontal));
  const vs = agruparEjes(lineas.filter((l) => !l.horizontal));
  const vecinosH = hs.map(() => []), vecinosV = vs.map(() => []);
  for (const [i, h] of hs.entries()) for (const [j, v] of vs.entries()) {
    if (v.eje > h.fin + TOL) break;
    if (cubre(h, v.eje) && cubre(v, h.eje)) { vecinosH[i].push(j); vecinosV[j].push(i); }
  }
  // Un borde de celda enlaza al menos dos bordes perpendiculares.
  const g = grupos(hs.length + vs.length);
  for (const [i, js] of vecinosH.entries()) if (js.length >= 2) {
    for (const j of js) if (vecinosV[j].length >= 2) g.unir(i, hs.length + j);
  }
  return g.separar().filter((ids) => ids.length >= 6).map((ids) => ({
    hs: ids.filter((i) => i < hs.length).map((i) => hs[i]),
    vs: ids.filter((i) => i >= hs.length).map((i) => vs[i - hs.length]),
  }));
}

function rejilla({ hs, vs }) {
  const cortes = (ls) => [...new Set(ls.map((l) => l.eje))].sort((a, b) => a - b);
  const xs = cortes(vs), ys = cortes(hs);
  const cols = xs.length - 1, filas = ys.length - 1;
  if (cols < 2 || filas < 2 || cols * filas > 10000) return null;
  const borde = (ls, eje, a, b) => ls.some((l) => l.eje === eje && cubre(l, a, b));
  if (![ys[0], ys.at(-1)].every((y) => borde(hs, y, xs[0], xs.at(-1))) ||
      ![xs[0], xs.at(-1)].every((x) => borde(vs, x, ys[0], ys.at(-1)))) return null;
  const g = grupos(cols * filas);
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    const i = f * cols + c;
    if (c && !borde(vs, xs[c], ys[f], ys[f + 1])) g.unir(i - 1, i);
    if (f && !borde(hs, ys[f], xs[c], xs[c + 1])) g.unir(i - cols, i);
  }
  const celdas = [];
  for (const ids of g.separar()) {
    const ff = ids.map((i) => Math.floor(i / cols)), cc = ids.map((i) => i % cols);
    const f = Math.min(...ff), c = Math.min(...cc);
    const alto = Math.max(...ff) - f + 1, span = Math.max(...cc) - c + 1;
    if (alto * span !== ids.length) return null;
    celdas.push({ f, c, alto, span, renglones: [] });
  }
  if (!celdas.some((c) => c.span < cols) || !celdas.some((c) => c.alto < filas)) return null;
  return { xs, ys, celdas };
}

function parrafosDeCelda(celda, alin) {
  const parrafos = [];
  const rs = celda.renglones.sort((a, b) => a.base - b.base || a.x0 - b.x0);
  let p, ant;
  for (const r of rs) {
    if (!ant || r.base - ant.base > Math.max(r.size, ant.size) * 1.6) {
      p = [];
      parrafos.push(p);
    } else if (!/\s$/.test(p.at(-1).t)) p.at(-1).t += " ";
    p.push(...r.trozos);
    ant = r;
  }
  return { parrafos, alin };
}

function limitesTexto({ t, textoPDF = t, x0, x1, size }) {
  // Los separadores añadidos por Word no tienen ancho en el PDF.
  const sinInicio = textoPDF.trimStart(), sinFin = textoPDF.trimEnd();
  const espacio = Math.min(size / 3, (x1 - x0) / textoPDF.length);
  return [x0 + (textoPDF.length - sinInicio.length) * espacio,
    x1 - (textoPDF.length - sinFin.length) * espacio];
}

function alineacionCelda({ renglones }, x0, x1) {
  const votos = new Set();
  for (const r of renglones) {
    const [izq, der] = r.limites;
    const a = izq - x0, b = x1 - der;
    const padding = Math.min((x1 - x0) / 4, Math.max(8, r.size * 0.6));
    if (Math.min(a, b) < -4 || a + b <= 2 * padding) continue;
    const diferencia = Math.abs(a - b);
    if (diferencia <= Math.max(4, 0.2 * (a + b))) votos.add("center");
    else if (diferencia > 8 && Math.min(a, b) <= padding) votos.add(a < b ? "left" : "right");
  }
  return votos.size === 1 ? votos.values().next().value : null;
}

function mayoriasDeColumna(celdas, medidas, columnas) {
  const primera = celdas.filter((c) => c.f === 0);
  const negrita = (c) => c.renglones.length && c.renglones.every((r) => r.trozos.every((t) => !t.t.trim() || t.negrita));
  const encabezado = primera.some((c) => c.span > 1) ||
    (primera.filter(negrita).length > primera.length / 2 && celdas.some((c) => c.f > 0 && c.renglones.length && !negrita(c)));
  const votos = Array.from({ length: columnas }, () => []);
  for (const [i, { f, c, span }] of celdas.entries()) {
    if (span === 1 && medidas[i] && (f > 0 || !encabezado)) votos[c].push(medidas[i]);
  }
  return votos.map((col) => ["left", "center", "right"].find((alin) =>
    col.filter((v) => v === alin).length > col.length / 2) ?? null);
}

// Los trozos con posición se guardan antes de juntar los de igual estilo.
export function separarTablasWord(lineas, renglones) {
  const rejillas = componentes(lineas).map(rejilla).filter(Boolean);
  if (!rejillas.length) return { tablas: [], fuera: renglones };
  const fuera = [];
  for (const r of renglones) {
    const porCelda = new Map(), resto = [];
    for (const t of r.posiciones) {
      const x = (t.x0 + t.x1) / 2, y = t.base - t.size / 2;
      let destino;
      for (const { xs, ys, celdas } of rejillas) {
        if (x < xs[0] || x >= xs.at(-1) || y < ys[0] || y >= ys.at(-1)) continue;
        destino = celdas.find(({ f, c, alto, span }) => x >= xs[c] && x < xs[c + span] && y >= ys[f] && y < ys[f + alto]);
        if (destino) break;
      }
      if (destino) {
        if (!porCelda.has(destino)) porCelda.set(destino, []);
        porCelda.get(destino).push(t);
      } else resto.push(t);
    }
    const fragmento = (ts) => {
      const trozos = ts.map(({ x0, x1, base, textoPDF, ...t }) => ({ ...t }));
      trozos[0].t = trozos[0].t.trimStart();
      return { ...r, x0: ts[0].x0, x1: Math.max(...ts.map((t) => t.x1)), trozos };
    };
    for (const [celda, ts] of porCelda) {
      const visibles = ts.filter((t) => t.t.trim());
      if (!visibles.length) continue;
      const extremos = visibles.map(limitesTexto);
      const delTexto = ts.slice(ts.indexOf(visibles[0]), ts.lastIndexOf(visibles.at(-1)) + 1);
      const renglon = fragmento(delTexto);
      renglon.trozos.at(-1).t = renglon.trozos.at(-1).t.trimEnd();
      renglon.limites = [Math.min(...extremos.map(([a]) => a)), Math.max(...extremos.map(([, b]) => b))];
      celda.renglones.push(renglon);
    }
    if (!porCelda.size) fuera.push(r);
    else if (resto.some((t) => t.t.trim())) fuera.push(fragmento(resto));
  }
  const tablas = rejillas.map(({ xs, ys, celdas }) => {
    const filas = ys.slice(1).map((y, f) => ({ alto: y - ys[f], celdas: [] }));
    const medidas = celdas.map((celda) => alineacionCelda(celda, xs[celda.c], xs[celda.c + celda.span]));
    const mayorias = mayoriasDeColumna(celdas, medidas, xs.length - 1);
    for (const [k, celda] of celdas.entries()) {
      const { f, c, alto, span } = celda;
      const alin = medidas[k] ?? (span === 1 && celda.renglones.length ? mayorias[c] : null);
      const contenido = parrafosDeCelda(celda, alin);
      for (let i = 0; i < alto; i++) filas[f + i].celdas.push({
        c, span, vmerge: alto === 1 ? null : i === 0 ? "restart" : "continue",
        ...(i === 0 ? contenido : { parrafos: [], alin: null }),
      });
    }
    for (const fila of filas) fila.celdas.sort((a, b) => a.c - b.c);
    return { tipo: "tabla", top: ys[0], fondo: ys.at(-1), x0: xs[0], x1: xs.at(-1),
      anchos: xs.slice(1).map((x, c) => x - xs[c]), filas };
  });
  return { tablas, fuera };
}
