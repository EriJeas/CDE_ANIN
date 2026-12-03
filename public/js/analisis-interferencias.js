/*
 * ANALISIS DE INTERFERENCIAS (v1.470) — el modulo «Interferencias integrales», rehecho
 * ===========================================================================
 * Lo pidio Erick: que el visor haga SOLO el analisis de interferencias de todo el federado, que antes de calcular el
 * decida que no entra, y que lo entregue como un dashboard con la matriz de interferencias por especialidad. Lo que
 * fallaba en el calculo anterior (integral.js, que sigue ahi como «Cálculo anterior (por familias)»):
 *
 *  1. TOPE DE ELEMENTOS. El motor de «Interferencias por conjuntos» tiene un tope de elementos por conjunto; un hospital se pasa. Aqui
 *     el federado se reparte en ZONAS del espacio (cortes por la mediana, como un arbol k-d) y cada zona se calcula
 *     sola. Un elemento que cruza un corte entra en las dos zonas, y cada pareja de piezas se mide en UNA sola: la que
 *     contiene la esquina minima de la caja donde se solapan (las zonas son semiabiertas, asi que esa esquina cae en
 *     una y solo una, y esa zona contiene a los dos elementos). Sin tope y sin contar dos veces.
 *  2. CATEGORIAS MAL LEIDAS. El motor trabaja con las HOJAS del arbol (la geometria) y el indice clasifica ELEMENTOS:
 *     buscar la hoja en el indice no la encontraba. Aqui cada pieza se asigna a su elemento (el antecesor mas cercano
 *     que tiene categoria en el indice, el mismo indice de «Visor con filtros») ANTES de calcular, y todo -filtro,
 *     matriz, graficos, lista- usa ese elemento.
 *  3. ELEGIR FAMILIA POR FAMILIA. Lo que no entra se decide por CATEGORIAS (decenas), con las tipicas que no aportan ya
 *     desmarcadas (armaduras, ejes, niveles, ambientes, anotaciones, mobiliario...), por familias y tipos con buscador
 *     y reglas de texto, por modelo, y por PAREJAS de especialidades (la matriz de casillas). Se recuerda por federado
 *     (prefijo «visor.», que ajustes.js sincroniza con el servidor: te sigue de un equipo a otro).
 *  4. EL RESULTADO NO SE ENTENDIA. Ahora: cifras, la matriz por especialidad, graficos que filtran (y se amplian), la
 *     lista por criticidad, Excel, y el resumen y las prioridades de la IA.
 *
 * LO QUE NO SE HACE: un motor nuevo. La fase fina es la de siempre (confirmaPorGeometria: triangulo contra triangulo,
 * con su presupuesto), las cajas de las piezas las arma collectBoxes y la criticidad es la de integral.js.
 */

/* ===================== 1. PURO (probado en seco) ===================== */

const AX_SIN_CAT = '(sin categoría)';
const AX_SIN_FAM = '(sin familia)';
const AX_SIN_TIP = '(sin tipo)';
const AX_SIN_NIV = '(sin nivel)';
const AX_SIN_MOD = '(sin modelo)';
const AX_ZONA_MAX = 4000;        // elementos por zona (cada zona estrena el presupuesto de triangulos del motor)
const AX_PROF_MAX = 24;          // cortes como mucho (2^24 zonas: nunca se llega)
const AX_FILAS_MAX = 20000;      // lo que se guarda en el servidor (las mas graves primero)
const AX_PAG = 100;              // filas por pagina en la lista
const AX_CRIT_ORDEN = { grave: 0, media: 1, leve: 2 };
const AX_CRIT_TXT = { grave: 'Grave', media: 'Media', leve: 'Leve' };
const AX_CRIT_ICO = { grave: '▲', media: '◆', leve: '●' };
const AX_MOTIVO = { 'sin-malla': 'sin malla cargada', 'malla-grande': 'malla demasiado grande', presupuesto: 'sin cupo de calculo' };

/* Lo que casi nunca se quiere chocar: sale desmarcado la primera vez (se puede volver a marcar). Sin tildes, minusculas. */
const AX_SUGERIDAS = [
  /armadura|refuerzo|rebar|reinforc/,
  /^ejes?$|rejilla|^grids?$/,
  /^niveles?$|^levels?$/,
  /habitaci|^rooms?$|espacio|^spaces?$|^areas?$|zona/,
  /anotaci|etiqueta|^tags?\b|cota|dimension|texto|^text/,
  /^lineas?\b|^lines?\b|lineas de/,
  /camara|^vistas?$|^views?$|plano de referencia|reference plane|sheet/,
  /topograf|emplazamiento|toposol|terreno|^site$/,
  /analitic|analytical/,
  /mobiliario|furniture|mueble/,
  /senal|signage/,
  /elementos? de detalle|detail item/,
  /^masa$|^mass$/,
];

function axNorm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

/** La categoria es de las que se sugiere dejar fuera. Pura. */
function axSugerida(cat) {
  if (!cat || cat === AX_SIN_CAT) return true;
  const t = axNorm(cat);
  return AX_SUGERIDAS.some(r => r.test(t));
}

/* Codigos de especialidad que se reconocen sueltos en un nombre de archivo (si no van tras MD-). */
const AX_ESP_CONOCIDAS = new Set(['AR', 'ARQ', 'ES', 'EST', 'ST', 'IS', 'SAN', 'PL', 'IE', 'IEE', 'EL', 'ELE', 'EE', 'IM', 'MEC',
  'ME', 'HVAC', 'IC', 'CO', 'COM', 'TEL', 'TC', 'IT', 'IG', 'GM', 'GAS', 'ACI', 'PCI', 'FS', 'EQ', 'EQU', 'SEG', 'TOP']);
const AX_ORDEN_ESP = ['AR', 'ARQ', 'ES', 'EST', 'ST', 'IS', 'SAN', 'PL', 'IE', 'IEE', 'EL', 'ELE', 'EE', 'IM', 'MEC', 'ME', 'HVAC',
  'IC', 'CO', 'COM', 'TEL', 'TC', 'IT', 'IG', 'GM', 'GAS', 'ACI', 'PCI', 'FS', 'EQ', 'EQU'];

/** La especialidad que dice el nombre de un modelo (…-ZZ-MD-IS-…, MD-ARQ-…, o un codigo suelto conocido). Pura. */
function axEspecialidad(nombre) {
  const s = String(nombre || '').replace(/\.(nwc|nwd|nwf|rvt|ifc|dwg|dgn)\b.*$/i, '');
  let m = /-ZZ-MD-([A-Za-z]{2,4})(?=-|$)/.exec(s);
  if (m) return m[1].toUpperCase();
  m = /(?:^|[-_ ])(?:MD|M3|M2|MC|MOD)[-_ ]([A-Za-z]{2,4})(?=[-_ ]|$)/.exec(s);
  if (m) return m[1].toUpperCase();
  for (const t of s.toUpperCase().split(/[-_ .]+/)) if (AX_ESP_CONOCIDAS.has(t)) return t;
  // v1.476: nombre de 7 campos o mas (Proyecto-Originador-Volumen-Nivel-Tipo-ESPECIALIDAD-…-Numero) con un codigo que no
  // esta en la lista (CIV, EME, PDR…): la especialidad es el sexto campo; el numero solo distingue sus modelos
  const c = s.split('-');
  if (c.length >= 7 && /^[A-Za-z][A-Za-z0-9]{1,3}$/.test(c[4]) && /^[A-Za-z]{2,4}$/.test(c[5]) && !/^(Z+|X+)$/i.test(c[5])) return c[5].toUpperCase();
  return s.slice(0, 14) || AX_SIN_MOD;
}

/** Orden de las especialidades: arquitectura, estructuras, instalaciones; lo demas, alfabetico. Pura. */
function axCmpEsp(a, b) {
  const ia = AX_ORDEN_ESP.indexOf(a), ib = AX_ORDEN_ESP.indexOf(b);
  if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  return a < b ? -1 : a > b ? 1 : 0;
}
/** La pareja de especialidades, siempre en el mismo orden ("AR|IS"). Pura. */
function axPar(ea, eb) { return axCmpEsp(ea, eb) <= 0 ? ea + '|' + eb : eb + '|' + ea; }
/** La pareja de categorias, en orden ("Muros × Tuberías"). Pura. */
function axParCat(ca, cb) { return ca <= cb ? ca + ' × ' + cb : cb + ' × ' + ca; }

/** Criticidad: la de integral.js (grave / media / leve), con los codigos de especialidad. Pura. */
function axCriticidad(dM, ea, eb) {
  if (typeof iiCriticidad === 'function') return iiCriticidad(dM, ea, eb);
  const d = Number(dM) || 0, cruzada = ea !== eb;
  const est = /^(ST|ES|EST)$/.test(ea) || /^(ST|ES|EST)$/.test(eb);
  if ((cruzada && d >= 0.05) || (est && d >= 0.02)) return 'grave';
  if ((cruzada && d >= 0.01) || (!cruzada && d >= 0.05)) return 'media';
  return 'leve';
}

/** Orden de la lista: grave, media, leve; dentro, la que mas penetra primero. Pura. */
function axOrden(p, q) { return (AX_CRIT_ORDEN[p.c] - AX_CRIT_ORDEN[q.c]) || (q.d - p.d); }

/** Clave corta y estable de un federado: proyecto y nombres de sus modelos (sin version ni orden). Pura. */
function axFirma(proyecto, nombres) {
  const s = String(proyecto || '') + '#' + (nombres || []).map(n => String(n || '').replace(/\?.*$/, '')).sort().join('|');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** El perfil de la primera vez: las categorias sugeridas fuera y lo demas dentro. Pura. */
function axPerfilNuevo(categorias) {
  return { v: 1, esp: {}, modFuera: [], catFuera: (categorias || []).filter(axSugerida).sort(), famFuera: [], reglas: [],
           paresFuera: [], tol: 0.5, iaAuto: true };
}
/** Un perfil leido (del almacen o de otra version), con todos sus campos y bien formados. Pura. */
function axPerfilLimpio(p) {
  const arr = (x) => Array.isArray(x) ? x.filter(v => typeof v === 'string') : [];
  const q = p && typeof p === 'object' ? p : {};
  const esp = {};
  if (q.esp && typeof q.esp === 'object') for (const [k, v] of Object.entries(q.esp)) if (typeof v === 'string' && v.trim()) esp[k] = v.trim().toUpperCase().slice(0, 12);
  const tol = Number(q.tol);
  return { v: 1, esp, modFuera: arr(q.modFuera), catFuera: arr(q.catFuera), famFuera: arr(q.famFuera),
           reglas: (Array.isArray(q.reglas) ? q.reglas : []).filter(r => r && typeof r.txt === 'string' && r.txt.trim())
             .map(r => ({ campo: r.campo === 'tip' ? 'tip' : r.campo === 'cat' ? 'cat' : 'fam', txt: r.txt.trim().slice(0, 80) })),
           paresFuera: arr(q.paresFuera), tol: isFinite(tol) && tol >= 0 && tol <= 100 ? tol : 0.5, iaAuto: q.iaAuto !== false };
}

/** Lo que deja fuera un perfil: devuelve x -> '' (entra) o el motivo. x = { cat, fam, tip, mod }. Pura. */
function axExcluye(perfil) {
  const mf = new Set(perfil.modFuera || []), cf = new Set(perfil.catFuera || []), ff = new Set(perfil.famFuera || []);
  const reglas = (perfil.reglas || []).filter(r => r && r.txt).map(r => ({ campo: r.campo, t: axNorm(r.txt) })).filter(r => r.t);
  const cache = new Map(), reglasNom = reglas.filter(g => g.campo !== 'cat');
  return (x) => {
    if (mf.has(x.mod)) return 'modelo';
    if (cf.has(x.cat)) return 'categoria';
    if (ff.has(x.fam)) return 'familia';
    if (!reglas.length) return '';
    // v1.471: una regla de texto mira el NOMBRE del elemento, su familia y su tipo (en un NWD el texto que se ve en la lista
    // es el nombre, y la familia del indice puede decir otra cosa); la de categoria, la categoria
    const ck = x.cat + '\u0000' + x.fam + '\u0000' + x.tip;
    let r = cache.get(ck);
    if (r === undefined) {
      r = '';
      const ft = axNorm(x.fam + ' | ' + x.tip), ct = axNorm(x.cat);
      for (const g of reglas) if ((g.campo === 'cat' ? ct : ft).indexOf(g.t) >= 0) { r = 'regla'; break; }
      cache.set(ck, r);
    }
    if (r || !x.nom || !reglasNom.length) return r;
    const nt = axNorm(x.nom);
    for (const g of reglasNom) if (nt.indexOf(g.t) >= 0) return 'regla';
    return '';
  };
}
/** Como se lee una regla de texto. Pura. */
function axReglaTxt(r) { return (r.campo === 'cat' ? 'categoría' : 'nombre, familia o tipo') + ' contiene «' + r.txt + '»'; }
/** El perfil tiene reglas que miran el nombre del elemento. Pura. */
function axReglasDeNombre(perfil) { return ((perfil && perfil.reglas) || []).some(r => r && r.txt && r.campo !== 'cat'); }

/*
 * LAS ZONAS. caja: Float64Array con 6 numeros por elemento (x1 y1 z1 x2 y2 z2); els: los elementos a repartir.
 * Se corta por la mediana de los centros en el eje mas largo; a la izquierda va lo que EMPIEZA antes del corte y a la
 * derecha lo que TERMINA despues (los que lo cruzan, a las dos). Si un corte no reduce (todo cruza), se prueba otro eje;
 * si ninguno reduce, la zona se queda como esta. eps solo ensancha (nunca deja fuera a nadie). Pura.
 */
function axZonas(caja, els, max, profMax, eps) {
  const e0 = eps || 0, out = [];
  const pila = [{ lo: [-Infinity, -Infinity, -Infinity], hi: [Infinity, Infinity, Infinity], els, prof: 0 }];
  while (pila.length) {
    const z = pila.pop(), m = z.els.length;
    if (m <= max || z.prof >= profMax) { out.push(z); continue; }
    const ext = [0, 1, 2].map(e => {
      let a = Infinity, b = -Infinity;
      for (let j = 0; j < m; j++) { const i = z.els[j], c = (caja[i * 6 + e] + caja[i * 6 + 3 + e]) / 2; if (c < a) a = c; if (c > b) b = c; }
      return { e, d: b - a };
    }).sort((p, q) => q.d - p.d);
    let hecho = false;
    for (const { e, d } of ext) {
      if (!(d > 0)) break;
      const cs = new Float64Array(m);
      for (let j = 0; j < m; j++) { const i = z.els[j]; cs[j] = (caja[i * 6 + e] + caja[i * 6 + 3 + e]) / 2; }
      cs.sort();
      const s = cs[m >> 1];
      let nl = 0, nr = 0;
      for (let j = 0; j < m; j++) { const i = z.els[j]; if (caja[i * 6 + e] - e0 < s) nl++; if (caja[i * 6 + 3 + e] + e0 >= s) nr++; }
      if (Math.max(nl, nr) > m * 0.95) continue;
      const L = new Int32Array(nl), R = new Int32Array(nr);
      let a = 0, b = 0;
      for (let j = 0; j < m; j++) { const i = z.els[j]; if (caja[i * 6 + e] - e0 < s) L[a++] = i; if (caja[i * 6 + 3 + e] + e0 >= s) R[b++] = i; }
      const hiL = z.hi.slice(), loR = z.lo.slice();
      hiL[e] = s; loR[e] = s;
      pila.push({ lo: z.lo.slice(), hi: hiL, els: L, prof: z.prof + 1 }, { lo: loR, hi: z.hi.slice(), els: R, prof: z.prof + 1 });
      hecho = true;
      break;
    }
    if (!hecho) out.push(z);
  }
  return out;
}

/** El punto esta en la zona (semiabierta: el borde de abajo entra, el de arriba no). Pura. */
function axEnZona(z, x, y, w) { return x >= z.lo[0] && x < z.hi[0] && y >= z.lo[1] && y < z.hi[1] && w >= z.lo[2] && w < z.hi[2]; }

/*
 * Las parejas de piezas de UNA zona: la rejilla de computeClashes (celda segun el tamano medio), recortada a la zona, y
 * para cada pareja que se solapa mas que la tolerancia: que sean de elementos distintos, que la esquina minima del solape
 * caiga en esta zona y que la pareja de especialidades se analice; entonces la fase fina (confirma) y, si toca, agrega.
 * lista: piezas como las da collectBoxes; elDe(clave de pieza) -> elemento. Devuelve cuantas parejas se midieron. Pura.
 */
function axParesDeZona(lista, elDe, z, tol, celdaMin, pasaPar, confirma, agrega) {
  const n = lista.length;
  if (n < 2) return 0;
  let span = 0;
  for (const a of lista) span += (a.x2 - a.x1) + (a.y2 - a.y1) + (a.z2 - a.z1);
  const cell = Math.max(span / (n * 3) * 2, celdaMin || 1e-9);
  const ci = (v) => Math.floor(v / cell);
  const lx = z.lo[0], ly = z.lo[1], lz = z.lo[2], hx = z.hi[0], hy = z.hi[1], hz = z.hi[2];
  const rangos = new Array(n), grid = new Map();
  for (let t = 0; t < n; t++) {
    const a = lista[t];
    const i1 = ci(Math.max(a.x1, lx)), i2 = ci(Math.min(a.x2, hx)), j1 = ci(Math.max(a.y1, ly)), j2 = ci(Math.min(a.y2, hy));
    const k1 = ci(Math.max(a.z1, lz)), k2 = ci(Math.min(a.z2, hz));
    if (i1 > i2 || j1 > j2 || k1 > k2) { rangos[t] = null; continue; }
    rangos[t] = [i1, i2, j1, j2, k1, k2];
    for (let i = i1; i <= i2; i++) for (let j = j1; j <= j2; j++) for (let k = k1; k <= k2; k++) {
      const kk = i + ',' + j + ',' + k;
      let arr = grid.get(kk);
      if (!arr) { arr = []; grid.set(kk, arr); }
      arr.push(t);
    }
  }
  let medidas = 0;
  for (let t = 0; t < n; t++) {
    const r = rangos[t];
    if (!r) continue;
    const b = lista[t], eb = elDe(b.k);
    const cand = new Set();
    for (let i = r[0]; i <= r[1]; i++) for (let j = r[2]; j <= r[3]; j++) for (let k = r[4]; k <= r[5]; k++) {
      const arr = grid.get(i + ',' + j + ',' + k);
      if (arr) for (const u of arr) if (u < t) cand.add(u);
    }
    for (const u of cand) {
      const a = lista[u], ea = elDe(a.k);
      if (ea === eb || ea === undefined || eb === undefined) continue;
      if (Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) <= tol) continue;
      if (Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) <= tol) continue;
      if (Math.min(a.z2, b.z2) - Math.max(a.z1, b.z1) <= tol) continue;
      const px = Math.max(a.x1, b.x1), py = Math.max(a.y1, b.y1), pz = Math.max(a.z1, b.z1);
      if (!(px >= lx && px < hx && py >= ly && py < hy && pz >= lz && pz < hz)) continue;
      if (pasaPar && !pasaPar(ea, eb)) continue;
      medidas++;
      const res = confirma(a, b);
      if (res && res.toca) agrega(ea, eb, a, b, res);
    }
  }
  return medidas;
}

