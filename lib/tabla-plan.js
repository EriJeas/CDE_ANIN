/*
 * TABLAS DE PLANIFICACIÓN: la receta y su cálculo sobre el índice de un modelo (v0.32.1: aparte, para correr en el hilo de consultas).
 * Receta: { pestanas: [campo…] (hasta 3, opcional), grupos: [campo…] (1 a 8), cantidades: [{ campo, etiqueta }] (hasta 6) }.
 * Campo: { tipo: 'dim', dim: modelo|cat|fam|tip|niv } o { tipo: 'param', nombre } (por nombre: los ids cambian de un índice a otro).
 */
const { recorre } = require('../compartido-visor/recorre');
const DIMS = ['modelo', 'cat', 'fam', 'tip', 'niv'];
/* v0.34.0 · columnas que salen SIEMPRE en una tabla, elija lo que elija el usuario: familia y tipo del elemento y cinco medidas. Cada medida se
   busca por el nombre corto del parámetro (lo que va tras «grupo / »), sin tildes ni mayúsculas, en español o en inglés. */
const sinTilde = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const AUTO = [['Área', ['area']], ['Perímetro', ['perimetro', 'perimeter']], ['Volumen', ['volumen', 'volume']], ['Longitud', ['longitud', 'length']], ['Diámetro', ['diametro', 'diameter']]];
const VARIOS = '\u0003';   /* marca de «los elementos de la fila no comparten este valor» */
const campo = (c) => { if (!c || typeof c !== 'object') return null; if (c.tipo === 'dim' && DIMS.includes(c.dim)) return { tipo: 'dim', dim: c.dim }; const n = String(c.nombre || '').trim().slice(0, 300); return c.tipo === 'param' && n ? { tipo: 'param', nombre: n } : null; };
function receta(t) {
  t = t || {};
  const pestanas = (Array.isArray(t.pestanas) ? t.pestanas : (t.pestanas ? [t.pestanas] : [])).map(campo).filter(Boolean).slice(0, 3);   /* antes era un solo campo */
  const grupos = (Array.isArray(t.grupos) ? t.grupos : []).map(campo).filter(Boolean).slice(0, 8);
  const cantidades = (Array.isArray(t.cantidades) ? t.cantidades : []).map(c => { const k = campo(c && c.campo); return k && k.tipo === 'param' ? { campo: k, etiqueta: String((c.etiqueta || '')).trim().slice(0, 60) } : null; }).filter(Boolean).slice(0, 6);
  return { pestanas, grupos, cantidades };
}
/** El número de un valor de cantidad («12,50 m²», «1,234.5 m3», «3») y su unidad. «1,234» es mil doscientos treinta y cuatro. Pura. */
function numero(v) {
  const s = String(v == null ? '' : v).trim(), m = /^(-?[\d.,\s]*\d)\s*(.*)$/.exec(s); if (!m) return null;
  let t = m[1].replace(/\s/g, ''); const pc = t.lastIndexOf(','), pp = t.lastIndexOf('.');
  if (pc >= 0 && pp >= 0) t = pc > pp ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (pc >= 0) t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Number(t); return Number.isFinite(n) ? { n, u: m[2].trim().slice(0, 12) } : null;
}
/**
 * Calcula la tabla. Los textos van por diccionario (un entero por elemento y columna): un federado de cientos de miles de elementos cabe.
 * v0.33.0: de cada parámetro se lee solo su tramo de la tabla eav (enteros, seguidos en disco) y el texto se pide UNA vez por valor distinto
 * (antes se cruzaba con la tabla de valores fila a fila: cientos de miles de lecturas sueltas en un disco de red). `avance(texto)` cuenta la fase.
 */