/*
 * La pareja de ELEMENTOS se queda con lo mejor de sus piezas: confirmada antes que aproximada; entre iguales, la que mas
 * penetra. De las aproximadas se guardan sus piezas (hasta 8 parejas) para volver a medirlas al final. Pura.
 */
function axAgregador(pares, nEl) {
  const N = nEl + 1;
  return (ea, eb, la, lb, r) => {
    let x = ea, y = eb, lx = la, ly = lb;
    if (ea > eb) { x = eb; y = ea; lx = lb; ly = la; }
    const k = x * N + y, prev = pares.get(k);
    if (!prev) { pares.set(k, { a: x, b: y, d: r.depth, punto: r.punto || null, aprox: !!r.aprox, motivo: r.aprox ? (r.motivo || 'sin-malla') : '', hojas: r.aprox ? [[lx, ly]] : null }); return; }
    if (prev.aprox && !r.aprox) { prev.aprox = false; prev.motivo = ''; prev.d = r.depth; prev.punto = r.punto || null; prev.hojas = null; return; }
    if (!prev.aprox && r.aprox) return;
    if (prev.aprox && prev.hojas.length < 8) prev.hojas.push([lx, ly]);
    if (r.depth > prev.d) { prev.d = r.depth; prev.punto = r.punto || prev.punto; if (r.aprox && r.motivo) prev.motivo = r.motivo; }
  };
}

/** El nivel de una interferencia: el del elemento A, o el del B si A no tiene. Pura. */
/** v1.482: el texto, con lo buscado resaltado (sin tildes ni mayúsculas, como busca el buscador de la lista). Pura; devuelve HTML. */
function axResalta(s, ws) {
  s = String(s == null ? '' : s);
  if (!ws || !ws.length) return axEsc(s);
  let n = ''; const pos = [];
  for (let i = 0; i < s.length; i++) { const x = s[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); for (let j = 0; j < x.length; j++) { n += x[j]; pos.push(i); } }
  const on = new Uint8Array(s.length);
  for (const w of ws) { if (!w) continue; let k = n.indexOf(w); while (k >= 0) { for (let j = k; j < k + w.length; j++) on[pos[j]] = 1; k = n.indexOf(w, k + w.length); } }
  let h = '', i = 0;
  while (i < s.length) { let j = i; while (j < s.length && on[j] === on[i]) j++; h += on[i] ? '<mark class="axMk">' + axEsc(s.slice(i, j)) + '</mark>' : axEsc(s.slice(i, j)); i = j; }
  return h;
}
/** v1.482: la celda de un elemento en la lista. Dice también su TIPO (antes no se leía y el buscador sí lo miraba: salían filas «sin relación»); y, al
 *  buscar, si la coincidencia está en algo que la fila no muestra (su modelo, o su nivel cuando la columna Nivel dice el del otro), lo enseña. */
function axCeldaEl(e, ws, nivFila) {
  const sub = [e.cat, e.fam]; if (e.tip && e.tip !== AX_SIN_TIP && e.tip !== e.fam && e.tip !== e.nom) sub.push(e.tip);
  let h = axResalta(e.nom, ws) + '<div class="sub">' + axResalta(sub.join(' · '), ws) + '</div>';
  if (ws && ws.length) {
    const tiene = (v) => { const t = axNorm(v); return ws.some(w => t.indexOf(w) >= 0); };
    if (e.mod && tiene(e.mod)) h += '<div class="sub">Modelo: ' + axResalta(e.mod, ws) + '</div>';
    if (e.niv && e.niv !== nivFila && tiene(e.niv)) h += '<div class="sub">Nivel: ' + axResalta(e.niv, ws) + '</div>';
  }
  return h;
}
function axNivel(f, els) { const a = els[f.a].niv; return a && a !== AX_SIN_NIV ? a : (els[f.b].niv || AX_SIN_NIV); }

/** La interferencia pasa los filtros del dashboard (salvo el de la dimension "excepto": asi filtran los graficos). Pura. */
function axPasa(f, els, F, excepto) {
  const A = els[f.a], B = els[f.b];
  if (F.mat && excepto !== 'mat') {
    const t = F.mat.slice(0, 3), v = F.mat.slice(4);
    if (t === 'par' ? axPar(A.esp, B.esp) !== v : (A.esp !== v && B.esp !== v)) return false;
  }
  if (F.crit && excepto !== 'crit' && f.c !== F.crit) return false;
  if (F.niv && excepto !== 'niv' && axNivel(f, els) !== F.niv) return false;
  if (F.cat && excepto !== 'cat' && A.cat !== F.cat && B.cat !== F.cat) return false;
  if (F.pcat && excepto !== 'pcat' && axParCat(A.cat, B.cat) !== F.pcat) return false;
  if (F.ptip && excepto !== 'ptip' && axParTipo(A, B) !== F.ptip) return false;
  if (F.el != null && excepto !== 'el' && f.a !== F.el && f.b !== F.el) return false;
  if (F.no && F.no.length && excepto !== 'no') {
    // v1.482: «Quitar del resultado» — fuera la interferencia si el NOMBRE, la familia o el tipo de cualquiera de sus dos elementos contiene alguno de
    // los textos (la misma mirada de las reglas de «Qué entra», pero sobre el resultado ya calculado: no hay que volver a analizar)
    if (A._n === undefined) A._n = axNorm([A.nom, A.fam, A.tip].join(' | '));
    if (B._n === undefined) B._n = axNorm([B.nom, B.fam, B.tip].join(' | '));
    for (const t of F.no) { const w = axNorm(t); if (w && (A._n.indexOf(w) >= 0 || B._n.indexOf(w) >= 0)) return false; }
  }
  if (F.q && excepto !== 'q') {
    // v1.472: el buscador de la lista (todas las palabras, sin tildes ni mayusculas, en lo que se lee de la fila)
    if (A._t === undefined) A._t = axNorm([A.nom, A.cat, A.fam, A.tip, A.niv, A.esp, A.mod].join(' | '));
    if (B._t === undefined) B._t = axNorm([B.nom, B.cat, B.fam, B.tip, B.niv, B.esp, B.mod].join(' | '));
    for (const w of axNorm(F.q).split(/\s+/)) if (w && A._t.indexOf(w) < 0 && B._t.indexOf(w) < 0 && AX_CRIT_TXT[f.c].toLowerCase().indexOf(w) < 0) return false;
  }
  return true;
}
/** El tipo de un elemento para la matriz por tipo (si el indice no trae tipo, su familia; si tampoco, su categoria). Pura. */
function axTipoDe(e) { return e.tip && e.tip !== AX_SIN_TIP ? e.tip : (e.fam && e.fam !== AX_SIN_FAM ? e.fam : e.cat); }
function axClaveTipo(e) { return e.esp + '\u241F' + axTipoDe(e); }
function axCmpClaveTipo(ka, kb) {
  const a = ka.split('\u241F'), b = kb.split('\u241F');
  return axCmpEsp(a[0], b[0]) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
}
/** La pareja de tipos (cada uno con su especialidad), siempre en el mismo orden. Pura. */
function axParTipoK(ka, kb) { return axCmpClaveTipo(ka, kb) <= 0 ? ka + '\u241E' + kb : kb + '\u241E' + ka; }
function axParTipo(A, B) { return axParTipoK(axClaveTipo(A), axClaveTipo(B)); }
/** Una pareja de tipos, para leerla ("AR · Muro 20 × ST · Viga 30x60"). Pura. */
function axParTipoTxt(k) { return String(k).split('\u241E').map(x => x.replace('\u241F', ' \u00b7 ')).join(' \u00d7 '); }
/*
 * LA MATRIZ POR TIPO: la de especialidades, abierta en los tipos de cada una. grupos = por especialidad, sus tipos con mas
 * interferencias (hasta "tope"; 0 = todos) y cuantos tiene en total; celdas = por pareja de tipos. Pura.
 */
function axMatrizTipos(lista, els, tope) {
  const porEsp = new Map(), celdas = new Map();
  for (const f of lista) {
    const A = els[f.a], B = els[f.b], ka = axClaveTipo(A), kb = axClaveTipo(B);
    for (const [e, k] of (ka === kb ? [[A.esp, ka]] : [[A.esp, ka], [B.esp, kb]])) {
      let m = porEsp.get(e);
      if (!m) { m = new Map(); porEsp.set(e, m); }
      m.set(k, (m.get(k) || 0) + 1);
    }
    const kk = axParTipoK(ka, kb);
    let c = celdas.get(kk);
    if (!c) { c = { n: 0, grave: 0, media: 0, leve: 0, max: 0 }; celdas.set(kk, c); }
    c.n++; c[f.c]++;
    if (f.d > c.max) c.max = f.d;
  }
  const grupos = [...porEsp.keys()].sort(axCmpEsp).map(esp => {
    const todos = [...porEsp.get(esp).entries()].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1));
    return { esp, total: todos.length, tipos: (tope ? todos.slice(0, tope) : todos).map(([k, n]) => ({ k, tipo: k.split('\u241F')[1], n })) };
  });
  return { grupos, celdas };
}
function axFiltra(filas, els, F, excepto) { return (filas || []).filter(f => axPasa(f, els, F || {}, excepto)); }

/** La matriz por especialidad: celdas por pareja con su cuenta por criticidad y la mayor penetracion. Pura. */
function axMatriz(lista, els, espsBase) {
  const esps = new Set(espsBase || []), celdas = new Map();
  for (const f of lista) {
    const A = els[f.a], B = els[f.b];
    esps.add(A.esp); esps.add(B.esp);
    const k = axPar(A.esp, B.esp);
    let c = celdas.get(k);
    if (!c) { c = { n: 0, grave: 0, media: 0, leve: 0, max: 0 }; celdas.set(k, c); }
    c.n++; c[f.c]++;
    if (f.d > c.max) c.max = f.d;
  }
  return { esps: [...esps].sort(axCmpEsp), celdas };
}

/** Cuenta por clave (una interferencia puede dar varias claves: se cuenta una vez por clave). Pura. */
function axCuenta(lista, clavesDe) {
  const m = new Map();
  for (const f of lista) {
    const ks = clavesDe(f);
    const vistos = new Set();
    for (const k of ks) {
      if (vistos.has(k)) continue;
      vistos.add(k);
      let c = m.get(k);
      if (!c) { c = { k, n: 0, grave: 0, media: 0, leve: 0 }; m.set(k, c); }
      c.n++; c[f.c]++;
    }
  }
  return [...m.values()].sort((a, b) => (b.n - a.n) || (b.grave - a.grave) || String(a.k).localeCompare(String(b.k)));
}

/** Las cifras de arriba. Pura. */
function axKpis(lista, els) {
  const c = { total: lista.length, grave: 0, media: 0, leve: 0 }, es = new Set(), el = new Set();
  for (const f of lista) { c[f.c]++; es.add(els[f.a].esp); es.add(els[f.b].esp); el.add(f.a); el.add(f.b); }
  c.esps = es.size; c.elementos = el.size;
  return c;
}

/** Lo que viaja a la IA: cifras agregadas, nunca el modelo ni la lista entera. Pura. */
function axParaIA(res) {
  const L = res.filas || [], E = res.els || [], k = axKpis(L, E), M = axMatriz(L, E, res.esps);
  const cm = (d) => Math.round(d * 1000) / 10;
  const pf = (res.perfil || {});
  return {
    total: k.total, graves: k.grave, medias: k.media, leves: k.leve, sinConfirmar: (res.sin || []).length,
    toleranciaCm: res.tolCm, elementosAnalizados: res.nElem, especialidades: M.esps,
    parejas: [...M.celdas.entries()].map(([p, c]) => ({ par: p.replace('|', ' × '), n: c.n, graves: c.grave, medias: c.media, leves: c.leve, maxCm: cm(c.max) }))
      .sort((a, b) => b.n - a.n).slice(0, 40),
    niveles: axCuenta(L, f => [axNivel(f, E)]).slice(0, 12).map(x => ({ nivel: x.k, n: x.n, graves: x.grave })),
    parejasDeCategorias: axCuenta(L, f => [axParCat(E[f.a].cat, E[f.b].cat)]).slice(0, 15).map(x => ({ par: x.k, n: x.n, graves: x.grave })),
    elementosConMasInterferencias: axCuenta(L, f => [f.a, f.b]).slice(0, 10)
      .map(x => ({ nombre: E[x.k].nom, categoria: E[x.k].cat, especialidad: E[x.k].esp, n: x.n })),
    fueraDelAnalisis: { categorias: (pf.catFuera || []).slice(0, 40), reglas: (pf.reglas || []).map(axReglaTxt),
      parejasNoAnalizadas: (pf.paresFuera || []).map(p => p.replace('|', ' × ')), modelos: (pf.modFuera || []).slice(0, 20) },
  };
}

function axEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/** El texto de la IA (## titulos, - vinetas, **negrita**) a HTML, todo escapado. Pura. */
function axTextoIA(t) {
  const neg = (s) => s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  let html = '', lista = false;
  const cierra = () => { if (lista) { html += '</ul>'; lista = false; } };
  for (const l0 of String(t || '').split(/\r?\n/)) {
    const l = l0.trim();
    if (!l) { cierra(); continue; }
    const h = /^#{1,4}\s+(.*)$/.exec(l);
    if (h) { cierra(); html += '<h5>' + neg(axEsc(h[1].replace(/\*\*/g, ''))) + '</h5>'; continue; }
    const b = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(l);
    if (b) { if (!lista) { html += '<ul>'; lista = true; } html += '<li>' + neg(axEsc(b[1])) + '</li>'; continue; }
    cierra();
    html += '<p>' + neg(axEsc(l)) + '</p>';
  }
  cierra();
  return html;
}

/*
 * COMPACTO PARA EL SERVIDOR: los textos van una vez en un diccionario; cada elemento y cada interferencia son arreglos
 * cortos. Se guardan las AX_FILAS_MAX mas graves (y se dice si se recorto). Pura.
 */
function axCompacta(res) {
  const dic = [], idx = new Map();
  const d = (s) => { s = String(s == null ? '' : s); let i = idx.get(s); if (i === undefined) { i = dic.length; dic.push(s); idx.set(s, i); } return i; };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const filas = (res.filas || []).slice().sort(axOrden);
  const recortado = filas.length > AX_FILAS_MAX;
  const fl = filas.slice(0, AX_FILAS_MAX), sn = (res.sin || []).slice(0, 5000);
  const usados = new Set();
  for (const f of fl) { usados.add(f.a); usados.add(f.b); }
  for (const f of sn) { usados.add(f.a); usados.add(f.b); }
  const nuevo = new Map(), els = [];
  for (const i of [...usados].sort((a, b) => a - b)) {
    const e = res.els[i];
    nuevo.set(i, els.length);
    els.push([e.mi, e.id, d(e.nom), d(e.cat), d(e.fam), d(e.tip), d(e.niv), d(e.mod), d(e.esp)]);
  }
  return {
    v: 1, fecha: res.fecha, tolCm: res.tolCm, seg: res.seg, zonas: res.zonas, nElem: res.nElem, nPiezas: res.nPiezas,
    sinIndice: res.sinIndice || 0, fuera: res.fuera || {}, esps: res.esps || [], perfil: res.perfil || {}, urns: res.urns || [],
    modelos: res.modelos || [], sinElementos: res.sinElementos || [], recortado, totalFilas: filas.length, dic, els,
    filas: fl.map(f => [nuevo.get(f.a), nuevo.get(f.b), Math.round(f.d * 10000) / 10, AX_CRIT_ORDEN[f.c],
      f.p ? r3(f.p.x) : null, f.p ? r3(f.p.y) : null, f.p ? r3(f.p.z) : null]),
    sin: sn.map(f => [nuevo.get(f.a), nuevo.get(f.b), Math.round(f.d * 10000) / 10, d(f.motivo || '')]),
    ia: res.ia || null,
  };
}
/** Lo contrario de axCompacta. Pura. */
function axDescompacta(c) {
  const D = c.dic || [], CR = ['grave', 'media', 'leve'];
  const els = (c.els || []).map(e => ({ mi: e[0], id: e[1], k: e[0] * 10000000 + e[1], nom: D[e[2]], cat: D[e[3]], fam: D[e[4]], tip: D[e[5]], niv: D[e[6]], mod: D[e[7]], esp: D[e[8]] }));
  return {
    fecha: c.fecha, tolCm: c.tolCm, seg: c.seg, zonas: c.zonas, nElem: c.nElem, nPiezas: c.nPiezas, sinIndice: c.sinIndice || 0,
    fuera: c.fuera || {}, esps: c.esps || [], perfil: c.perfil || {}, urns: c.urns || [], modelos: c.modelos || [],
    sinElementos: c.sinElementos || [], recortado: !!c.recortado, totalFilas: c.totalFilas, els,
    filas: (c.filas || []).map(f => ({ a: f[0], b: f[1], d: f[2] / 1000, c: CR[f[3]] || 'leve', p: f[4] == null ? null : { x: f[4], y: f[5], z: f[6] } })),
    sin: (c.sin || []).map(f => ({ a: f[0], b: f[1], d: f[2] / 1000, motivo: D[f[3]] })),
    ia: c.ia || null, guardado: c.guardado || '', por: c.por || '',
  };
}

/* ===================== 2. EL MOTOR (con el visor) ===================== */

/** El elemento de una pieza: el antecesor mas cercano con categoria en el indice; si no hay, el indexado mas cercano. */
function axDueno(tree, mi, h, raiz, catDe, todas) {
  let cur = h, primero = -1;
  for (let g = 0; g < 512 && cur !== undefined && cur !== null; g++) {
    const k = encId(mi, cur);
    if (catDe.has(k)) return k;
    if (primero < 0 && todas.has(k)) primero = k;
    if (cur === raiz) break;
    const p = tree.getNodeParentId(cur);
    if (p === cur || p === undefined || p === null || p < 0) break;
    cur = p;
  }
  return primero;
}

/*
 * Como valoresDeClaves, pero etiqueta por etiqueta SUMANDO: lo que la primera no trae lo completa la siguiente (en un NWD
 * el tipo canonico puede venir solo para una parte de los elementos y el resto lo tiene en «Tipo»).
 */
function axValores(etiquetas, claves, filtra) {
  const res = new Map();
  for (const et of etiquetas) {
    const M = props.byParam.get(et);
    if (!M) continue;
    for (const [val, ids] of M) {
      if (filtra && filtra(val)) continue;
      for (const k of ids) if (claves.has(k) && !res.has(k)) res.set(k, val);
    }
  }
  return res;
}

/** Lo que dice el indice de cada elemento (una vez por indice). */
function axIndice() {
  const P = CANON_PREFIX;
  const firma = ((typeof session !== 'undefined' && session.docs) || []).map(d => d.urn).join('|') + '#' + (props.params || []).length + '#' + (props.total || 0);
  if (AX.idx && AX.idx.firma === firma) return AX.idx;
  const mapaMod = props.byParam.get(P + 'Modelo');
  const todas = new Set();
  if (mapaMod) for (const ids of mapaMod.values()) for (const k of ids) todas.add(k);
  const gen = (typeof esTipoGenerico === 'function') ? esTipoGenerico : null;
  AX.idx = {
    firma, todas,
    cat: valoresDeClaves([P + 'Categoria'], todas),
    fam: valoresDeClaves([P + 'Familia'], todas),
    tip: axValores([P + 'Tipo', 'Tipo', 'Nombre de tipo', 'Type Name'], todas, gen),
    niv: valoresDeClaves([P + 'Nivel'], todas),
    mod: valoresDeClaves([P + 'Modelo'], todas),
  };
  return AX.idx;
}
function axInfo(I, k) { return { cat: I.cat.get(k) || AX_SIN_CAT, fam: I.fam.get(k) || AX_SIN_FAM, tip: I.tip.get(k) || AX_SIN_TIP, mod: I.mod.get(k) || AX_SIN_MOD }; }
function axEspDe(perfil, mod) { return (perfil.esp && perfil.esp[mod]) || axEspecialidad(mod); }

/*
 * EL CALCULO. op: { avisa(estado), cancelado(), zonaMax }. Devuelve el resultado (o null si se cancelo).
 * Pasos: (1) cada pieza a su elemento, con lo que el perfil deja fuera; cajas de los elementos; (2) las zonas; (3) cada
 * zona con el motor (presupuesto propio); (4) lo que quedo aproximado se vuelve a medir con cupo fresco; (5) el
 * resultado, con lo que dice el indice de cada elemento implicado.
 */
async function axCalcula(perfil, op) {
  op = op || {};
  const t0 = Date.now();
  const avisa = op.avisa || (() => {}), cancelado = op.cancelado || (() => false);
  const respira = () => new Promise(r => setTimeout(r, 0));
  let scale = 1;
  try { scale = models[0].getUnitScale() || 1; } catch (e) {}
  const tolCm = isFinite(+perfil.tol) && +perfil.tol >= 0 ? +perfil.tol : 0.5;
  const tol = tolCm / 100 / scale;
  const I = axIndice();
  const excl = axExcluye(perfil), conNom = axReglasDeNombre(perfil) && typeof labelOf === 'function';
  const stats = { piezas: 0, sinIndice: 0, fuera: { modelo: 0, categoria: 0, familia: 0, regla: 0, ambiente: 0 } };

  // (1) piezas -> elementos
  let cap = 65536, nE = 0, eK = new Float64Array(cap), eEsp = new Uint16Array(cap), eCaja = new Float64Array(cap * 6);
  const espLista = [], espIdx = new Map(), decision = new Map(), modDentro = new Map();
  // v1.476: por que quedo fuera cada elemento, modelo por modelo (para decir el motivo cuando de un modelo no entra ninguno)
  const modFueraPor = new Map();
  const anotaFuera = (mo, por, cat) => {
    let x = modFueraPor.get(mo);
    if (!x) { x = { n: 0, por: {}, cats: new Map() }; modFueraPor.set(mo, x); }
    x.n++; x.por[por] = (x.por[por] || 0) + 1;
    if (por === 'categoria') x.cats.set(cat, (x.cats.get(cat) || 0) + 1);
  };
  let pcap = 131072, nP = 0, pE = new Int32Array(pcap), pH = new Int32Array(pcap);
  const nuevoEl = (k) => {
    if (nE >= cap) {
      cap *= 2;
      const k2 = new Float64Array(cap); k2.set(eK); eK = k2;
      const s2 = new Uint16Array(cap); s2.set(eEsp); eEsp = s2;
      const c2 = new Float64Array(cap * 6); c2.set(eCaja); eCaja = c2;
    }
    eK[nE] = k;
    const es = axEspDe(perfil, I.mod.get(k) || AX_SIN_MOD);
    let ix = espIdx.get(es);
    if (ix === undefined) { ix = espLista.length; espLista.push(es); espIdx.set(es, ix); }
    eEsp[nE] = ix;
    const o = nE * 6;
    eCaja[o] = eCaja[o + 1] = eCaja[o + 2] = Infinity;
    eCaja[o + 3] = eCaja[o + 4] = eCaja[o + 5] = -Infinity;
    return nE++;
  };
  const anota = (ei, h) => {
    if (nP >= pcap) {
      pcap *= 2;
      const a = new Int32Array(pcap); a.set(pE); pE = a;
      const b = new Int32Array(pcap); b.set(pH); pH = b;
    }
    pE[nP] = ei; pH[nP] = h; nP++;
  };
  const bb = new THREE.Box3();
  let tRes = Date.now(), fragsTot = 0, fragsHechos = 0;
  for (const m of models) { try { const fl = m.getFragmentList(); fragsTot += (fl && fl.fragments && fl.fragments.fragId2dbId) ? fl.fragments.fragId2dbId.length : 0; } catch (e) {} }
  for (let mi = 0; mi < models.length; mi++) {
    let tree = null, fl = null;
    try { tree = models[mi].getInstanceTree(); fl = models[mi].getFragmentList(); } catch (e) {}
    if (!tree || !fl) continue;
    const raiz = tree.getRootId();
    let f2d = fl.fragments && fl.fragments.fragId2dbId, frIds = null;
    if (!f2d) {
      // sin la tabla pieza -> nodo: las hojas del arbol y sus piezas
      const fr = [], hs = [];
      tree.enumNodeChildren(raiz, id => { if (tree.getChildCount(id) === 0) tree.enumNodeFragments(id, f => { fr.push(f); hs.push(id); }, false); }, true);
      f2d = hs; frIds = fr;
    }
    const nF = f2d.length;
    let maxId = 0;
    for (let f = 0; f < nF; f++) if (f2d[f] > maxId) maxId = f2d[f];
    const porHoja = maxId < 40000000 ? new Int32Array(maxId + 1).fill(-2) : null;
    const porHojaM = porHoja ? null : new Map();
    for (let f = 0; f < nF; f++) {
      const h = f2d[f];
      let ei = porHoja ? porHoja[h] : (porHojaM.has(h) ? porHojaM.get(h) : -2);
      if (ei === -2) {
        ei = -1;
        if (tree.getChildCount(h) === 0) {
          stats.piezas++;
          const dueno = axDueno(tree, mi, h, raiz, I.cat, I.todas);
          if (dueno < 0) stats.sinIndice++;
          else {
            let dec = decision.get(dueno);
            if (dec === undefined) {
              if (typeof roomKeys !== 'undefined' && roomKeys && roomKeys.has(dueno)) { dec = -1; stats.fuera.ambiente++; anotaFuera(I.mod.get(dueno) || AX_SIN_MOD, 'ambiente'); }
              else {
                const inf0 = axInfo(I, dueno);
                if (conNom) { try { inf0.nom = labelOf(mi, decId(dueno)); } catch (e) {} }
                const por = excl(inf0);
                if (por) { dec = -1; stats.fuera[por]++; anotaFuera(inf0.mod, por, inf0.cat); } else { dec = nuevoEl(dueno); const mo = I.mod.get(dueno) || AX_SIN_MOD; modDentro.set(mo, (modDentro.get(mo) || 0) + 1); }
              }
              decision.set(dueno, dec);
            }
            ei = dec;
          }
          if (ei >= 0) { anota(ei, h); }
        }
        if (porHoja) porHoja[h] = ei; else porHojaM.set(h, ei);
      }
      fragsHechos++;
      if (ei >= 0) {
        try { fl.getWorldBounds(frIds ? frIds[f] : f, bb); } catch (e) { continue; }
        const o = ei * 6;
        if (bb.min.x < eCaja[o]) eCaja[o] = bb.min.x;
        if (bb.min.y < eCaja[o + 1]) eCaja[o + 1] = bb.min.y;
        if (bb.min.z < eCaja[o + 2]) eCaja[o + 2] = bb.min.z;
        if (bb.max.x > eCaja[o + 3]) eCaja[o + 3] = bb.max.x;
        if (bb.max.y > eCaja[o + 4]) eCaja[o + 4] = bb.max.y;
        if (bb.max.z > eCaja[o + 5]) eCaja[o + 5] = bb.max.z;
      }
      if ((f & 4095) === 0 && Date.now() - tRes > 60) {
        avisa({ fase: 'piezas', hechos: fragsHechos, total: fragsTot || nF, elementos: nE });
        await respira();
        tRes = Date.now();
        if (cancelado()) return null;
      }
    }
  }
  // la lista de piezas de cada elemento (orden por elemento)
  const off = new Int32Array(nE + 1);
  for (let j = 0; j < nP; j++) off[pE[j] + 1]++;
  for (let i = 0; i < nE; i++) off[i + 1] += off[i];
  const hojaDe = new Int32Array(nP), pos = Int32Array.from(off.subarray(0, nE));
  for (let j = 0; j < nP; j++) hojaDe[pos[pE[j]]++] = pH[j];
  pE = pH = null;

  // (2) las zonas
  const validos = [];
  for (let i = 0; i < nE; i++) if (isFinite(eCaja[i * 6]) && eCaja[i * 6 + 3] >= eCaja[i * 6]) validos.push(i);
  const zonas = axZonas(eCaja, Int32Array.from(validos), op.zonaMax || AX_ZONA_MAX, AX_PROF_MAX, 1e-6);
  let enZonas = 0;
  for (const z of zonas) enZonas += z.els.length;
  avisa({ fase: 'zonas', zona: 0, zonas: zonas.length, hechos: 0, total: enZonas, elementos: validos.length, encontradas: 0 });
  await respira();

  // (3) cada zona con el motor
  const pf = new Set(perfil.paresFuera || []);
  const pasaPar = pf.size ? (a, b) => !pf.has(axPar(espLista[eEsp[a]], espLista[eEsp[b]])) : null;
  const pares = new Map(), agrega = axAgregador(pares, nE);
  let hechos = 0, medidas = 0, conf = 0;
  for (let zi = 0; zi < zonas.length; zi++) {
    if (cancelado()) return null;
    const z = zonas[zi], keys = [], elDe = new Map();
    for (let j = 0; j < z.els.length; j++) {
      const e = z.els[j], mi = decMi(eK[e]);
      for (let q = off[e]; q < off[e + 1]; q++) { const k = encId(mi, hojaDe[q]); keys.push(k); elDe.set(k, e); }
    }
    let lista = [];
    for (let i = 0; i < keys.length; i += 100000) lista = lista.concat(collectBoxes(keys.slice(i, i + 100000)).list);
    const ctx = { trisDe: trisDeFragmento, trisDeCaja: trisDeFragmentoEnCaja, presupuesto: { tris: 12000000 } };
    medidas += axParesDeZona(lista, (k) => elDe.get(k), z, tol, 0.2 / scale, pasaPar, (a, b) => confirmaPorGeometria(a, b, tol, ctx), agrega);
    hechos += z.els.length;
    if (Date.now() - tRes > 120 || zi === zonas.length - 1) {
      conf = 0;
      for (const p of pares.values()) if (!p.aprox) conf++;
      avisa({ fase: 'zonas', zona: zi + 1, zonas: zonas.length, hechos, total: enZonas, elementos: validos.length, encontradas: conf, pendientes: pares.size - conf });
      await respira();
      tRes = Date.now();
    }
  }

  // (4) lo aproximado, otra vez con cupo fresco (sin malla: si ya llego la geometria, se lee de nuevo)
  const pend = [];
  for (const [k, p] of pares) if (p.aprox) pend.push([k, p]);
  let presu = { tris: 12000000 }, descartadas = 0, reconf = 0;
  const geoLista = models.every(m => { try { return !m.isLoadDone || m.isLoadDone(); } catch (e) { return true; } });
  for (let i = 0; i < pend.length; i++) {
    if (cancelado()) return null;
    const [k, p] = pend[i];
    let mejor = null, toca = false;
    for (const [la, lb] of p.hojas || []) {
      if (p.motivo === 'sin-malla' && geoLista && typeof trisCache !== 'undefined') {
        for (const x of [la, lb]) for (const fr of (x.frs || [])) { try { if (trisCache.get(x.mi + ':' + fr.fid) === null) trisCache.delete(x.mi + ':' + fr.fid); } catch (e) {} }
      }
      const ctx = () => ({ trisDe: trisDeFragmento, trisDeCaja: trisDeFragmentoEnCaja, presupuesto: presu });
      let r = confirmaPorGeometria(la, lb, tol, ctx());
      if (r.toca && r.aprox && r.motivo === 'presupuesto' && presu.tris < 0) { presu = { tris: 12000000 }; r = confirmaPorGeometria(la, lb, tol, ctx()); }
      if (!r.toca) continue;
      toca = true;
      if (!r.aprox) { mejor = r; break; }
      if (!mejor) mejor = r;
    }
    if (!toca) { pares.delete(k); descartadas++; }
    else if (!mejor.aprox) { p.aprox = false; p.motivo = ''; p.d = mejor.depth; p.punto = mejor.punto || p.punto; p.hojas = null; reconf++; }
    else p.motivo = mejor.motivo || p.motivo;
    if ((i & 63) === 63) { avisa({ fase: 'reintento', hechos: i + 1, total: pend.length }); await respira(); }
  }

  // (5) el resultado
  const involucrados = new Map(), els = [];
  const elOut = (ei) => {
    let x = involucrados.get(ei);
    if (x === undefined) {
      const k = eK[ei], mi = decMi(k), id = decId(k), inf = axInfo(I, k);
      x = els.length;
      els.push({ k, mi, id, nom: (typeof labelOf === 'function') ? labelOf(mi, id) : ('Elemento ' + id), cat: inf.cat, fam: inf.fam,
                 tip: inf.tip, niv: I.niv.get(k) || AX_SIN_NIV, mod: inf.mod, esp: espLista[eEsp[ei]] });
      involucrados.set(ei, x);
    }
    return x;
  };
  const filas = [], sin = [];
  for (const p of pares.values()) {
    let a = p.a, b = p.b;
    if (axCmpEsp(espLista[eEsp[a]], espLista[eEsp[b]]) > 0) { const t = a; a = b; b = t; }
    const A = elOut(a), B = elOut(b), dM = p.d * scale;
    const pt = p.punto ? { x: p.punto.x, y: p.punto.y, z: p.punto.z } : null;
    if (p.aprox) sin.push({ a: A, b: B, d: dM, motivo: p.motivo || 'sin-malla' });
    else filas.push({ a: A, b: B, d: dM, c: axCriticidad(dM, els[A].esp, els[B].esp), p: pt });
  }
  filas.sort(axOrden);
  sin.sort((p, q) => q.d - p.d);
  const docs = ((typeof session !== 'undefined' && session.docs) || []);
  // los modelos del federado de los que no entro NINGUN elemento (una especialidad entera fuera: que se vea)
  const sinElementos = [];
  const mapaMod = props.byParam.get(CANON_PREFIX + 'Modelo');
  if (mapaMod) for (const mo of mapaMod.keys()) if ((perfil.modFuera || []).indexOf(mo) < 0 && !modDentro.get(mo)) {
    const ids = mapaMod.get(mo), x = modFueraPor.get(mo);
    sinElementos.push({ mod: mo, esp: axEspDe(perfil, mo), n: ids ? (ids.size != null ? ids.size : ids.length) || 0 : 0, fuera: x ? x.n : 0, por: x ? x.por : {},
      cats: x ? [...x.cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) : [] });
  }
  return {
    fecha: new Date().toISOString(), tolCm, seg: Math.round((Date.now() - t0) / 100) / 10, zonas: zonas.length,
    nElem: validos.length, nPiezas: nP, sinIndice: stats.sinIndice, fuera: stats.fuera, medidas, descartadas, reconf, sinElementos,
    esps: espLista.slice().sort(axCmpEsp), urns: docs.map(d => d.urn), modelos: docs.map(d => d.name),
    perfil: { catFuera: (perfil.catFuera || []).slice(), famFuera: (perfil.famFuera || []).slice(), reglas: (perfil.reglas || []).slice(),
              paresFuera: (perfil.paresFuera || []).slice(), modFuera: (perfil.modFuera || []).slice() },
    els, filas, sin, ia: null,
  };
}