function calcula(db, t, avance) {
  const dice = typeof avance === 'function' ? avance : () => {}, t0 = Date.now();
  const R = receta(t), campos = R.pestanas.concat(R.grupos); if (!R.grupos.length) { const e = new Error('La tabla necesita al menos un nivel de agrupación.'); e.datos = true; throw e; }
  dice('Leyendo los elementos del modelo…');
  const N = Number(db.prepare('SELECT COUNT(*) AS n FROM elem WHERE clase = 1').get().n) || 0, ids = new Int32Array(N), pos = new Map();
  const dic = [''], dicI = new Map([['', 0]]), iv = (s) => { let k = dicI.get(s); if (k == null) { k = dic.length; dic.push(s); dicI.set(s, k); } return k; };
  const dims = { fam: new Int32Array(N), tip: new Int32Array(N) }; for (const c of campos) if (c.tipo === 'dim' && !dims[c.dim]) dims[c.dim] = new Int32Array(N);
  let k = 0; for (const r of recorre(db, 'SELECT e, modelo, cat, fam, tip, niv FROM elem WHERE clase = 1 ORDER BY e')) { if (k >= N) break; ids[k] = Number(r.e); pos.set(ids[k], k); for (const d of Object.keys(dims)) dims[d][k] = iv(String(r[d] || '')); k++; }
  const idsDe = db.prepare('SELECT id FROM attr WHERE nombre = ?'), textoDe = db.prepare('SELECT v FROM val WHERE id = ?'), faltan = [], autoIds = AUTO.map(() => []); for (const r of db.prepare('SELECT id, nombre FROM attr ORDER BY id').all()) { const n = String(r.nombre || ''), c = sinTilde(n.slice(n.lastIndexOf(' / ') >= 0 ? n.lastIndexOf(' / ') + 3 : 0)); AUTO.forEach((a, j) => { if (a[1].includes(c)) autoIds[j].push(Number(r.id)); }); }
  const nParam = campos.filter(c => c.tipo === 'param').length + R.cantidades.length + autoIds.filter(a => a.length).length; let iParam = 0;
  /* la columna de un parámetro: por elemento, el id de su valor (0 = sin valor) */
  const columna = (nombre) => {
    iParam++; dice('Leyendo «' + nombre + '» (' + iParam + ' de ' + nParam + ')…');
    const as = idsDe.all(nombre).map(r => Number(r.id)); if (!as.length) { faltan.push(nombre); return null; }
    const col = new Int32Array(N);
    for (const a of as) for (const r of recorre(db, 'SELECT e, v FROM eav WHERE a = ?', a)) { const p = pos.get(Number(r.e)); if (p == null || col[p]) continue; col[p] = Number(r.v); }
    return col;
  };
  /* la columna de una medida automática: puede venir de varios parámetros con el mismo nombre corto (uno por grupo); vale el primero con valor */
  const columnaAuto = (j) => { if (!autoIds[j].length) return null; iParam++; dice('Leyendo «' + AUTO[j][0] + '» (' + iParam + ' de ' + nParam + ')…'); const col = new Int32Array(N); for (const a of autoIds[j]) for (const r of recorre(db, 'SELECT e, v FROM eav WHERE a = ?', a)) { const p = pos.get(Number(r.e)); if (p == null || col[p]) continue; col[p] = Number(r.v); } return { col, m: new Map() }; };
  const texto = (v) => { const r = textoDe.get(v); return r && r.v != null ? String(r.v) : ''; };
  const cols = campos.map(c => { if (c.tipo === 'dim') return dims[c.dim]; const col = columna(c.nombre); if (!col) return new Int32Array(N); const m = new Map(); for (let p = 0; p < N; p++) { const v = col[p]; if (!v) continue; let x = m.get(v); if (x === undefined) { x = iv(texto(v)); m.set(v, x); } col[p] = x; } return col; });
  const cant = R.cantidades.map(c => { const col = columna(c.campo.nombre); return col ? { col, m: new Map() } : null; }), unidades = R.cantidades.map(() => new Map());
  const num = (q, v) => { let x = q.m.get(v); if (x === undefined) { x = numero(texto(v)); q.m.set(v, x); } return x; };
  const auto = AUTO.map((a, j) => columnaAuto(j)), uAuto = AUTO.map(() => new Map()), NA = AUTO.length, iDia = NA - 1;
  dice('Agrupando ' + N.toLocaleString('es-PE') + ' elementos…');
  const hojas = new Map(); let sinValor = 0;
  for (let p = 0; p < N; p++) {
    let clave = '', vacio = false; for (const c of cols) { const x = c[p]; if (!x) vacio = true; clave += x + ','; } if (vacio) sinValor++;
    let h = hojas.get(clave); if (!h) { h = { k: cols.map(c => dic[c[p]]), n: 0, q: R.cantidades.map(() => 0), sinQ: R.cantidades.map(() => 0), es: [], f: dic[dims.fam[p]], tp: dic[dims.tip[p]], a: new Array(NA).fill(0), an: new Array(NA).fill(0) }; hojas.set(clave, h); }
    else { if (h.f !== VARIOS && h.f !== dic[dims.fam[p]]) h.f = VARIOS; if (h.tp !== VARIOS && h.tp !== dic[dims.tip[p]]) h.tp = VARIOS; }
    h.n++; h.es.push(ids[p]);
    for (let j = 0; j < cant.length; j++) { const v = cant[j] ? cant[j].col[p] : 0, x = v ? num(cant[j], v) : null; if (x) { h.q[j] += x.n; if (x.u) unidades[j].set(x.u, (unidades[j].get(x.u) || 0) + 1); } else h.sinQ[j]++; }
    /* medidas automáticas: área, perímetro, volumen y longitud se SUMAN; el diámetro no se suma: vale si todos los elementos con diámetro comparten el mismo (si no, an = -1) */
    for (let j = 0; j < NA; j++) { const v = auto[j] ? auto[j].col[p] : 0, x = v ? num(auto[j], v) : null; if (!x) continue; if (x.u) uAuto[j].set(x.u, (uAuto[j].get(x.u) || 0) + 1);
      if (j !== iDia) { h.a[j] += x.n; h.an[j]++; } else if (h.an[j] === 0) { h.a[j] = x.n; h.an[j] = 1; } else if (h.an[j] > 0) { if (Math.abs(h.a[j] - x.n) > 1e-9) { h.an[j] = -1; h.a[j] = 0; } else h.an[j]++; } }
  }
  for (const h of hojas.values()) h.a = h.a.map(v => Math.round(v * 1e6) / 1e6);
  return { total: N, sinValor, faltan: [...new Set(faltan)], nPestanas: R.pestanas.length, conPestanas: R.pestanas.length > 0, niveles: campos.length, unidades: unidades.map(m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0])), auto: { cols: AUTO.map(a => a[0]), unidades: uAuto.map(m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0])), hay: auto.map(a => !!a) }, hojas: [...hojas.values()], ms: Date.now() - t0 };
}
module.exports = { receta, campo, numero, calcula, AUTO, VARIOS };