/** v1.476: por que no entro ningun elemento de un modelo, con sus cifras (un resultado guardado antes no las trae). Pura. */
function axSinElementosMotivo(x) {
  if (!x || x.fuera == null) return '';
  if (!x.fuera) return x.n ? 'ninguna de sus piezas con geometría se encontró en el índice (de ' + axN(x.n) + ' elementos indexados): prueba «Indexar TODO» y vuelve a analizar' : 'no tiene elementos en el índice';
  const p = x.por || {}, t = [];
  if (p.categoria) t.push(axN(p.categoria) + ' por categoría desmarcada' + ((x.cats || []).length ? ' (' + x.cats.map(c => c[0] + ' ' + axN(c[1])).join(' · ') + ')' : ''));
  if (p.familia) t.push(axN(p.familia) + ' por familia desmarcada');
  if (p.regla) t.push(axN(p.regla) + ' por una regla de texto');
  if (p.ambiente) t.push(axN(p.ambiente) + ' son ambientes');
  return 'sus ' + axN(x.fuera) + ' elementos con geometría quedaron fuera: ' + t.join('; ');
}
function axSinElementosHtml(lista) {
  if (!(lista || []).length) return '';
  const conMotivo = lista.some(x => x.fuera != null);
  return '<br><span style="color:var(--atencion,#E8A33D)">No entró ningún elemento de: ' + lista.map(x => { const m = axSinElementosMotivo(x); return axEsc(x.mod + ' (' + x.esp + ')') + (m ? ' — ' + axEsc(m) : ''); }).join(conMotivo ? '.<br>' : ', ') +
    (conMotivo ? '.<br>Si deben entrar, márcalas en «Qué entra» y vuelve a analizar.' : '. Revisa «Qué entra» (si sus elementos no traen categoría en el índice, caen en «' + AX_SIN_CAT + '»).') + '</span>';
}

/* ===================== 3. PANTALLA ===================== */

const AX = { abierto: false, vista: 'config', perfil: null, clave: '', res: null, F: {}, pag: 0, orden: 'crit', sel: -1,
             corriendo: false, cancelar: false, prog: null, idx: null, qCat: '', qFam: '', verSin: false, zoom: null,
             guardado: '', iaEstado: '', coloreado: false, estimado: null };

const AX_GRAF = {
  mat: { t: 'Matriz de interferencias por especialidad', dim: 'mat' },
  crit: { t: 'Criticidad', dim: 'crit' },
  pcat: { t: 'Parejas de categorías', dim: 'pcat' },
  niv: { t: 'Niveles', dim: 'niv' },
  cat: { t: 'Categorías', dim: 'cat' },
  el: { t: 'Elementos con más interferencias', dim: 'el' },
};

function axEstilos() {
  if (document.getElementById('axEstilos')) return;
  const st = document.createElement('style');
  st.id = 'axEstilos';
  st.textContent = [
    '#axVentana,#axZoom{position:fixed;resize:both;overflow:hidden;display:flex;flex-direction:column;background:var(--panel,#111922);color:var(--texto,#E8EEF5);',
    'border:1px solid var(--linea-s,#293645);border-radius:10px;box-shadow:var(--sombra-g,0 28px 72px rgba(2,7,12,.62));font-size:12.5px}',
    '#axVentana{top:60px;right:24px;width:min(1200px,96vw);height:min(86vh,920px);min-width:560px;min-height:320px;z-index:78}',
    '#axZoom{top:80px;left:8vw;width:min(980px,84vw);height:min(74vh,760px);min-width:420px;min-height:260px;z-index:131}',
    '#axVentana.hidden,#axZoom.hidden{display:none}',
    '.axCab{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:move;user-select:none;border-bottom:1px solid var(--linea,#1D2833);background:var(--alto,#17212C);border-radius:10px 10px 0 0}',
    '.axCab b{font-weight:600}.axCab .axSub{flex:1;color:var(--tenue,#8FA2B6);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.axCab .axX{cursor:pointer;font-size:18px;line-height:1;padding:0 4px;color:var(--tenue,#8FA2B6)}.axCab .axX:hover{color:var(--texto,#E8EEF5)}',
    '.axPest{display:inline-flex;gap:2px;background:var(--hondo,#0D141C);border:1px solid var(--linea,#1D2833);border-radius:8px;padding:2px}',
    '.axPest button{white-space:nowrap;border:0;background:transparent;color:var(--tenue,#8FA2B6);padding:4px 10px;border-radius:6px;cursor:pointer;font:inherit}',
    '.axPest button.on{background:var(--acento-f,#0F2A34);color:var(--acento-h,#6BDAEE)}',
    '.axCuerpo{flex:1;overflow:auto;padding:10px 12px}',
    '.axFila{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.axNota{color:var(--tenue,#8FA2B6);font-size:11.5px;line-height:1.45}',
    '.axGo{background:var(--acento,#38C6E0);color:#06222B;border:0;border-radius:7px;padding:7px 16px;font-weight:600;cursor:pointer;font:inherit;font-weight:600}',
    '.axGo:hover{background:var(--acento-h,#6BDAEE)}.axGo:disabled{opacity:.5;cursor:default}',
    '.axLink{color:var(--acento,#38C6E0);cursor:pointer;text-decoration:none}.axLink:hover{text-decoration:underline}',
    '.axKpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:8px}',
    '.axKpi{background:var(--hondo,#0D141C);border:1px solid var(--linea,#1D2833);border-radius:8px;padding:7px 10px;min-width:0}',
    '.axKpi[data-ax]{cursor:pointer}.axKpi[data-ax]:hover{border-color:var(--linea-s,#293645)}.axKpi.sel{border-color:var(--acento,#38C6E0)}',
    '.axKpi .v{font:600 21px var(--dato,monospace);color:var(--texto,#E8EEF5)}.axKpi .t{color:var(--tenue,#8FA2B6);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.axGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:10px;margin-top:10px}',
    '.axCard{background:var(--hondo,#0D141C);border:1px solid var(--linea,#1D2833);border-radius:8px;padding:8px 10px;min-width:0}',
    '.axCard.ancha{grid-column:1/-1}',
    '.axCard h4{margin:0 0 6px;font-size:12px;font-weight:600;color:var(--etiqueta,#AAB8C9);display:flex;align-items:center;gap:6px}',
    '.axCard h4 .n{color:var(--tenue,#8FA2B6);font-weight:400}.axCard h4 .axAmp{margin-left:auto}',
    '.axAmp{background:transparent;border:1px solid var(--linea-s,#293645);color:var(--tenue,#8FA2B6);border-radius:6px;cursor:pointer;padding:1px 6px;font:inherit;line-height:1.3}',
    '.axAmp:hover{color:var(--acento-h,#6BDAEE);border-color:var(--acento-b,#1B4B5C)}',
    '.axBarra{display:grid;grid-template-columns:minmax(70px,40%) 1fr 46px;align-items:center;gap:8px;padding:2px 0;cursor:pointer;border-radius:4px}',
    '.axBarra:hover{background:rgba(255,255,255,.03)}',
    '.axBarra .et{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--texto,#E8EEF5)}',
    '.axBarra .pista{height:12px;display:flex}.axBarra .seg{height:100%}.axBarra .seg+.seg{margin-left:2px}',
    '.axBarra .seg:last-child{border-radius:0 4px 4px 0}',
    '.axBarra .vl{font-family:var(--dato,monospace);text-align:right;color:var(--etiqueta,#AAB8C9);font-size:11.5px}',
    '.axAtenua .axBarra:not(.sel){opacity:.42}.axBarra.sel .et{color:var(--acento-h,#6BDAEE);font-weight:600}',
    '.axGrande .axBarra{grid-template-columns:minmax(120px,42%) 1fr 60px;padding:3px 0}.axGrande .axBarra .pista{height:16px}',
    '.axLey{display:flex;gap:12px;flex-wrap:wrap;color:var(--tenue,#8FA2B6);font-size:11px;margin:2px 0 6px}',
    '.axLey i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}',
    '.axC{display:inline-flex;gap:4px;align-items:center;white-space:nowrap}',
    '.axC.grave{color:#F07A72}.axC.media{color:#EDB25A}.axC.leve{color:var(--tenue,#8FA2B6)}',
    '.axMat{overflow:auto}.axMat table{border-collapse:separate;border-spacing:3px}',
    '.axMat th{font-weight:600;color:var(--etiqueta,#AAB8C9);padding:3px 6px;white-space:nowrap;cursor:pointer;font-size:11.5px}',
    '.axMat th:hover,.axMat th.sel{color:var(--acento-h,#6BDAEE)}.axMat th.esq{cursor:default;color:var(--tenue,#8FA2B6);font-weight:400}',
    '.axMat td{min-width:58px;height:40px;text-align:center;border-radius:6px;cursor:pointer;font-family:var(--dato,monospace);line-height:1.15;padding:2px 4px}',
    '.axMat td.vacia{background:transparent;cursor:default}.axMat td.cero{color:#3B4C60;background:rgba(255,255,255,.02)}',
    '.axMat td .g{display:block;font-size:10px;font-family:var(--ui,sans-serif);opacity:.85}',
    '.axMat td.diag{outline:1px dashed rgba(255,255,255,.18);outline-offset:-1px}',
    '.axMat td.sel{outline:2px solid #fff;outline-offset:-1px}.axMat td.tot{background:transparent;color:var(--etiqueta,#AAB8C9);cursor:default}',
    '.axGrande .axMat td{min-width:84px;height:56px;font-size:15px}.axGrande .axMat td .g{font-size:11.5px}.axGrande .axMat th{font-size:13px}',
    '.axMatT{overflow:auto;max-height:560px}.axMatT table{border-collapse:separate;border-spacing:1px}',
    '.axMatT th{font-weight:600;color:var(--etiqueta,#AAB8C9);font-size:11px;padding:1px 3px;white-space:nowrap}.axMatT th.esq{background:transparent}',
    '.axMatT th.grp{text-align:center;color:var(--texto,#E8EEF5);background:var(--alto,#17212C);border-radius:4px;padding:2px 5px}',
    '.axMatT th.vt{vertical-align:bottom;font-weight:400}.axMatT th.vt span{display:inline-block;writing-mode:vertical-rl;transform:rotate(180deg);max-height:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.axMatT th.tn{text-align:right;font-weight:400;max-width:210px;overflow:hidden;text-overflow:ellipsis}',
    '.axMatT td{min-width:26px;height:22px;text-align:center;border-radius:3px;cursor:pointer;font:10.5px var(--dato,monospace);padding:0 2px}',
    '.axMatT td.vacia{cursor:default}.axMatT td.cero{background:rgba(255,255,255,.025);cursor:default}.axMatT td.sel{outline:2px solid #fff;outline-offset:-1px}',
    '.axMatT .sep{border-left:6px solid transparent}.axMatT tr.sepf>*{border-top:6px solid transparent}',
    '.axGrande .axMatT{max-height:none}.axGrande .axMatT td{min-width:34px;height:26px;font-size:12px}.axGrande .axMatT th.vt span{max-height:200px}.axGrande .axMatT th.tn{max-width:340px}',
    '.axModos{display:inline-flex;gap:2px;background:var(--hondo,#0D141C);border:1px solid var(--linea,#1D2833);border-radius:8px;padding:2px}',
    '.axModos button{white-space:nowrap;border:0;background:transparent;color:var(--tenue,#8FA2B6);padding:3px 8px;border-radius:6px;cursor:pointer;font:inherit;font-size:11.5px}',
    '.axModos button.on{background:var(--acento-f,#0F2A34);color:var(--acento-h,#6BDAEE)}',
    '#axExp{position:fixed;resize:both;overflow:hidden;display:flex;flex-direction:column;background:var(--panel,#111922);color:var(--texto,#E8EEF5);border:1px solid var(--linea-s,#293645);border-radius:10px;',
    'box-shadow:var(--sombra-g,0 28px 72px rgba(2,7,12,.62));font-size:12.5px;top:120px;left:calc(50vw - 270px);width:540px;height:430px;min-width:380px;min-height:300px;z-index:132}#axExp.hidden{display:none}',
    '#axVentana button.sm,#axExp button.sm{white-space:nowrap}',
    '.axChips{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0 0;min-height:24px}',
    '.axChip{background:var(--acento-f,#0F2A34);border:1px solid var(--acento-b,#1B4B5C);color:var(--acento-h,#6BDAEE);border-radius:12px;padding:2px 8px;cursor:pointer;font-size:11.5px}',
    '.axChip:hover{border-color:var(--acento,#38C6E0)}',
    '.axTabla{width:100%;border-collapse:collapse;font-size:12px}',
    '.axTabla th{position:sticky;top:0;background:var(--alto,#17212C);color:var(--etiqueta,#AAB8C9);font-weight:600;text-align:left;padding:5px 6px;border-bottom:1px solid var(--linea-s,#293645);white-space:nowrap}',
    '.axTabla td{padding:4px 6px;border-bottom:1px solid var(--linea,#1D2833);vertical-align:top}',
    '.axTabla tr[data-ax]{cursor:pointer}.axTabla tr[data-ax]:hover td{background:rgba(255,255,255,.03)}.axTabla tr.sel td{background:var(--acento-f,#0F2A34)}',
    '.axTabla .num{text-align:right;font-family:var(--dato,monospace);white-space:nowrap}.axTabla .sub{color:var(--tenue,#8FA2B6);font-size:11px}.axTabla mark.axMk{background:#E0B341;color:#10161D;border-radius:2px;padding:0 1px}',
    '.axIA{line-height:1.5}.axIA h5{margin:8px 0 3px;font-size:12px;color:var(--etiqueta,#AAB8C9)}.axIA ul{margin:2px 0 4px 18px;padding:0}.axIA p{margin:3px 0}',
    '.axCfg{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;margin-top:10px}',
    '.axLista{max-height:300px;overflow:auto;border:1px solid var(--linea,#1D2833);border-radius:6px;padding:4px 6px;background:var(--panel,#111922)}',
    '.axLista label{display:flex;gap:6px;align-items:center;padding:2px 0;font-size:12px;cursor:pointer}',
    '.axLista label .c{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.axLista label .n{color:var(--tenue,#8FA2B6);font-family:var(--dato,monospace);font-size:11px}',
    '.axTag{font-size:10px;color:var(--atencion,#E8A33D);border:1px solid var(--atencion-f,#33260F);border-radius:8px;padding:0 5px}',
    '.axIn{background:var(--hondo,#0D141C);border:1px solid var(--linea-s,#293645);color:var(--texto,#E8EEF5);border-radius:6px;padding:4px 7px;font:inherit}',
    '.axPares td,.axPares th{text-align:center;padding:2px 5px;font-size:11.5px}.axPares th{color:var(--etiqueta,#AAB8C9);font-weight:600}',
    '.axBar{height:10px;background:var(--hondo,#0D141C);border:1px solid var(--linea,#1D2833);border-radius:6px;overflow:hidden;margin:10px 0}',
    '.axBar i{display:block;height:100%;background:var(--acento,#38C6E0);transition:width .2s}',
    '#axTip{position:fixed;z-index:400;pointer-events:none;background:#06090D;color:#E8EEF5;border:1px solid #293645;border-radius:6px;padding:5px 8px;font-size:11.5px;max-width:340px;line-height:1.4;box-shadow:0 6px 18px rgba(0,0,0,.5)}',
    '#axTip.hidden{display:none}',
  ].join('\n');
  document.head.appendChild(st);
}

/** Se arrastra por la cabecera (y se estira por la esquina: resize del navegador). */
function axArrastre(w, cab) {
  let sx = 0, sy = 0, px = 0, py = 0, mov = false;
  cab.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, select, .axX, [data-ax]')) return;
    const r = w.getBoundingClientRect();
    mov = true; sx = e.clientX; sy = e.clientY; px = r.left; py = r.top;
    w.style.right = 'auto'; w.style.left = px + 'px'; w.style.top = py + 'px';
    try { cab.setPointerCapture(e.pointerId); } catch (x) {}
  });
  cab.addEventListener('pointermove', (e) => {
    if (!mov) return;
    w.style.left = Math.max(0, Math.min(window.innerWidth - 120, px + e.clientX - sx)) + 'px';
    w.style.top = Math.max(0, Math.min(window.innerHeight - 50, py + e.clientY - sy)) + 'px';
  });
  cab.addEventListener('pointerup', () => { mov = false; });
}

// (su id no termina en «Panel» ni en «Win»: la interfaz nueva ancla esos a un lado con su ancho fijo; esta se mueve y se estira)
function axVentana() {
  let w = document.getElementById('axVentana');
  if (w) return w;
  axEstilos();
  w = document.createElement('div');
  w.id = 'axVentana';
  w.className = 'hidden';
  w.innerHTML = '<div class="axCab" id="axAsa"><b>⚡ Análisis de interferencias</b><span class="axSub" id="axSub"></span>' +
    '<span class="axPest" id="axPest"><button data-ax="vista" data-v="config">Qué entra</button><button data-ax="vista" data-v="resultado">Resultado</button></span>' +
    '<span class="axX" data-ax="cerrar" title="Cerrar">×</span></div><div class="axCuerpo" id="axCuerpo"></div>';
  document.body.appendChild(w);
  axArrastre(w, w.querySelector('#axAsa'));
  w.addEventListener('click', axClic);
  w.addEventListener('change', axCambio);
  w.addEventListener('input', axEscribe);
  w.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target && ev.target.id === 'axNoTxt') { const b = w.querySelector('[data-ax="noMas"]'); if (b) b.click(); } });
  axTooltip(w);
  return w;
}

function axTooltip(raiz) {
  let tip = document.getElementById('axTip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'axTip'; tip.className = 'hidden'; document.body.appendChild(tip); }
  raiz.addEventListener('mousemove', (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.classList.add('hidden'); return; }
    tip.textContent = t.getAttribute('data-tip');
    tip.classList.remove('hidden');
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + r.width > window.innerWidth - 6) x = e.clientX - r.width - 10;
    if (y + r.height > window.innerHeight - 6) y = e.clientY - r.height - 10;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  });
  raiz.addEventListener('mouseleave', () => tip.classList.add('hidden'));
}

function axClavePerfil() {
  const pr = (typeof nav !== 'undefined' && nav && nav.project) || '';
  const nombres = ((typeof session !== 'undefined' && session.docs) || []).map(d => d.name);
  return axFirma(pr, nombres);
}
function axCargaPerfil(cats) {
  AX.clave = axClavePerfil();
  let p = null;
  try { p = JSON.parse(localStorage.getItem('visor.analisisInterf.' + AX.clave) || 'null'); } catch (e) {}
  AX.perfil = p ? axPerfilLimpio(p) : axPerfilNuevo(cats);
  AX.perfilNuevo = !p;
}
function axGuardaPerfil() {
  try { localStorage.setItem('visor.analisisInterf.' + AX.clave, JSON.stringify(AX.perfil)); } catch (e) {}
  AX.perfilNuevo = false;
}

function axListo() {
  if (typeof props === 'undefined' || !props.byParam || !props.byParam.size) return 'Hace falta el índice: pulsa <b>Indexar TODO</b> en «Visor con filtros» y vuelve.';
  if (typeof indiceEnMarcha !== 'undefined' && indiceEnMarcha) return 'El índice se está armando: espera a que termine y vuelve a abrir.';
  if (!props.byParam.get(CANON_PREFIX + 'Modelo')) return 'El índice no tiene el campo «Modelo»: vuelve a indexar.';
  return '';
}

/** Lo que se ensena en «Qué entra»: categorias, modelos, familias (del indice). */
function axCatalogo() {
  const P = CANON_PREFIX, I = axIndice();
  const cats = [], mapaC = props.byParam.get(P + 'Categoria');
  let conCat = 0;
  if (mapaC) for (const [c, ids] of mapaC) { cats.push({ v: c, n: ids.length }); conCat += ids.length; }
  const sin = Math.max(0, I.todas.size - conCat);
  if (sin) cats.push({ v: AX_SIN_CAT, n: sin });
  cats.sort((a, b) => b.n - a.n);
  const mods = [], mapaM = props.byParam.get(P + 'Modelo');
  if (mapaM) for (const [m, ids] of mapaM) { let c = 0; for (const k of ids) if (I.cat.has(k)) c++; mods.push({ v: m, n: ids.length, conCat: c }); }
  mods.sort((a, b) => String(a.v).localeCompare(String(b.v)));
  const fams = [], mapaF = props.byParam.get(P + 'Familia');
  if (mapaF) for (const [f, ids] of mapaF) fams.push({ v: f, n: ids.length });
  fams.sort((a, b) => b.n - a.n);
  return { cats, mods, fams, total: I.todas.size };
}

async function axAbre() {
  const w = axVentana();
  w.classList.remove('hidden');
  AX.abierto = true;
  const falta = axListo();
  clearTimeout(AX.tListo);
  if (falta) {
    // el visor puede reabrir el modulo (sesion guardada) antes de que termine el indice: se vuelve a mirar solo
    axPintaFalta(falta);
    AX.tListo = setTimeout(() => { if (AX.abierto) axAbre(); }, 1500);
    return;
  }
  if (!AX.perfil || AX.clave !== axClavePerfil()) {
    axCargaPerfil(axCatalogo().cats.map(c => c.v));
    AX.res = null; AX.F = {}; AX.vista = 'config';
    try {
      const pr = (typeof nav !== 'undefined' && nav && nav.project) || '';
      const d = await api('/api/interf/ultimo?proyecto=' + encodeURIComponent(pr) + '&clave=' + encodeURIComponent(AX.clave));
      if (d && Array.isArray(d.filas)) { AX.res = axDescompacta(d); AX.vista = 'resultado'; AX.guardado = 'Último análisis: ' + axFechaTxt(AX.res.fecha) + (AX.res.por ? ' · ' + AX.res.por : ''); }
    } catch (e) {}
  }
  if (AX.corriendo) AX.vista = 'progreso';
  axPinta();
}
function axCierra() {
  const w = document.getElementById('axVentana');
  if (w) w.classList.add('hidden');
  const z = document.getElementById('axZoom');
  if (z) z.classList.add('hidden');
  const t = document.getElementById('axTip');
  if (t) t.classList.add('hidden');
  const x = document.getElementById('axExp');
  if (x) x.classList.add('hidden');
  if (AX.coloreado) axMuestraTodo();
  AX.abierto = false;
}
/** Lo llama modulos.js al encender o apagar «Interferencias integrales». */
function axAlternar(on) {
  if (on) { if (!AX.abierto) axAbre(); }
  else if (AX.abierto) axCierra();
}

function axPintaFalta(txt) {
  const c = document.getElementById('axCuerpo');
  if (c) c.innerHTML = '<div class="axNota" style="padding:20px;font-size:13px">' + txt + '</div>';
  axPintaCab();
}

function axPintaCab() {
  const sub = document.getElementById('axSub');
  if (sub) {
    const n = ((typeof session !== 'undefined' && session.docs) || []).map(d => d.name).join(' + ');
    sub.textContent = n ? '· ' + n : '';
    sub.title = n;
  }
  document.querySelectorAll('#axPest button').forEach(b => {
    b.classList.toggle('on', b.getAttribute('data-v') === (AX.vista === 'progreso' ? 'resultado' : AX.vista));
    if (b.getAttribute('data-v') === 'resultado') b.disabled = !AX.res && !AX.corriendo;
  });
}

function axPinta() {
  axPintaCab();
  if (AX.vista === 'progreso') return axPintaProgreso();
  if (AX.vista === 'resultado' && AX.res) return axPintaResultado();
  AX.vista = 'config';
  axPintaCab();
  axPintaConfig();
}

function axFechaTxt(iso) {
  try { const d = new Date(iso); return d.toLocaleDateString('es-PE') + ' ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); }
}
const axN = (n) => Number(n || 0).toLocaleString('es-PE');

/* ---------- «Qué entra» ---------- */
function axPintaConfig() {
  const c = document.getElementById('axCuerpo');
  if (!c) return;
  const falta = axListo();
  if (falta) return axPintaFalta(falta);
  if (!AX.perfil) return void axAbre();
  const cat = axCatalogo(), P = AX.perfil;
  const fueraC = new Set(P.catFuera), fueraM = new Set(P.modFuera), fueraF = new Set(P.famFuera), pf = new Set(P.paresFuera);
  const sinCats = cat.cats.length === 1 && cat.cats[0].v === AX_SIN_CAT;
  const esps = [...new Set(cat.mods.filter(m => !fueraM.has(m.v)).map(m => axEspDe(P, m.v)))].sort(axCmpEsp);
  let h = '<div class="axFila" style="justify-content:space-between">' +
    '<div class="axNota" style="flex:1;min-width:260px">Antes de calcular, decide qué no entra: las categorías, familias o tipos que no aportan y las parejas de ' +
    'especialidades que no quieres cruzar. Lo que elijas se recuerda para este federado. Todo el federado se calcula por zonas, sin tope de elementos.' +
    (AX.perfilNuevo ? ' <span class="axTag">primera vez: las categorías sugeridas ya están fuera</span>' : '') + '</div>' +
    '<div class="axFila"><span class="axNota" id="axEstim"></span><button class="axGo" data-ax="analizar" id="axAnalizar"' + (AX.corriendo ? ' disabled' : '') + '>Analizar</button></div></div>';
  if (sinCats) h += '<div class="axNota" style="color:var(--atencion,#E8A33D);margin-top:6px">El índice no trae categorías: todo cae en «' + AX_SIN_CAT + '». Márcala si quieres analizar igual.</div>';
  h += '<div class="axCfg">';
  // modelos
  h += '<div class="axCard"><h4>Modelos y especialidades <span class="n">' + cat.mods.length + '</span></h4>' +
    '<div class="axNota" style="margin-bottom:4px">El código de especialidad sale del nombre del modelo; si no es el correcto, cámbialo (va a la matriz).</div><div class="axLista" style="max-height:230px">';
  for (const m of cat.mods) {
    h += '<label title="' + axEsc(m.v) + '"><input type="checkbox" data-axc="mod" data-val="' + axEsc(m.v) + '"' + (fueraM.has(m.v) ? '' : ' checked') + '>' +
      '<span class="c">' + axEsc(m.v) + (m.n && m.conCat < m.n * 0.02 ? ' <span class="axTag" title="Sus elementos no traen categoría en el índice: caen en «' + AX_SIN_CAT + '». Marca esa categoría para que entren.">sin categorías en el índice</span>' : '') +
      '</span><input class="axIn" data-axc="esp" data-val="' + axEsc(m.v) + '" value="' + axEsc(axEspDe(P, m.v)) + '" style="width:58px;text-transform:uppercase" maxlength="12">' +
      '<span class="n">' + axN(m.n) + '</span></label>';
  }
  h += '</div></div>';
  // categorias
  const q = axNorm(AX.qCat);
  h += '<div class="axCard"><h4>Categorías <span class="n">' + (cat.cats.length - cat.cats.filter(x => fueraC.has(x.v)).length) + ' de ' + cat.cats.length + ' entran</span></h4>' +
    '<div class="axFila" style="margin-bottom:4px"><input class="axIn" data-axi="qCat" placeholder="Buscar categoría…" value="' + axEsc(AX.qCat) + '" style="flex:1;min-width:120px">' +
    '<button class="sm" data-ax="catTodas">Todas</button><button class="sm" data-ax="catNinguna">Ninguna</button>' +
    '<button class="sm" data-ax="catSug" title="Deja fuera las que casi nunca se quieren chocar: armaduras, ejes, niveles, ambientes, anotaciones, mobiliario, señalética…">Sugeridas fuera</button></div><div class="axLista" id="axCats">';
  for (const x of cat.cats) {
    if (q && axNorm(x.v).indexOf(q) < 0) continue;
    h += '<label><input type="checkbox" data-axc="cat" data-val="' + axEsc(x.v) + '"' + (fueraC.has(x.v) ? '' : ' checked') + '>' +
      '<span class="c">' + axEsc(x.v) + '</span>' + (axSugerida(x.v) ? '<span class="axTag" title="Sugerida fuera">suele no aportar</span>' : '') +
      '<span class="n">' + axN(x.n) + '</span></label>';
  }
  h += '</div></div>';
  // familias y tipos
  const qf = axNorm(AX.qFam);
  const coinc = qf ? cat.fams.filter(f => axNorm(f.v).indexOf(qf) >= 0) : cat.fams.filter(f => fueraF.has(f.v));
  h += '<div class="axCard"><h4>Familias y tipos <span class="n">(opcional)</span></h4>' +
    '<div class="axFila" style="margin-bottom:4px"><input class="axIn" data-axi="qFam" placeholder="Buscar familia… (p. ej. malla, soporte)" value="' + axEsc(AX.qFam) + '" style="flex:1;min-width:150px">' +
    '<button class="sm" data-ax="reglaFam"' + (qf ? '' : ' disabled') + ' title="Deja fuera, ahora y en las próximas versiones del modelo, todo elemento cuyo NOMBRE, familia o tipo contenga este texto (aunque el buscador de familias no encuentre ninguna)">Quitar lo que contiene esto</button></div>' +
    '<div class="axNota" style="margin-bottom:4px">' + (qf ? axN(coinc.length) + ' familia(s) coinciden; desmarca las que no entran.' : (coinc.length ? 'Familias que dejaste fuera:' : 'Escribe un texto y pulsa «Quitar lo que contiene esto»: sale todo elemento que lo lleve en su nombre, familia o tipo.')) + '</div>' +
    (coinc.length ? '<div class="axLista" style="max-height:170px">' : '<div>');
  for (const f of coinc.slice(0, 300)) {
    h += '<label><input type="checkbox" data-axc="fam" data-val="' + axEsc(f.v) + '"' + (fueraF.has(f.v) ? '' : ' checked') + '><span class="c">' + axEsc(f.v) + '</span><span class="n">' + axN(f.n) + '</span></label>';
  }
  if (coinc.length > 300) h += '<div class="axNota">… y ' + axN(coinc.length - 300) + ' más (afina la búsqueda o usa la regla).</div>';
  h += '</div><div class="axFila" style="margin-top:6px"><input class="axIn" id="axTipTxt" placeholder="Otro texto en nombre, familia o tipo…" style="flex:1;min-width:150px">' +
    '<button class="sm" data-ax="reglaTip">Quitar</button></div>';
  if (P.reglas.length) {
    h += '<div style="margin-top:6px">';
    P.reglas.forEach((r, i) => {
      h += '<span class="axChip" data-ax="reglaQuita" data-i="' + i + '" title="Quitar esta regla">' + axEsc(axReglaTxt(r)) + ' ×</span> ';
    });
    h += '</div>';
  }
  h += '</div>';
  // parejas
  h += '<div class="axCard"><h4>Parejas de especialidades a cruzar</h4><div class="axNota" style="margin-bottom:4px">Desmarca las parejas que no quieres analizar (la diagonal es dentro de una misma especialidad).</div>' +
    '<div class="axFila" style="margin-bottom:6px"><button class="sm" data-ax="parTodas">Todas</button><button class="sm" data-ax="parDistintas">Solo entre especialidades distintas</button></div>' +
    '<div class="axMat"><table class="axPares"><tr><th></th>' + esps.map(e => '<th>' + axEsc(e) + '</th>').join('') + '</tr>';
  esps.forEach((ea, i) => {
    h += '<tr><th style="text-align:right">' + axEsc(ea) + '</th>';
    esps.forEach((eb, j) => {
      if (j < i) { h += '<td></td>'; return; }
      const k = axPar(ea, eb);
      h += '<td><input type="checkbox" data-axc="par" data-val="' + axEsc(k) + '"' + (pf.has(k) ? '' : ' checked') + ' title="' + axEsc(ea + ' × ' + eb) + '"></td>';
    });
    h += '</tr>';
  });
  h += '</table></div>' +
    '<div class="axFila" style="margin-top:10px"><label class="axNota">Tolerancia (cm) <input class="axIn" type="number" step="0.1" min="0" data-axc="tol" value="' + P.tol + '" style="width:70px" title="Solape mínimo para contar una interferencia"></label>' +
    '<label class="axNota"><input type="checkbox" data-axc="iaAuto"' + (P.iaAuto ? ' checked' : '') + '> Resumen y prioridades de la IA al terminar</label></div>' +
    '<div class="axNota" style="margin-top:8px"><a class="axLink" data-ax="anterior">Cálculo anterior (por familias)</a> · el de siempre, por si quieres comparar.</div></div>';
  h += '</div>';
  c.innerHTML = h;
  axEstima();
}

/* Cuantos elementos del indice entran con lo elegido (con un respiro tras cada cambio). */
function axEstima() {
  clearTimeout(AX.tEstima);
  AX.tEstima = setTimeout(() => {
    const el = document.getElementById('axEstim');
    if (!el || !AX.perfil) return;
    try {
      const I = axIndice(), ex = axExcluye(AX.perfil);
      let n = 0;
      const conNom = axReglasDeNombre(AX.perfil) && typeof labelOf === 'function';
      for (const k of I.todas) {
        const x = axInfo(I, k);
        if (conNom) { try { x.nom = labelOf(decMi(k), decId(k)); } catch (e) {} }
        if (!ex(x)) n++;
      }
      AX.estimado = n;
      el.textContent = '≈ ' + axN(n) + ' de ' + axN(I.todas.size) + ' elementos del índice entran';
    } catch (e) { el.textContent = ''; }
  }, 250);
}

/* ---------- progreso ---------- */
function axPintaProgreso() {
  const c = document.getElementById('axCuerpo');
  if (!c) return;
  const p = AX.prog || {};
  let pct = 0, txt = 'Preparando…';
  const t = (Date.now() - (AX.t0 || Date.now())) / 1000;
  if (p.fase === 'geometria') { txt = 'Esperando a que termine de llegar la geometría del modelo (' + Math.round(p.s || 0) + ' s)…'; pct = 2; }
  else if (p.fase === 'piezas') { pct = 3 + 22 * (p.hechos / Math.max(1, p.total)); txt = 'Asignando cada pieza a su elemento: ' + axN(p.hechos) + ' de ' + axN(p.total) + ' piezas · ' + axN(p.elementos) + ' elementos entran'; }
  else if (p.fase === 'zonas') { pct = 25 + 70 * (p.hechos / Math.max(1, p.total)); txt = 'Zona ' + axN(p.zona) + ' de ' + axN(p.zonas) + ' · ' + axN(p.elementos) + ' elementos · ' + axN(p.encontradas || 0) + ' interferencias confirmadas' + (p.pendientes ? ' (' + axN(p.pendientes) + ' por confirmar)' : ''); }
  else if (p.fase === 'reintento') { pct = 95 + 5 * (p.hechos / Math.max(1, p.total)); txt = 'Volviendo a medir con cupo fresco lo que quedó aproximado: ' + axN(p.hechos) + ' de ' + axN(p.total); }
  let eta = '';
  if (pct > 8 && pct < 99) { const r = t * (100 - pct) / pct; eta = ' · faltan ~' + (r > 90 ? Math.round(r / 60) + ' min' : Math.round(r) + ' s'); }
  c.innerHTML = '<div style="max-width:720px;margin:30px auto"><div style="font-size:15px;font-weight:600">Analizando interferencias de todo el federado</div>' +
    '<div class="axBar"><i style="width:' + Math.min(100, pct).toFixed(1) + '%"></i></div><div id="axProgTxt">' + axEsc(txt) + '</div>' +
    '<div class="axNota" style="margin-top:4px">' + Math.round(t) + ' s' + eta + '. Puedes mover o cerrar esta ventana: el cálculo sigue y el resultado se guarda.</div>' +
    '<div style="margin-top:14px"><button class="sm" data-ax="cancelar"' + (AX.cancelar ? ' disabled' : '') + '>' + (AX.cancelar ? 'Cancelando…' : 'Cancelar') + '</button></div></div>';
}

async function axAnaliza() {
  if (AX.corriendo) return;
  const falta = axListo();
  if (falta) return axPintaFalta(falta);
  axGuardaPerfil();
  AX.corriendo = true; AX.cancelar = false; AX.prog = { fase: 'prepara' }; AX.t0 = Date.now(); AX.vista = 'progreso';
  axPinta();
  const estadoPrevio = (() => { try { return viewer.getState(); } catch (e) { return null; } })();
  let res = null, error = '';
  try {
    // todo visible antes de calcular (como computeClashes: sin malla cargada no hay triangulos que leer)
    try { viewer.setGhosting(false); models.forEach(m => { showModelPar(m); viewer.isolate([], m); }); viewer.impl.invalidate(true, true, true); } catch (e) {}
    await new Promise(r => setTimeout(r, 350));
    const tg = Date.now();
    while (models.some(m => { try { return m.isLoadDone && !m.isLoadDone(); } catch (e) { return false; } }) && Date.now() - tg < 120000 && !AX.cancelar) {
      AX.prog = { fase: 'geometria', s: (Date.now() - tg) / 1000 };
      if (AX.vista === 'progreso' && AX.abierto) axPintaProgreso();
      await new Promise(r => setTimeout(r, 500));
    }
    let ultimoPinte = 0;
    res = await axCalcula(AX.perfil, {
      avisa: (p) => { AX.prog = p; if (AX.vista === 'progreso' && AX.abierto && Date.now() - ultimoPinte > 200) { ultimoPinte = Date.now(); axPintaProgreso(); } },
      cancelado: () => AX.cancelar,
      zonaMax: (typeof window !== 'undefined' && window.__axZonaMax) || 0,
    });
  } catch (e) { error = (e && e.message) || String(e); console.error('[analisis-interferencias]', e); }
  try { if (estadoPrevio) viewer.restoreState(estadoPrevio); } catch (e) {}
  AX.corriendo = false;
  if (!res) {
    AX.vista = AX.res ? 'resultado' : 'config';
    axPinta();
    if (error) axAviso('No se pudo terminar el análisis: ' + error);
    return;
  }
  AX.res = res; AX.F = {}; AX.pag = 0; AX.sel = -1; AX.verSin = false; AX.iaEstado = '';
  AX.guardado = '';
  AX.vista = 'resultado';
  if (AX.abierto) axPinta();
  try { if (!AX.abierto && typeof avisoFiltros === 'function') avisoFiltros('Análisis de interferencias listo: ' + axN(res.filas.length) + ' confirmadas.'); } catch (e) {}
  await axGuardaServidor();
  if (AX.perfil.iaAuto && res.filas.length) axPideIA();
}

function axAviso(t) { try { if (typeof avisoFiltros === 'function') return avisoFiltros(t); } catch (e) {} try { alert(t); } catch (e) {} }

async function axGuardaServidor() {
  if (!AX.res) return;
  const pr = (typeof nav !== 'undefined' && nav && nav.project) || '';
  try {
    const r = await api('/api/interf/ultimo', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proyecto: pr, clave: AX.clave, datos: axCompacta(AX.res) }) });
    AX.guardado = 'Guardado en el servidor ' + axFechaTxt(r.guardado || new Date().toISOString());
  } catch (e) { AX.guardado = 'No se guardó en el servidor (' + ((e && e.message) || e) + '): el resultado sigue aquí mientras no cierres el visor.'; }
  const g = document.getElementById('axGuardado');
  if (g) g.textContent = AX.guardado;
}

/* ---------- resultado ---------- */
function axModelosIguales() {
  if (!AX.res) return false;
  const ahora = ((typeof session !== 'undefined' && session.docs) || []).map(d => d.urn);
  const antes = AX.res.urns || [];
  return ahora.length === antes.length && ahora.every((u, i) => u === antes[i]);
}

function axPintaResultado() {
  const c = document.getElementById('axCuerpo');
  if (!c) return;
  const R = AX.res, E = R.els, F = AX.F;
  const vis = axFiltra(R.filas, E, F);
  const k = axKpis(vis, E), kAll = axKpis(R.filas, E);
  const hay = Object.keys(F).some(x => x !== 'no' && F[x] != null);
  const mismos = axModelosIguales();
  let h = '<div class="axFila" style="justify-content:space-between">' +
    '<div class="axNota" style="flex:1;min-width:280px">' + axEsc(axFechaTxt(R.fecha)) + ' · tolerancia ' + R.tolCm + ' cm · ' + axN(R.nElem) + ' elementos analizados en ' +
    axN(R.zonas) + ' zona(s) · ' + R.seg + ' s' + (R.recortado ? ' · <span style="color:var(--atencion,#E8A33D)">guardadas las ' + axN(AX_FILAS_MAX) + ' más graves de ' + axN(R.totalFilas) + '</span>' : '') +
    '<br><span id="axGuardado">' + axEsc(AX.guardado) + '</span>' +
    axSinElementosHtml(R.sinElementos) +
    (mismos ? '' : '<br><span style="color:var(--atencion,#E8A33D)">Este análisis es de otra versión de los modelos (o de otra carga): las filas no se pueden ubicar en el modelo. Vuelve a analizar para actualizarlo.</span>') +
    '</div><div class="axFila"><button class="sm" data-ax="vista" data-v="config">Qué entra</button><button class="sm" data-ax="exporta" title="Todo el resultado (cifras, matrices, gráficos, IA y lista) en HTML o PDF, con las capturas de las interferencias que elijas">Exportar HTML / PDF</button><button class="axGo" data-ax="analizar"' + (AX.corriendo ? ' disabled' : '') + '>Volver a analizar</button></div></div>';
  // cifras
  const kpi = (t, v, extra, sel, tip) => '<div class="axKpi' + (sel ? ' sel' : '') + '"' + (extra || '') + (tip ? ' data-tip="' + axEsc(tip) + '"' : '') + '><div class="v">' + v + '</div><div class="t">' + t + '</div></div>';
  h += '<div class="axKpis">' +
    kpi('Interferencias confirmadas', axN(k.total) + (hay ? '<span class="axNota" style="font-size:11px"> de ' + axN(kAll.total) + '</span>' : ''), '', false, 'Confirmadas por geometría (triángulo contra triángulo)') +
    ['grave', 'media', 'leve'].map(cr => kpi('<span class="axC ' + cr + '">' + AX_CRIT_ICO[cr] + ' ' + AX_CRIT_TXT[cr] + 's</span>', axN(k[cr]),
      ' data-ax="f" data-dim="crit" data-val="' + cr + '"', F.crit === cr,
      cr === 'grave' ? 'Entre especialidades distintas con 5 cm o más, o contra estructura con 2 cm o más' : cr === 'media' ? 'Entre especialidades con 1 a 5 cm, o en la misma especialidad con 5 cm o más' : 'El resto: ajustes de modelado')).join('') +
    kpi('Especialidades', axN(k.esps), '', false, 'Especialidades que aparecen en las interferencias a la vista') +
    kpi('Elementos implicados', axN(k.elementos), '', false, 'Elementos distintos en las interferencias a la vista') +
    kpi('Sin confirmar', '≈ ' + axN(R.sin.length), ' data-ax="verSin"', AX.verSin, 'Las cajas se cruzan pero la geometría no se pudo medir: no cuentan en el total ni en los gráficos. Pulsa para verlas en la lista.') +
    '</div>';
  // filtros activos
  h += '<div class="axChips">' + (hay ? '<span class="axNota">Filtros:</span>' : '<span class="axNota">Pulsa una celda de la matriz, una barra o una cifra para filtrar todo.</span>');
  const nomDim = { mat: 'Matriz', crit: 'Criticidad', niv: 'Nivel', cat: 'Categoría', pcat: 'Categorías', ptip: 'Tipos', el: 'Elemento', q: 'Buscar' };
  for (const d of Object.keys(F)) {
    if (F[d] == null || d === 'no') continue;
    let v = F[d];
    if (d === 'mat') v = (v.slice(0, 3) === 'par' ? v.slice(4).replace('|', ' × ') : v.slice(4) + ' (todas)');
    if (d === 'el') v = (E[v] && E[v].nom) || v;
    if (d === 'crit') v = AX_CRIT_TXT[v];
    if (d === 'ptip') v = axParTipoTxt(v);
    h += '<span class="axChip" data-ax="quitaf" data-dim="' + d + '" title="Quitar este filtro">' + nomDim[d] + ': ' + axEsc(v) + ' ×</span>';
  }
  if (hay) h += '<a class="axLink" data-ax="quitaTodo" style="font-size:11.5px">quitar todos</a>';
  h += '</div>';
  // graficos
  h += '<div class="axGrid">' +
    '<div class="axCard ancha" id="axG-mat">' + axGrafico('mat', false) + '</div>' +
    ['crit', 'pcat', 'niv', 'cat', 'el'].map(g => '<div class="axCard" id="axG-' + g + '">' + axGrafico(g, false) + '</div>').join('') +
    '<div class="axCard" id="axG-no">' + axQuitaCard() + '</div>' +
    '</div>';
  // IA
  h += '<div class="axCard" style="margin-top:10px"><h4>Resumen y prioridades (IA)<button class="axAmp" data-ax="ia" style="margin-left:auto">' + (R.ia ? 'Volver a generar' : 'Generar') + '</button></h4>' +
    '<div class="axIA" id="axIA">' + axPintaIA() + '</div></div>';
  // lista
  h += '<div class="axCard" style="margin-top:10px" id="axListaCard">' + axPintaLista(vis) + '</div>';
  c.innerHTML = h;
}

/** v1.482 · La tarjeta «Quitar del resultado»: textos que sacan interferencias de lo ya calculado (cifras, matrices, gráficos, lista y exportaciones). */
function axQuitaCard() {
  const R = AX.res, F = AX.F, no = F.no || [];
  const fuera = no.length ? axFiltra(R.filas, R.els, F, 'no').length - axFiltra(R.filas, R.els, F).length : 0;
  let h = '<h4>Quitar del resultado <span class="n">' + (no.length ? axN(fuera) + ' quitada(s)' : '') + '</span></h4>' +
    '<div class="axFila"><input type="text" id="axNoTxt" placeholder="Texto en nombre, familia o tipo…" style="flex:1;min-width:140px" title="Saca del resultado toda interferencia en la que el nombre, la familia o el tipo de cualquiera de sus dos elementos contenga este texto. No vuelve a calcular.">' +
    '<button class="sm" data-ax="noMas">Quitar lo que contiene esto</button></div>';
  h += no.length ? '<div class="axChips">' + no.map((t, i) => '<span class="axChip" data-ax="noQuita" data-i="' + i + '" title="Volver a mostrar lo que contiene este texto">nombre, familia o tipo contiene «' + axEsc(t) + '» ×</span>').join('') + '<a class="axLink" data-ax="noTodo" style="font-size:11.5px">mostrar todo de nuevo</a></div>'
    : '<div class="axNota" style="margin-top:6px">Para no ver en el resultado lo que no interesa (p. ej. «puerta») sin volver a analizar. Vale para las cifras, las matrices, los gráficos, la lista y lo que se exporte. Para dejarlo fuera del cálculo desde el inicio, usa «Qué entra».</div>';
  return h;
}
function axPintaIA() {
  const R = AX.res;
  if (AX.iaEstado === 'pensando') return '<span class="axNota">La IA está leyendo las cifras del análisis…</span>';
  if (AX.iaEstado && AX.iaEstado !== 'pensando') return '<span class="axNota" style="color:var(--atencion,#E8A33D)">' + axEsc(AX.iaEstado) + '</span>';
  if (!R.ia || !R.ia.texto) return '<span class="axNota">' + (R.filas.length ? 'Pulsa «Generar» para que la IA resuma el análisis y proponga prioridades (solo viajan las cifras agregadas, no el modelo).' : 'No hay interferencias confirmadas que resumir.') + '</span>';
  return axTextoIA(R.ia.texto) + '<div class="axNota" style="margin-top:4px">' + axEsc(axFechaTxt(R.ia.fecha)) + (R.ia.quien ? ' · ' + axEsc(R.ia.quien) : '') +
    ' · la IA lee las cifras de arriba; revisa las prioridades con el equipo.</div>';
}

async function axPideIA() {
  const R = AX.res;
  if (!R || !R.filas.length || AX.iaEstado === 'pensando') return;
  AX.iaEstado = 'pensando';
  const z = document.getElementById('axIA');
  if (z) z.innerHTML = axPintaIA();
  try {
    const d = await api('/api/interf/ia', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proyecto: (typeof nav !== 'undefined' && nav && (nav.projectName || nav.project)) || '', federado: (R.modelos || []).join(' + '), resumen: axParaIA(R) }) });
    R.ia = { texto: String(d.texto || ''), quien: d.quien || '', fecha: d.fecha || new Date().toISOString() };
    AX.iaEstado = '';
    axGuardaServidor();
  } catch (e) {
    AX.iaEstado = (e && e.detalle && e.detalle.mensaje) || ('La IA no respondió: ' + ((e && e.message) || e));
  }
  const z2 = document.getElementById('axIA');
  if (z2) z2.innerHTML = axPintaIA();
  const b = document.querySelector('#axVentana [data-ax="ia"]');
  if (b) b.textContent = R.ia ? 'Volver a generar' : 'Generar';
}

/* Colores: la matriz en una sola tinta (de oscuro a claro: mas interferencias); la criticidad con su icono y su nombre. */
const AX_RAMPA = ['#123039', '#16495A', '#1B6779', '#22889E', '#38C6E0', '#8FE3F2'];
const AX_COL_CRIT = { grave: '#E5534B', media: '#E8A33D', leve: '#5D7186' };
function axTinta(n, max) {
  if (!n) return null;
  const t = Math.min(1, n / Math.max(1, max)), L = AX_RAMPA.length;
  const i = Math.max(0, Math.min(L - 1, Math.ceil(t * L) - 1));
  return { fondo: AX_RAMPA[i], texto: i >= 4 ? '#06222B' : '#E8EEF5' };
}

/** Un grafico, chico (en el dashboard) o grande (en la ventana ampliada). */
function axGrafico(g, grande) {
  const R = AX.res, E = R.els, F = AX.F, def = AX_GRAF[g];
  const lista = axFiltra(R.filas, E, F, def.dim);
  const sel = F[def.dim];
  const amp = grande ? '' : '<button class="axAmp" data-ax="zoom" data-g="' + g + '" title="Ampliar">⤢</button>';
  const conmuta = g !== 'mat' ? '' : '<span class="axPest" style="margin-left:10px;font-weight:400"><button data-ax="matModo" data-v="esp"' + (AX.matModo === 'tipo' ? '' : ' class="on"') +
    '>Por especialidad</button><button data-ax="matModo" data-v="tipo"' + (AX.matModo === 'tipo' ? ' class="on"' : '') + ' title="La misma matriz, abierta en los tipos de cada especialidad">Por tipo</button></span>';
  if (g === 'mat' && AX.matModo === 'tipo') return axGraficoTipos(grande, amp, conmuta);
  if (g === 'mat') {
    const M = axMatriz(lista, E, R.esps);
    let max = 0, tot = new Map();
    for (const [kk, c] of M.celdas) { if (c.n > max) max = c.n; const [a, b] = kk.split('|'); tot.set(a, (tot.get(a) || 0) + c.n); if (b !== a) tot.set(b, (tot.get(b) || 0) + c.n); }
    let h = '<h4>' + def.t + ' <span class="n">' + axN(lista.length) + '</span>' + conmuta + amp + '</h4>' +
      '<div class="axNota" style="margin-bottom:4px">Cada celda: interferencias entre dos especialidades (la diagonal, dentro de la misma) y cuántas son graves. Pulsa una celda o una especialidad.</div>' +
      '<div class="axMat"><table><tr><th class="esq"></th>' +
      M.esps.map(e => '<th data-ax="f" data-dim="mat" data-val="esp:' + axEsc(e) + '" class="' + (sel === 'esp:' + e ? 'sel' : '') + '" data-tip="' + axEsc(e + ': todas sus interferencias') + '">' + axEsc(e) + '</th>').join('') +
      '<th class="esq">Total</th></tr>';
    M.esps.forEach((ea, i) => {
      h += '<tr><th data-ax="f" data-dim="mat" data-val="esp:' + axEsc(ea) + '" class="' + (sel === 'esp:' + ea ? 'sel' : '') + '" style="text-align:right">' + axEsc(ea) + '</th>';
      M.esps.forEach((eb, j) => {
        if (j < i) { h += '<td class="vacia"></td>'; return; }
        const kk = axPar(ea, eb), c = M.celdas.get(kk), n = c ? c.n : 0, tin = axTinta(n, max);
        const cls = (n ? '' : 'cero') + (i === j ? ' diag' : '') + (sel === 'par:' + kk ? ' sel' : '');
        const tip = ea + ' × ' + eb + (i === j ? ' (dentro de ' + ea + ')' : '') + ': ' + axN(n) + ' interferencia(s)' +
          (c ? ' · ' + c.grave + ' graves, ' + c.media + ' medias, ' + c.leve + ' leves · la mayor penetra ' + (c.max * 100).toFixed(1) + ' cm' : '');
        h += '<td class="' + cls + '" data-ax="f" data-dim="mat" data-val="par:' + axEsc(kk) + '" data-tip="' + axEsc(tip) + '"' +
          (tin ? ' style="background:' + tin.fondo + ';color:' + tin.texto + '"' : '') + '>' + (n ? '<b>' + axN(n) + '</b>' + (c.grave ? '<span class="g">' + AX_CRIT_ICO.grave + ' ' + c.grave + '</span>' : '') : '·') + '</td>';
      });
      h += '<td class="tot">' + axN(tot.get(ea) || 0) + '</td></tr>';
    });
    h += '</table></div><div class="axLey"><span>Menos</span>' + AX_RAMPA.map(c => '<i style="background:' + c + ';margin:0"></i>').join('') + '<span>Más</span><span>' + AX_CRIT_ICO.grave + ' = graves</span></div>';
    return h;
  }
  let filas = [];
  if (g === 'crit') filas = ['grave', 'media', 'leve'].map(cr => { const n = lista.filter(f => f.c === cr).length; return { k: cr, n, et: AX_CRIT_ICO[cr] + ' ' + AX_CRIT_TXT[cr], grave: cr === 'grave' ? n : 0, media: cr === 'media' ? n : 0, leve: cr === 'leve' ? n : 0 }; });
  else if (g === 'niv') filas = axCuenta(lista, f => [axNivel(f, E)]);
  else if (g === 'cat') filas = axCuenta(lista, f => [E[f.a].cat, E[f.b].cat]);
  else if (g === 'pcat') filas = axCuenta(lista, f => [axParCat(E[f.a].cat, E[f.b].cat)]);
  else if (g === 'el') filas = axCuenta(lista, f => [f.a, f.b]).map(x => Object.assign(x, { et: E[x.k].nom + ' · ' + E[x.k].cat }));
  const tope = grande ? 40 : 8, max = filas.reduce((m, x) => Math.max(m, x.n), 0), total = lista.length;
  let h = '<h4>' + def.t + ' <span class="n">' + axN(filas.length) + '</span>' + amp + '</h4>';
  if (g !== 'crit') h += '<div class="axLey">' + ['grave', 'media', 'leve'].map(cr => '<span><i style="background:' + AX_COL_CRIT[cr] + '"></i>' + AX_CRIT_TXT[cr] + 's</span>').join('') + '</div>';
  h += '<div class="' + (sel != null ? 'axAtenua' : '') + '">';
  if (!filas.length || !total) h += '<div class="axNota">Nada con estos filtros.</div>';
  for (const x of filas.slice(0, tope)) {
    const et = x.et || x.k, pct = total ? Math.round(100 * x.n / total) : 0;
    const segs = ['grave', 'media', 'leve'].filter(cr => x[cr]).map(cr => '<span class="seg" style="width:' + (100 * x[cr] / Math.max(1, max)).toFixed(2) + '%;background:' + AX_COL_CRIT[cr] + '"></span>').join('');
    const tip = String(et).replace(/^[▲◆●] /, '') + ': ' + axN(x.n) + ' interferencia(s) · ' + pct + ' % de las ' + axN(total) + (g !== 'crit' ? ' · ' + x.grave + ' graves, ' + x.media + ' medias, ' + x.leve + ' leves' : '');
    h += '<div class="axBarra' + (sel != null && String(sel) === String(x.k) ? ' sel' : '') + '" data-ax="f" data-dim="' + def.dim + '" data-val="' + axEsc(x.k) + '" data-tip="' + axEsc(tip) + '">' +
      '<span class="et">' + (g === 'crit' ? '<span class="axC ' + x.k + '">' + axEsc(et) + '</span>' : axEsc(et)) + '</span><span class="pista">' + segs + '</span><span class="vl">' + axN(x.n) + '</span></div>';
  }
  if (filas.length > tope) h += '<div class="axNota" style="margin-top:3px">… y ' + axN(filas.length - tope) + ' más' + (grande ? '' : ' (amplía para verlas)') + '</div>';
  h += '</div>';
  return h;
}

/*
 * v1.471 — LA MATRIZ POR TIPO (pedido de Erick, con su dibujo): la matriz de especialidades, abierta en los TIPOS de cada
 * una. Para que se pueda leer salen los tipos con mas interferencias de cada especialidad (3, 5, 10 o 20: se elige); con
 * una pareja de especialidades filtrada (clic en su celda, en «Por especialidad») salen solo los tipos de esas dos.
 */
function axGraficoTipos(grande, amp, conmuta) {
  const R = AX.res, E = R.els, F = AX.F;
  const lista = axFiltra(R.filas, E, F, 'ptip'), sel = F.ptip, tope = AX.matTope || 5;
  const M = axMatrizTipos(lista, E, tope);
  const cols = [];
  M.grupos.forEach((g, gi) => g.tipos.forEach((t, ti) => cols.push({ k: t.k, tipo: t.tipo, n: t.n, esp: g.esp, gi, pri: ti === 0 })));
  let max = 0;
  for (let r = 0; r < cols.length; r++) for (let c = r; c < cols.length; c++) { const x = M.celdas.get(axParTipoK(cols[r].k, cols[c].k)); if (x && x.n > max) max = x.n; }
  let h = '<h4>Matriz de interferencias por tipo <span class="n">' + axN(lista.length) + '</span>' + conmuta +
    '<span class="axNota" style="font-weight:400;margin-left:8px;white-space:nowrap;text-transform:none">Tipos por especialidad</span><select class="axIn" data-axc="matTope" style="padding:1px 4px;width:auto;flex:none">' +
    [3, 5, 10, 20].map(n => '<option value="' + n + '"' + (n === tope ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' + amp + '</h4>' +
    '<div class="axNota" style="margin-bottom:4px">Cada especialidad, abierta en sus tipos con más interferencias. Cada celda: interferencias entre dos tipos. Pulsa una celda para filtrar' +
    (F.mat ? '' : '; para ver todos los tipos de dos especialidades, pulsa antes su celda en «Por especialidad»') + '. La matriz completa, con todos los tipos, va en el Excel.</div>';
  if (!cols.length) return h + '<div class="axNota">Nada con estos filtros.</div>';
  h += '<div class="axMatT"><table><tr><th class="esq" colspan="2"></th>' +
    M.grupos.map(g => '<th class="grp sep" colspan="' + g.tipos.length + '" data-tip="' + axEsc(g.esp + ': ' + g.tipos.length + ' de ' + g.total + ' tipos con interferencias') + '">' + axEsc(g.esp) + '</th>').join('') + '</tr>' +
    '<tr><th class="esq" colspan="2"></th>' + cols.map(c => '<th class="vt' + (c.pri ? ' sep' : '') + '" data-tip="' + axEsc(c.esp + ' \u00b7 ' + c.tipo + ': ' + axN(c.n) + ' interferencia(s)') + '"><span>' + axEsc(c.tipo) + '</span></th>').join('') + '</tr>';
  cols.forEach((r, ri) => {
    h += '<tr' + (r.pri ? ' class="sepf"' : '') + '>';
    if (r.pri) h += '<th class="grp" rowspan="' + M.grupos[r.gi].tipos.length + '">' + axEsc(r.esp) + '</th>';
    h += '<th class="tn" data-tip="' + axEsc(r.esp + ' \u00b7 ' + r.tipo + ': ' + axN(r.n) + ' interferencia(s)') + '">' + axEsc(r.tipo) + '</th>';
    cols.forEach((c, ci) => {
      if (ci < ri) { h += '<td class="vacia' + (c.pri ? ' sep' : '') + '"></td>'; return; }
      const kk = axParTipoK(r.k, c.k), x = M.celdas.get(kk), n = x ? x.n : 0, tin = axTinta(n, max);
      if (!n) { h += '<td class="cero' + (c.pri ? ' sep' : '') + '"></td>'; return; }
      const tip = r.esp + ' \u00b7 ' + r.tipo + '  \u00d7  ' + c.esp + ' \u00b7 ' + c.tipo + ': ' + axN(n) + ' interferencia(s) \u00b7 ' + x.grave + ' graves, ' + x.media + ' medias, ' + x.leve + ' leves \u00b7 la mayor penetra ' + (x.max * 100).toFixed(1) + ' cm';
      h += '<td class="' + (c.pri ? 'sep ' : '') + (sel === kk ? 'sel' : '') + '" data-ax="f" data-dim="ptip" data-val="' + axEsc(kk) + '" data-tip="' + axEsc(tip) + '" style="background:' + tin.fondo + ';color:' + tin.texto + '">' + axN(n) + '</td>';
    });
    h += '</tr>';
  });
  h += '</table></div><div class="axLey"><span>Menos</span>' + AX_RAMPA.map(c => '<i style="background:' + c + ';margin:0"></i>').join('') + '<span>Más</span>' +
    M.grupos.filter(g => g.total > g.tipos.length).slice(0, 6).map(g => '<span>' + axEsc(g.esp) + ': ' + g.tipos.length + ' de ' + g.total + ' tipos</span>').join('') + '</div>';
  return h;
}

function axListaVista() {
  const R = AX.res;
  if (AX.verSin) return R.sin.slice();
  const vis = axFiltra(R.filas, R.els, AX.F);
  const o = AX.orden;
  if (o === 'prof') vis.sort((p, q) => q.d - p.d);
  else if (o === 'niv') vis.sort((p, q) => axNivel(p, R.els).localeCompare(axNivel(q, R.els)) || axOrden(p, q));
  else if (o === 'esp') vis.sort((p, q) => axPar(R.els[p.a].esp, R.els[p.b].esp).localeCompare(axPar(R.els[q.a].esp, R.els[q.b].esp)) || axOrden(p, q));
  return vis;
}

function axPintaLista() {
  const R = AX.res, E = R.els, L = axListaVista();
  AX.vistaLista = L;
  const pags = Math.max(1, Math.ceil(L.length / AX_PAG));
  if (AX.pag >= pags) AX.pag = pags - 1;
  const desde = AX.pag * AX_PAG, hasta = Math.min(L.length, desde + AX_PAG);
  let h = '<h4>' + (AX.verSin ? 'Sin confirmar (≈)' : 'Interferencias') + ' <span class="n">' + axN(L.length) + '</span>' +
    '<span style="margin-left:auto;display:flex;gap:6px;align-items:center;font-weight:400">' +
    (AX.verSin ? '<button class="sm" data-ax="verSin">Volver a las confirmadas</button>' :
      '<input class="axIn" type="search" data-axi="qLista" placeholder="Buscar en la lista… (elemento, categoría, familia, tipo, nivel, modelo)" value="' + axEsc(AX.F.q || '') + '" style="width:300px;max-width:32vw;font-weight:400" title="Filtra la lista, las cifras, la matriz y los gráficos por las palabras que escribas">' +
      '<span class="axNota">Orden</span><select class="axIn" data-axc="orden" title="Orden de la lista" style="width:auto;flex:none"><option value="crit"' + (AX.orden === 'crit' ? ' selected' : '') + '>Criticidad</option>' +
      '<option value="prof"' + (AX.orden === 'prof' ? ' selected' : '') + '>Penetración</option><option value="esp"' + (AX.orden === 'esp' ? ' selected' : '') + '>Especialidades</option>' +
      '<option value="niv"' + (AX.orden === 'niv' ? ' selected' : '') + '>Nivel</option></select>') +
    '<button class="sm" data-ax="aislar" title="Muestra en el modelo TODAS las interferencias de la lista a la vez (A en rojo, B en verde), con el resto transparente">Mostrar total de interferencias</button>' +
    '<button class="sm" data-ax="excel">Excel</button>' +
    '<button class="sm" data-ax="aClash" title="Lleva estas interferencias a «Interferencias por conjuntos»">A «Por conjuntos»</button></span></h4>';
  // v1.471: al elegir una fila, los tres aislamientos de «Interferencias por conjuntos» (el mismo estado: lo que se elija aqui vale alli)
  const modo = (typeof clashGhost !== 'undefined' && typeof GHOST_MODES !== 'undefined') ? GHOST_MODES[clashGhost].mode : 'ghost';
  const marcadas = AX.marcas ? AX.marcas.size : 0;
  h += '<div class="axFila" style="margin:0 0 6px"><span class="axNota">Al elegir una fila:</span><span class="axModos">' +
    [['solo', 'Aislar todo', 'Solo los dos elementos que chocan; nada más en pantalla'], ['ghost', 'Aislar con transparencia', 'Los dos elementos, y el resto del modelo transparente'], ['show', 'Mostrar todo', 'Los dos elementos resaltados, con todo lo que hay alrededor']]
      .map(m => '<button data-ax="modo" data-v="' + m[0] + '"' + (modo === m[0] ? ' class="on"' : '') + ' title="' + m[2] + '">' + m[1] + '</button>').join('') + '</span>' +
    (AX.verSin ? '' : '<span class="axNota" style="margin-left:auto" id="axMarcasTxt">' + (marcadas ? axN(marcadas) + ' marcada(s) para capturas \u00b7 <a class="axLink" data-ax="marcasFuera">quitar marcas</a>' : 'Marca filas (\u2610) para exportarlas con su captura') + '</span>') + '</div>';
  if (AX.verSin) h += '<div class="axNota" style="margin-bottom:4px">Sus cajas se cruzan pero los triángulos no se pudieron comparar (malla sin cargar, demasiado grande o sin cupo). No se cuentan como interferencias. La cifra es el solape de las cajas, no una penetración.</div>';
  h += '<div style="max-height:420px;overflow:auto"><table class="axTabla"><tr>' + (AX.verSin ? '' : '<th title="Marcar las de esta página para exportarlas con captura"><input type="checkbox" data-axc="marcaPag"></th>') + '<th>#</th><th>' + (AX.verSin ? 'Motivo' : 'Criticidad') + '</th><th>Especialidades</th><th>Elemento A</th><th>Elemento B</th><th>Nivel</th><th class="num">' + (AX.verSin ? 'Solape de cajas' : 'Penetración') + '</th></tr>';
  const ws = AX.F.q ? axNorm(AX.F.q).split(/\s+/).filter(Boolean) : [];
  for (let i = desde; i < hasta; i++) {
    const f = L[i], A = E[f.a], B = E[f.b], nivF = axNivel(f, E);
    h += '<tr data-ax="fila" data-i="' + i + '" class="' + (AX.sel === i ? 'sel' : '') + '">' + (AX.verSin ? '' : '<td><input type="checkbox" data-axc="marca" data-i="' + i + '"' + (AX.marcas && AX.marcas.has(axMarcaDe(f)) ? ' checked' : '') + '></td>') + '<td class="num">' + (i + 1) + '</td>' +
      '<td>' + (AX.verSin ? '<span class="axNota">' + axEsc(AX_MOTIVO[f.motivo] || f.motivo) + '</span>' : '<span class="axC ' + f.c + '">' + AX_CRIT_ICO[f.c] + ' ' + AX_CRIT_TXT[f.c] + '</span>') + '</td>' +
      '<td>' + axEsc(A.esp + ' × ' + B.esp) + '</td>' +
      '<td>' + axCeldaEl(A, ws, nivF) + '</td>' +
      '<td>' + axCeldaEl(B, ws, nivF) + '</td>' +
      '<td>' + axResalta(nivF, ws) + '</td><td class="num">' + (AX.verSin ? '≈' : '') + (f.d * 100).toFixed(1) + ' cm</td></tr>';
  }
  h += '</table></div>';
  if (!L.length) h += '<div class="axNota" style="padding:8px">' + (AX.verSin ? 'Todo lo que se cruzaba quedó confirmado o descartado.' : 'Ninguna interferencia con estos filtros.') + '</div>';
  if (pags > 1) h += '<div class="axFila" style="margin-top:6px;justify-content:flex-end"><button class="sm" data-ax="pag" data-d="-1"' + (AX.pag ? '' : ' disabled') + '>‹</button>' +
    '<span class="axNota">Página ' + (AX.pag + 1) + ' de ' + pags + ' (' + axN(desde + 1) + '–' + axN(hasta) + ')</span><button class="sm" data-ax="pag" data-d="1"' + (AX.pag < pags - 1 ? '' : ' disabled') + '>›</button></div>';
  return h;
}

/* ---------- ampliar un grafico (ventana que se mueve y se estira) ---------- */
function axZoomVentana() {
  let z = document.getElementById('axZoom');
  if (z) return z;
  z = document.createElement('div');
  z.id = 'axZoom';
  z.className = 'hidden';
  z.innerHTML = '<div class="axCab" id="axZoomAsa"><b id="axZoomT"></b><span class="axSub"></span><span class="axX" data-ax="zoomCerrar" title="Cerrar">×</span></div><div class="axCuerpo axGrande" id="axZoomC"></div>';
  document.body.appendChild(z);
  axArrastre(z, z.querySelector('#axZoomAsa'));
  z.addEventListener('click', axClic);
  z.addEventListener('change', axCambio);
  axTooltip(z);
  return z;
}
function axZoomPinta() {
  const z = document.getElementById('axZoom');
  if (!z || z.classList.contains('hidden') || !AX.zoom || !AX.res) return;
  document.getElementById('axZoomT').textContent = AX_GRAF[AX.zoom].t;
  document.getElementById('axZoomC').innerHTML = '<div class="axCard" style="border:0;background:transparent;padding:0">' + axGrafico(AX.zoom, true) + '</div>';
}

/* ---------- el modelo ---------- */
/** La marca de una fila (para exportarla con captura): sus dos elementos. */
function axMarcaDe(f) { const E = AX.res.els; return E[f.a].k + '-' + E[f.b].k; }
/** Los tres aislamientos de «Interferencias por conjuntos», con su mismo estado (clashGhost). */
function axModo(m) {
  if (typeof GHOST_MODES === 'undefined') return;
  const i = GHOST_MODES.findIndex(x => x.mode === m);
  if (i < 0) return;
  clashGhost = i;
  try { const b = document.getElementById('btnClashGhost'); if (b) b.textContent = GHOST_MODES[i].label; } catch (e) {}
  try { if (lastClash && AX.sel >= 0) applyClashGhost(); } catch (e) {}
}
function axEnfoca(f) {
  if (!axModelosIguales()) return axAviso('Este análisis es de otra versión de los modelos: vuelve a analizar para ubicarlo en el modelo.');
  const E = AX.res.els, A = E[f.a], B = E[f.b];
  try {
    focusClash({ a: { mi: A.mi, id: A.id }, b: { mi: B.mi, id: B.id }, depth: f.d, punto: f.p || null, aprox: !!f.motivo });
    AX.coloreado = true;
  } catch (e) { console.warn('[analisis-interferencias] enfoque', e); }
}
function axAisla() {
  if (!axModelosIguales()) return axAviso('Este análisis es de otra versión de los modelos: vuelve a analizar para ubicarlo en el modelo.');
  const L = AX.vistaLista || [], E = AX.res.els;
  if (!L.length) return;
  const rojos = models.map(() => []), verdes = models.map(() => []);
  for (const f of L) { const A = E[f.a], B = E[f.b]; if (rojos[A.mi]) rojos[A.mi].push(A.id); if (verdes[B.mi]) verdes[B.mi].push(B.id); }
  try {
    try { clearMarker(); } catch (e) {}
    models.forEach(m => viewer.clearThemingColors(m));
    viewer.setGhosting(true);
    models.forEach((m, mi) => { const ids = rojos[mi].concat(verdes[mi]); if (ids.length) viewer.isolate(ids, m); else ghostModel(m); });
    pintaRojoVerde(rojos, verdes);
    const mi0 = rojos.findIndex((r, i) => r.length || verdes[i].length);
    if (mi0 >= 0) viewer.fitToView(rojos[mi0].concat(verdes[mi0]), models[mi0]);
    AX.coloreado = true;
  } catch (e) { console.warn('[analisis-interferencias] aislar', e); }
}
function axMuestraTodo() {
  try {
    try { clearMarker(); } catch (e) {}
    models.forEach(m => { viewer.clearThemingColors(m); showModelPar(m); viewer.isolate([], m); });
    viewer.impl.invalidate(true, true, true);
  } catch (e) {}
  AX.coloreado = false; AX.sel = -1;
}
/** Lleva lo de la lista a «Interferencias por conjuntos» (su CSV, su dashboard). */
function axAClash() {
  if (!axModelosIguales()) return axAviso('Este análisis es de otra versión de los modelos: vuelve a analizar.');
  const L = (AX.vistaLista || []).filter(f => !f.motivo), E = AX.res.els;
  if (!L.length) return;
  clashes = L.map(f => ({ a: { mi: E[f.a].mi, id: E[f.a].id }, b: { mi: E[f.b].mi, id: E[f.b].id }, depth: f.d, punto: f.p || null, aprox: false, motivo: '' }));
  try { renderClashes(0, 0, false); } catch (e) {}
  axAviso(axN(clashes.length) + ' interferencias en «Interferencias por conjuntos».');
}

/* ---------- Excel ---------- */
async function axExcel() {
  const R = AX.res;
  if (!R) return;
  try { if (!window.XLSX && typeof cargaVendorApp === 'function') await cargaVendorApp('vendor/xlsx.full.min.js', () => window.XLSX); } catch (e) {}
  const X = window.XLSX;
  if (!X) return axAviso('No se pudo cargar el generador de Excel.');
  const E = R.els, vis = axFiltra(R.filas, E, AX.F).sort(axOrden), k = axKpis(vis, E), M = axMatriz(vis, E, R.esps);
  const filtros = Object.keys(AX.F).filter(d => AX.F[d] != null).map(d => d === 'no' ? 'quitado del resultado: ' + AX.F.no.map(x => '«' + x + '»').join(', ') : d + ' = ' + (d === 'el' ? E[AX.F[d]].nom : AX.F[d])).join('; ') || 'ninguno (todo el análisis)';
  const res = [['Análisis de interferencias'], [],
    ['Proyecto', (typeof nav !== 'undefined' && nav && (nav.projectName || nav.project)) || ''], ['Federado', (R.modelos || []).join(' + ')],
    ['Fecha del análisis', axFechaTxt(R.fecha)], ['Tolerancia (cm)', R.tolCm], ['Elementos analizados', R.nElem], ['Filtros del dashboard', filtros], [],
    ['Interferencias confirmadas', k.total], ['Graves', k.grave], ['Medias', k.media], ['Leves', k.leve], ['Sin confirmar (no cuentan)', R.sin.length], [],
    ['Criterio de criticidad', 'Grave: entre especialidades distintas con 5 cm o más, o contra estructura con 2 cm o más. Media: entre especialidades con 1 a 5 cm, o en la misma con 5 cm o más. Leve: el resto.'], [],
    ['Fuera del análisis'], ['Categorías', (R.perfil.catFuera || []).join(', ')], ['Familias', (R.perfil.famFuera || []).join(', ')],
    ['Reglas', (R.perfil.reglas || []).map(axReglaTxt).join('; ')],
    ['Parejas no analizadas', (R.perfil.paresFuera || []).map(p => p.replace('|', ' × ')).join(', ')], ['Modelos fuera', (R.perfil.modFuera || []).join(', ')]];
  if (R.ia && R.ia.texto) { res.push([], ['Resumen y prioridades (IA)']); for (const l of String(R.ia.texto).split(/\r?\n/)) if (l.trim()) res.push([l.replace(/^#+\s*/, '').replace(/\*\*/g, '')]); }
  const mat = [[''].concat(M.esps, ['Total'])];
  for (const ea of M.esps) {
    let t = 0;
    const fila = [ea];
    M.esps.forEach((eb, j) => { const i = M.esps.indexOf(ea); if (j < i) { fila.push(''); return; } const c = M.celdas.get(axPar(ea, eb)); fila.push(c ? c.n : 0); });
    for (const [kk, c] of M.celdas) { const [a, b] = kk.split('|'); if (a === ea || b === ea) t += c.n; }
    fila.push(t);
    mat.push(fila);
  }
  mat.push([], ['Graves por pareja']);
  for (const [kk, c] of [...M.celdas.entries()].sort((a, b) => b[1].n - a[1].n)) mat.push([kk.replace('|', ' × '), c.n, c.grave, c.media, c.leve, Math.round(c.max * 1000) / 10]);
  mat.splice(mat.length - [...M.celdas.keys()].length, 0, ['Pareja', 'Total', 'Graves', 'Medias', 'Leves', 'Mayor penetración (cm)']);
  const cab = ['N', 'Criticidad', 'Especialidad A', 'Especialidad B', 'Elemento A', 'Categoría A', 'Familia A', 'Tipo A', 'Nivel A', 'Modelo A',
    'Elemento B', 'Categoría B', 'Familia B', 'Tipo B', 'Nivel B', 'Modelo B', 'Penetración (cm)', 'X', 'Y', 'Z'];
  const lst = [cab].concat(vis.map((f, i) => { const A = E[f.a], B = E[f.b]; return [i + 1, AX_CRIT_TXT[f.c], A.esp, B.esp, A.nom, A.cat, A.fam, A.tip, A.niv, A.mod, B.nom, B.cat, B.fam, B.tip, B.niv, B.mod,
    Math.round(f.d * 1000) / 10, f.p ? Math.round(f.p.x * 1000) / 1000 : '', f.p ? Math.round(f.p.y * 1000) / 1000 : '', f.p ? Math.round(f.p.z * 1000) / 1000 : '']; }));
  const sin = [['N', 'Elemento A', 'Categoría A', 'Elemento B', 'Categoría B', 'Motivo', 'Solape de cajas (cm)']]
    .concat(R.sin.map((f, i) => [i + 1, E[f.a].nom, E[f.a].cat, E[f.b].nom, E[f.b].cat, AX_MOTIVO[f.motivo] || f.motivo, Math.round(f.d * 1000) / 10]));
  const wb = X.utils.book_new();
  const hoja = (aoa, cols) => { const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = cols.map(w => ({ wch: w })); return ws; };
  X.utils.book_append_sheet(wb, hoja(res, [28, 90]), 'Resumen');
  X.utils.book_append_sheet(wb, hoja(mat, [26].concat(M.esps.map(() => 9), [9])), 'Matriz');
  const MT = axMatrizTipos(vis, E, 0);
  const tps = [['Especialidad A', 'Tipo A', 'Especialidad B', 'Tipo B', 'Interferencias', 'Graves', 'Medias', 'Leves', 'Mayor penetración (cm)']]
    .concat([...MT.celdas.entries()].sort((a, b) => b[1].n - a[1].n).map(([kk, c]) => { const [ka, kb] = kk.split('\u241E'), a = ka.split('\u241F'), b = kb.split('\u241F'); return [a[0], a[1], b[0], b[1], c.n, c.grave, c.media, c.leve, Math.round(c.max * 1000) / 10]; }));
  X.utils.book_append_sheet(wb, hoja(tps, [10, 46, 10, 46, 12, 9, 9, 9, 14]), 'Matriz por tipo');
  X.utils.book_append_sheet(wb, hoja(lst, [6, 10, 8, 8, 34, 20, 24, 24, 16, 26, 34, 20, 24, 24, 16, 26, 10, 10, 10, 10]), 'Interferencias');
  X.utils.book_append_sheet(wb, hoja(sin, [6, 34, 20, 34, 20, 22, 12]), 'Sin confirmar');
  X.writeFile(wb, 'analisis-interferencias-' + String(R.fecha || '').slice(0, 10) + '.xlsx');
}

/* ---------- el calculo anterior, por si se quiere comparar ---------- */
function axAbreAnterior() {
  const p = document.getElementById('iiPanel');
  if (!p) return;
  p.classList.remove('hidden');
  // su aspa, abierto desde aqui, solo lo cierra a el (sin apagar el modulo, que tambien cerraria esta ventana)
  const x = document.getElementById('iiCerrar');
  if (x && !x.__ax) {
    const viejo = x.onclick;
    x.onclick = (ev) => {
      if (AX.abierto) { try { iiCierra(); } catch (e) {} p.classList.add('hidden'); return; }
      if (viejo) viejo.call(x, ev);
    };
    x.__ax = true;
  }
  try { iiAbre(); } catch (e) {}
}

/* ---------- eventos ---------- */
function axToggle(arr, v, dentro) {
  const s = new Set(arr);
  if (dentro) s.delete(v); else s.add(v);
  return [...s].sort();
}
function axClic(ev) {
  if (ev.target.matches && ev.target.matches('input[data-axc], select[data-axc]')) return;   // una casilla dentro de una fila no es un clic en la fila
  const t = ev.target.closest('[data-ax]');
  if (!t || t.disabled) return;
  const a = t.getAttribute('data-ax');
  const P = AX.perfil;
  if (a === 'cerrar') {
    axCierra();
    try { const b = document.querySelector('#modulos .mod[data-m="integral"]'); if (b && b.classList.contains('on')) b.click(); } catch (e) {}
    return;
  }
  if (a === 'vista') { const v = t.getAttribute('data-v'); if (v === 'resultado' && !AX.res && !AX.corriendo) return; AX.vista = (v === 'resultado' && AX.corriendo) ? 'progreso' : v; return axPinta(); }
  if (a === 'analizar') return void axAnaliza();
  if (a === 'cancelar') { AX.cancelar = true; return axPintaProgreso(); }
  if (a === 'anterior') return axAbreAnterior();
  if (a === 'catTodas') { P.catFuera = []; axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'catNinguna') { P.catFuera = axCatalogo().cats.map(c => c.v).sort(); axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'catSug') { P.catFuera = axCatalogo().cats.map(c => c.v).filter(axSugerida).sort(); axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'reglaFam') { const q = (AX.qFam || '').trim(); if (!q) return; P.reglas.push({ campo: 'fam', txt: q }); AX.qFam = ''; axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'reglaTip') { const el = document.getElementById('axTipTxt'), q = el ? el.value.trim() : ''; if (!q) return; P.reglas.push({ campo: 'tip', txt: q }); axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'reglaQuita') { P.reglas.splice(+t.getAttribute('data-i'), 1); axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'parTodas') { P.paresFuera = []; axGuardaPerfil(); return axPintaConfig(); }
  if (a === 'parDistintas') {
    const esps = [...new Set(axCatalogo().mods.filter(m => P.modFuera.indexOf(m.v) < 0).map(m => axEspDe(P, m.v)))];
    P.paresFuera = [...new Set(P.paresFuera.concat(esps.map(e => e + '|' + e)))].sort();
    axGuardaPerfil(); return axPintaConfig();
  }
  if (a === 'zoom') { AX.zoom = t.getAttribute('data-g'); axZoomVentana().classList.remove('hidden'); return axZoomPinta(); }
  if (a === 'zoomCerrar') { const z = document.getElementById('axZoom'); if (z) z.classList.add('hidden'); return; }
  if (!AX.res) return;
  if (a === 'f') {
    const dim = t.getAttribute('data-dim');
    let v = t.getAttribute('data-val');
    if (dim === 'el') v = +v;
    AX.F[dim] = (AX.F[dim] != null && String(AX.F[dim]) === String(v)) ? null : v;
    if (AX.F[dim] == null) delete AX.F[dim];
    AX.pag = 0; AX.sel = -1; AX.verSin = false;
    axPintaResultado(); return axZoomPinta();
  }
  if (a === 'quitaf') { delete AX.F[t.getAttribute('data-dim')]; AX.pag = 0; AX.sel = -1; axPintaResultado(); return axZoomPinta(); }
  if (a === 'quitaTodo') { AX.F = AX.F.no && AX.F.no.length ? { no: AX.F.no } : {}; AX.pag = 0; AX.sel = -1; axPintaResultado(); return axZoomPinta(); }
  if (a === 'noMas') { const el = document.getElementById('axNoTxt'), q = el ? el.value.trim().slice(0, 80) : ''; if (!q) return; const L = AX.F.no || (AX.F.no = []); if (!L.some(x => axNorm(x) === axNorm(q))) L.push(q); AX.pag = 0; AX.sel = -1; axPintaResultado(); return axZoomPinta(); }
  if (a === 'noQuita') { (AX.F.no || []).splice(+t.getAttribute('data-i'), 1); if (!AX.F.no || !AX.F.no.length) delete AX.F.no; AX.pag = 0; AX.sel = -1; axPintaResultado(); return axZoomPinta(); }
  if (a === 'noTodo') { delete AX.F.no; AX.pag = 0; AX.sel = -1; axPintaResultado(); return axZoomPinta(); }
  if (a === 'verSin') { AX.verSin = !AX.verSin; AX.pag = 0; AX.sel = -1; return axPintaResultado(); }
  if (a === 'pag') { AX.pag = Math.max(0, AX.pag + (+t.getAttribute('data-d'))); const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); return; }
  if (a === 'fila') {
    const i = +t.getAttribute('data-i'), f = (AX.vistaLista || [])[i];
    if (!f) return;
    AX.sel = i;
    document.querySelectorAll('#axListaCard tr.sel').forEach(r => r.classList.remove('sel'));
    t.classList.add('sel');
    return axEnfoca(f);
  }
  if (a === 'aislar') { AX.sel = -1; axAisla(); const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); return; }
  if (a === 'modo') { axModo(t.getAttribute('data-v')); const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); return; }
  if (a === 'matModo') { AX.matModo = t.getAttribute('data-v'); if (AX.matModo !== 'tipo') delete AX.F.ptip; axPintaResultado(); return axZoomPinta(); }
  if (a === 'marcasFuera') { AX.marcas = new Set(); const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); return; }
  if (a === 'exporta') { if (typeof axExportaAbre === 'function') axExportaAbre(); return; }
  if (a === 'excel') return void axExcel().catch(e => axAviso('No se pudo armar el Excel: ' + ((e && e.message) || e)));
  if (a === 'aClash') return axAClash();
  if (a === 'ia') return void axPideIA();
}
function axCambio(ev) {
  const t = ev.target, a = t.getAttribute && t.getAttribute('data-axc');
  if (!a) return;
  const P = AX.perfil, v = t.getAttribute('data-val');
  if (a === 'matTope') { AX.matTope = +t.value || 5; axPintaResultado(); return axZoomPinta(); }
  if (a === 'marca' || a === 'marcaPag') {
    if (!AX.marcas) AX.marcas = new Set();
    const L = AX.vistaLista || [];
    const pon = (f, si) => { if (!f || f.motivo) return; if (si) AX.marcas.add(axMarcaDe(f)); else AX.marcas.delete(axMarcaDe(f)); };
    if (a === 'marca') pon(L[+t.getAttribute('data-i')], t.checked);
    else document.querySelectorAll('#axListaCard input[data-axc=marca]').forEach(c => { c.checked = t.checked; pon(L[+c.getAttribute('data-i')], t.checked); });
    const m = document.getElementById('axMarcasTxt');
    if (m) m.innerHTML = AX.marcas.size ? axN(AX.marcas.size) + ' marcada(s) para capturas \u00b7 <a class="axLink" data-ax="marcasFuera">quitar marcas</a>' : 'Marca filas (\u2610) para exportarlas con su captura';
    return;
  }
  if (a === 'orden') { AX.orden = t.value; AX.pag = 0; AX.sel = -1; const lc = document.getElementById('axListaCard'); if (lc) lc.innerHTML = axPintaLista(); return; }
  if (!P) return;
  if (a === 'cat') P.catFuera = axToggle(P.catFuera, v, t.checked);
  else if (a === 'mod') P.modFuera = axToggle(P.modFuera, v, t.checked);
  else if (a === 'fam') P.famFuera = axToggle(P.famFuera, v, t.checked);
  else if (a === 'par') P.paresFuera = axToggle(P.paresFuera, v, t.checked);
  else if (a === 'esp') { const x = String(t.value || '').trim().toUpperCase().slice(0, 12); if (x && x !== axEspecialidad(v)) P.esp[v] = x; else delete P.esp[v]; }
  else if (a === 'tol') { const x = parseFloat(t.value); if (isFinite(x) && x >= 0) P.tol = x; }
  else if (a === 'iaAuto') P.iaAuto = !!t.checked;
  axGuardaPerfil();
  if (a === 'esp' || a === 'mod') return axPintaConfig();
  if (a === 'cat') { const h4 = t.closest('.axCard').querySelector('h4 .n'); if (h4) { const cats = axCatalogo().cats; h4.textContent = (cats.length - cats.filter(x => P.catFuera.indexOf(x.v) >= 0).length) + ' de ' + cats.length + ' entran'; } }
  axEstima();
}
function axEscribe(ev) {
  const t = ev.target, a = t.getAttribute && t.getAttribute('data-axi');
  if (!a) return;
  if (a === 'qLista') {
    clearTimeout(AX.tBusca);
    AX.tBusca = setTimeout(() => {
      const v = t.value.trim(), pos = t.selectionStart;
      if (v) AX.F.q = v; else delete AX.F.q;
      AX.pag = 0; AX.sel = -1; AX.verSin = false;
      axPintaResultado(); axZoomPinta();
      const n = document.querySelector('#axVentana [data-axi="qLista"]');
      if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
    }, 350);
    return;
  }
  AX[a] = t.value;
  clearTimeout(AX.tBusca);
  AX.tBusca = setTimeout(() => {
    const pos = t.selectionStart;
    axPintaConfig();
    const n = document.querySelector('#axVentana [data-axi="' + a + '"]');
    if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
  }, 220);
}

/* Para las pruebas y para quien quiera usarlo desde la consola. */
if (typeof window !== 'undefined') {
  window.axAnalisis = { AX, axMatrizTipos, axCalcula, axAbre, axAnaliza, axZonas, axParesDeZona, axEspecialidad, axPerfilNuevo, axExcluye, axCompacta, axDescompacta, axParaIA, axDueno, axIndice };
}
