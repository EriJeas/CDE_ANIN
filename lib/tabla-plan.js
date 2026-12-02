/*
 * TABLAS DE PLANIFICACIÓN: la receta y su cálculo sobre el índice de un modelo (v0.32.1: aparte, para correr en el hilo de consultas).
 * Receta: { pestanas: [campo…] (hasta 8, opcional; antes 3), grupos: [campo…] (1 a 8), cantidades: [{ campo, etiqueta }] (hasta 6) }.
 * Campo: { tipo: 'dim', dim: modelo|cat|fam|tip|niv } o { tipo: 'param', nombre } (por nombre: los ids cambian de un índice a otro).
 * v0.36.24 · { tipo: 'param', nombre, nombres: [hasta 6], cada: true } en una pestaña o un nivel junta parámetros REPETIDOS («ID Partida», «ID Partida 02»…):
 * el elemento entra en la fila de CADA uno de sus valores (un elemento con dos partidas cuenta en las dos). Si varias casillas juntan repetidos, se
 * emparejan por orden (el 1.º de una con el 1.º de la otra). Las hojas traen «d» (sus elementos que están en más de una hoja) y el resultado, «dup»
 * (las medidas de esos elementos), para que los subtotales y el total los cuenten una sola vez.
 */
const { recorre } = require('../compartido-visor/recorre');
const DIMS = ['modelo', 'cat', 'fam', 'tip', 'niv'];
/* v0.34.0 · columnas que salen SIEMPRE en una tabla, elija lo que elija el usuario: familia y tipo del elemento y cinco medidas. Cada medida se
   busca por el nombre corto del parámetro (lo que va tras «grupo / »), sin tildes ni mayúsculas, en español o en inglés. */
const sinTilde = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const AUTO = [['Área', ['area']], ['Perímetro', ['perimetro', 'perimeter']], ['Volumen', ['volumen', 'volume']], ['Longitud', ['longitud', 'length', 'longitud total de barra', 'total bar length']], ['Diámetro', ['diametro', 'diameter']]];
const VARIOS = '\u0003';
/** El nombre corto de un parámetro, para compararlo: sin el grupo («Cotas / Área» o «Área [Cotas]» → «area»). v0.34.1: el índice de un modelo de Autodesk
 *  Forma nombra «Volumen [Componente]» y el de un RVT o NWD subido «Cotas / Volumen»; los dos tienen que encontrarse. Pura. */
const cortoDe = (nombre) => { let n = String(nombre == null ? '' : nombre); const i = n.lastIndexOf(' / '); if (i >= 0) n = n.slice(i + 3); return sinTilde(n.replace(/\s*\[[^\]]*\]\s*$/, '')); };
/* v0.35.9: los nombres de cada columna van por preferencia — de un elemento se toma el primero que tenga valor —; así el acero de refuerzo, que no trae «Longitud», entra con su
   «Longitud total de barra» (la de una barra por la cantidad de barras del conjunto), no con la «Longitud de barra» de una sola. */
const autoIdsDe = (db) => { const ids = AUTO.map(() => []); for (const r of db.prepare('SELECT id, nombre FROM attr ORDER BY id').all()) { const c = cortoDe(r.nombre); AUTO.forEach((a, j) => { const p = a[1].indexOf(c); if (p >= 0) ids[j].push([p, Number(r.id)]); }); } return ids.map(L => L.sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[1])); };   /* marca de «los elementos de la fila no comparten este valor» */
/* v0.36.4 · un campo puede juntar VARIOS parámetros (nombres, en orden): por elemento vale el primero que tenga valor (p. ej. el de ejemplar y el de tipo
   del mismo dato). Con uno solo queda { tipo, nombre }, igual que antes (las tablas guardadas y sus cálculos en caché siguen valiendo). */
const campo = (c) => { if (!c || typeof c !== 'object') return null; if (c.tipo === 'dim' && DIMS.includes(c.dim)) return { tipo: 'dim', dim: c.dim }; if (c.tipo !== 'param') return null;
  const ns = [...new Set((Array.isArray(c.nombres) && c.nombres.length ? c.nombres : [c.nombre]).map(x => String(x == null ? '' : x).trim().slice(0, 300)).filter(Boolean))].slice(0, 6);
  return !ns.length ? null : ns.length > 1 ? Object.assign({ tipo: 'param', nombre: ns[0], nombres: ns }, c.cada === true ? { cada: true } : {}) : { tipo: 'param', nombre: ns[0] }; };   /* v0.36.24: cada → el elemento entra con CADA uno de sus valores */
const nombresDe = (c) => (c && c.nombres && c.nombres.length ? c.nombres : c && c.nombre ? [c.nombre] : []);
const MAX_PES = 8;   /* v0.36.4 · parámetros de pestañas por tabla (cada uno, una fila de pestañas) */
function receta(t) {
  t = t || {};
  const pestanas = (Array.isArray(t.pestanas) ? t.pestanas : (t.pestanas ? [t.pestanas] : [])).map(campo).filter(Boolean).slice(0, MAX_PES);   /* antes era un solo campo; v0.36.4: hasta 8 (antes 3) */
  const grupos = (Array.isArray(t.grupos) ? t.grupos : []).map(campo).filter(Boolean).slice(0, t.sueltos === true ? 48 : 8);   /* v0.36.13: el Lookahead 4D pide las fechas parámetro por parámetro (sueltos) para saber de cuál viene cada valor */
  const cantidades = (Array.isArray(t.cantidades) ? t.cantidades : []).map(c => { const k = campo(c && c.campo); return k && k.tipo === 'param' ? { campo: k, etiqueta: String((c.etiqueta || '')).trim().slice(0, 60) } : null; }).filter(Boolean).slice(0, 12);   /* v0.34.3: hasta 12 columnas; una columna de texto no se suma, se muestra */
  /* v0.34.7 · lo EXCLUIDO de la tabla (no entra en las filas, las sumas ni la exportación): una fila por su ruta de niveles ({ ks }) o un elemento por su id ({ e }) */
  const excluye = (Array.isArray(t.excluye) ? t.excluye : []).map(r => { if (!r || typeof r !== 'object') return null; const etiqueta = String(r.etiqueta || '').slice(0, 200);
    if (Array.isArray(r.ks) && r.ks.length && r.ks.length <= 8) return { ks: r.ks.map(k => String(k == null ? '' : k).slice(0, 300)), etiqueta };
    if (typeof r.cat === 'string') return { cat: r.cat.slice(0, 300), etiqueta }; if (typeof r.fam === 'string') return { fam: r.fam.slice(0, 300), etiqueta };   /* v0.35.1: una categoría o una familia entera */ const e = Number(r.e); return Number.isInteger(e) && e > 0 ? { e, etiqueta } : null; }).filter(Boolean).slice(0, 300);
  return t.sueltos === true ? { pestanas, grupos, cantidades, excluye, sueltos: true } : { pestanas, grupos, cantidades, excluye };
}
/** El número de un valor de cantidad («12,50 m²», «1,234.5 m3», «3») y su unidad. «1,234» es mil doscientos treinta y cuatro. Pura. */
function numero(v) {
  const s = String(v == null ? '' : v).trim(), m = /^(-?[\d.,\s]*\d)([eE][-+]?\d+)?\s*(.*)$/.exec(s); if (!m) return null;   /* v0.34.2: «1.25e-05» es un número, no «1.25» con unidad «e-05» */
  if (/^\d{1,4}[\/-]\d{1,2}[\/-]\d{1,4}(?!\d)/.test(s)) return null;   /* v0.36.25: una fecha («15/01/2026», «2026-01-15») es texto: no se suma el día */
  let t = m[1].replace(/\s/g, ''); const pc = t.lastIndexOf(','), pp = t.lastIndexOf('.');
  if (pc >= 0 && pp >= 0) t = pc > pp ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (pc >= 0) t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Number(t + (m[2] || '')); return Number.isFinite(n) ? { n, u: m[3].trim().slice(0, 12) } : null;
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
  const dims = { modelo: new Int32Array(N), cat: new Int32Array(N), fam: new Int32Array(N), tip: new Int32Array(N) }; for (const c of campos) if (c.tipo === 'dim' && !dims[c.dim]) dims[c.dim] = new Int32Array(N);
  let k = 0; for (const r of recorre(db, 'SELECT e, modelo, cat, fam, tip, niv FROM elem WHERE clase = 1 ORDER BY e')) { if (k >= N) break; ids[k] = Number(r.e); pos.set(ids[k], k); for (const d of Object.keys(dims)) dims[d][k] = iv(String(r[d] || '')); k++; }
  const idsDe = db.prepare('SELECT id FROM attr WHERE nombre = ?'), textoDe = db.prepare('SELECT v FROM val WHERE id = ?'), faltan = [], autoIds = autoIdsDe(db);
  const multi = campos.map(c => c.tipo === 'param' && c.cada === true && nombresDe(c).length > 1), hayMulti = multi.some(Boolean);   /* v0.36.24: casillas con repetidos (cada valor) */
  const nParam = campos.reduce((n, c, i) => n + (c.tipo !== 'param' ? 0 : multi[i] ? nombresDe(c).length : 1), 0) + R.cantidades.reduce((n, c) => n + 1 + (hayMulti && c.campo.cada === true && nombresDe(c.campo).length > 1 ? nombresDe(c.campo).length : 0), 0) + autoIds.filter(a => a.length).length; let iParam = 0;
  /* la columna de un campo: por elemento, el id de su valor (0 = sin valor). Con varios parámetros, en su orden: vale el primero con valor (v0.36.4) */
  const columna = (c) => columnaDe(nombresDe(c));
  const columnaDe = (ns) => {
    iParam++; dice('Leyendo «' + ns.join(' + ') + '» (' + iParam + ' de ' + nParam + ')…');
    const col = new Int32Array(N); let alguno = false;
    for (const nombre of ns) { const as = idsDe.all(nombre).map(r => Number(r.id)); if (!as.length) { faltan.push(nombre); continue; } alguno = true;
      for (const a of as) for (const r of recorre(db, 'SELECT e, v FROM eav WHERE a = ?', a)) { const p = pos.get(Number(r.e)); if (p == null || col[p]) continue; col[p] = Number(r.v); } }
    return alguno ? col : null;
  };
  /* la columna de una medida automática: puede venir de varios parámetros con el mismo nombre corto (uno por grupo); vale el primero con valor */
  const columnaAuto = (j) => { if (!autoIds[j].length) return null; iParam++; dice('Leyendo «' + AUTO[j][0] + '» (' + iParam + ' de ' + nParam + ')…'); const col = new Int32Array(N); for (const a of autoIds[j]) for (const r of recorre(db, 'SELECT e, v FROM eav WHERE a = ?', a)) { const p = pos.get(Number(r.e)); if (p == null || col[p]) continue; col[p] = Number(r.v); } return { col, m: new Map() }; };
  const texto = (v) => { const r = textoDe.get(v); return r && r.v != null ? String(r.v) : ''; };
  const aDic = (col) => { if (!col) return new Int32Array(N); const m = new Map(); for (let p = 0; p < N; p++) { const v = col[p]; if (!v) continue; let x = m.get(v); if (x === undefined) { x = iv(texto(v)); m.set(v, x); } col[p] = x; } return col; };
  const cols = campos.map((c, i) => c.tipo === 'dim' ? dims[c.dim] : multi[i] ? nombresDe(c).map(n => aDic(columnaDe([n]))) : aDic(columna(c)));   /* una casilla con repetidos: una columna por parámetro */
  /* v0.36.25 · una COLUMNA con repetidos (cada) en una tabla cuyas pestañas o niveles juntan repetidos va EMPAREJADA: en la fila de la partida 02 vale su
     parámetro 02 (la «Fecha Fin Plan 02»). Sin pestañas ni niveles con repetidos, vale el primero con valor (como siempre). */
  const pareada = R.cantidades.map(c => hayMulti && c.campo.cada === true && nombresDe(c.campo).length > 1);
  const cant = R.cantidades.map((c, j) => { const col = columna(c.campo); if (!col) return null; return { col, m: new Map(), cols: pareada[j] ? nombresDe(c.campo).map(n => columnaDe([n]) || new Int32Array(N)) : null }; }), unidades = R.cantidades.map(() => new Map()), nNum = R.cantidades.map(() => 0), nTxt = R.cantidades.map(() => 0);
  const num = (q, v) => { let x = q.m.get(v); if (x === undefined) { x = numero(texto(v)); q.m.set(v, x); } return x; };
  const auto = AUTO.map((a, j) => columnaAuto(j)), uAuto = AUTO.map(() => new Map()), NA = AUTO.length, iDia = NA - 1;
  dice('Agrupando ' + N.toLocaleString('es-PE') + ' elementos…');
  const hojas = new Map(); let sinValor = 0;
  /* la hoja de un elemento con estos valores de casillas (ids del diccionario) */
  const hojaDe = (vals, p) => { const clave = vals.join(',') + ',|' + dims.modelo[p] + ',' + dims.cat[p] + ',' + dims.fam[p];   /* v0.34.3: cada hoja es de UN modelo, UNA categoría y UNA familia (aunque la tabla no agrupe por ellos): así los filtros por modelo, categoría y familia son exactos */
    let h = hojas.get(clave); if (!h) { h = { k: vals.map(x => dic[x]), n: 0, q: R.cantidades.map(() => 0), sinQ: R.cantidades.map(() => 0), qi: R.cantidades.map(() => 0), es: [], m: dic[dims.modelo[p]], c: dic[dims.cat[p]], f: dic[dims.fam[p]], tp: dic[dims.tip[p]], a: new Array(NA).fill(0), an: new Array(NA).fill(0) }; hojas.set(clave, h); }
    else { if (h.tp !== VARIOS && h.tp !== dic[dims.tip[p]]) h.tp = VARIOS; }
    return h; };
  /* suma el elemento p a la hoja h; las estadísticas de la columna (número o texto, unidades) cuentan el elemento una sola vez (primero) */
  /* el valor de la columna j para el elemento p en la combinación de posiciones «mask» (bit s = posición s de los repetidos): emparejada, el primero
     con valor entre esas posiciones; si no, el de siempre */
  const valor = (j, p, mask) => { const q = cant[j]; if (!q) return 0; if (!q.cols || !mask) return q.col[p]; for (let s = 0; s < q.cols.length; s++) if (mask & (1 << s)) { const v = q.cols[s][p]; if (v) return v; } return 0; };
  const conMs = pareada.some(Boolean);   /* las hojas guardan la máscara de cada elemento (para listar sus valores emparejados) */
  const suma = (h, p, primero, mask) => {
    h.n++; h.es.push(ids[p]); if (conMs) (h.ms || (h.ms = [])).push(mask || 0);
    for (let j = 0; j < cant.length; j++) { const v = valor(j, p, mask), x = v ? num(cant[j], v) : null, cuenta = primero || pareada[j]; if (x) { h.q[j] += x.n; if (cuenta) { nNum[j]++; if (x.u) unidades[j].set(x.u, (unidades[j].get(x.u) || 0) + 1); } } else { h.sinQ[j]++; if (v && cuenta) nTxt[j]++; }
      if (v) h.qi[j] = h.qi[j] === 0 ? v : (h.qi[j] === v ? v : -1); }   /* qi: el valor de la columna si todos los elementos de la hoja comparten el mismo (-1: varios) */
    /* medidas automáticas: área, perímetro, volumen y longitud se SUMAN; el diámetro no se suma: vale si todos los elementos con diámetro comparten el mismo (si no, an = -1) */
    for (let j = 0; j < NA; j++) { const v = auto[j] ? auto[j].col[p] : 0, x = v ? num(auto[j], v) : null; if (!x) continue; if (x.u && primero) uAuto[j].set(x.u, (uAuto[j].get(x.u) || 0) + 1);
      if (j !== iDia) { h.a[j] += x.n; h.an[j]++; } else if (h.an[j] === 0) { h.a[j] = x.n; h.an[j] = 1; } else if (h.an[j] > 0) { if (Math.abs(h.a[j] - x.n) > 1e-9) { h.an[j] = -1; h.a[j] = 0; } else h.an[j]++; } } };
  const LM = hayMulti ? Math.max(...cols.filter((c, i) => multi[i]).map(c => c.length)) : 0, dupE = [], dupM = [];
  const medidas = (p) => AUTO.map((a, j) => { const v = auto[j] ? auto[j].col[p] : 0, x = v ? num(auto[j], v) : null; return x ? Math.round(x.n * 1e6) / 1e6 : null; })
    .concat(cant.map((q, j) => { if (pareada[j]) return null; const v = q ? q.col[p] : 0, x = v ? num(q, v) : null; return x ? Math.round(x.n * 1e6) / 1e6 : null; }));   /* una columna emparejada suma una cantidad distinta por partida: no se descuenta */
  for (let p = 0; p < N; p++) {
    if (!hayMulti) { const vals = cols.map(c => c[p]); if (vals.includes(0)) sinValor++; suma(hojaDe(vals, p), p, true); continue; }
    /* v0.36.24 · con repetidos: una combinación por posición (el 1.º de cada casilla con repetidos con el 1.º de las demás…); sin repetir la misma */
    const combos = new Map();
    for (let s = 0; s < LM; s++) { let algo = false; const vals = cols.map((c, i) => { if (!multi[i]) return c[p]; const x = s < c.length ? c[s][p] : 0; if (x) algo = true; return x; }); if (!algo) continue; const k = vals.join(','), y = combos.get(k); if (y) y.mask |= 1 << s; else combos.set(k, { vals, mask: 1 << s }); }
    if (!combos.size) { const vals = cols.map((c, i) => multi[i] ? 0 : c[p]); combos.set(vals.join(','), { vals, mask: 0 }); }
    let vacio = false, primero = true; const hs = []; for (const { vals, mask } of combos.values()) { if (vals.includes(0)) vacio = true; const h = hojaDe(vals, p); suma(h, p, primero, mask); primero = false; hs.push(h); }
    if (vacio) sinValor++;
    if (hs.length > 1) { for (const h of hs) (h.d || (h.d = [])).push(ids[p]); dupE.push(ids[p]); dupM.push(medidas(p)); }
  }
  /* una columna es de TEXTO si la mayoría de sus valores no son números (una marca, un código): no se suma, se muestra el valor (o «varios») */
  const qTexto = R.cantidades.map((c, j) => nTxt[j] > nNum[j]);
  for (const h of hojas.values()) { h.a = h.a.map(v => Math.round(v * 1e6) / 1e6); h.qv = h.qi.map((v, j) => !qTexto[j] || !v ? '' : v < 0 ? VARIOS : texto(v).slice(0, 120)); delete h.qi; }
  return { total: N, sinValor, qTexto, faltan: [...new Set(faltan)], ...(hayMulti ? { dup: { e: dupE, m: dupM } } : {}), nPestanas: R.pestanas.length, conPestanas: R.pestanas.length > 0, niveles: campos.length, unidades: unidades.map(m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0])), auto: { cols: AUTO.map(a => a[0]), unidades: uAuto.map(m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0])), hay: auto.map(a => !!a) }, hojas: [...hojas.values()], ms: Date.now() - t0 };
}
/**
 * v0.34.1 · Los ELEMENTOS de una fila (al abrir el último nivel): de cada uno, su nombre, familia, tipo, las cinco medidas automáticas y las cantidades
 * de la tabla. Se piden por tandas (hasta 2,000 ids): son lecturas directas por elemento, no se recorre el modelo.
 */
function elementos(db, ids, t) {
  const R = receta(Object.assign({ grupos: [{ tipo: 'dim', dim: 'cat' }] }, t || {})), lista = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isFinite))].slice(0, 2000);
  const autoIds = autoIdsDe(db), idsDe = db.prepare('SELECT id FROM attr WHERE nombre = ?'), cantIds = R.cantidades.map(c => nombresDe(c.campo).flatMap(n => idsDe.all(n).map(r => Number(r.id))));
  const porPos = R.cantidades.map(c => c.campo.cada === true && nombresDe(c.campo).length > 1 ? nombresDe(c.campo).map(n => idsDe.all(n).map(r => Number(r.id))) : null), hayPos = porPos.some(Boolean);   /* v0.36.25: el valor de cada repetido, para la fila emparejada */
  const el = db.prepare('SELECT e, nombre, modelo, cat, fam, tip FROM elem WHERE e = ?'), va = db.prepare('SELECT v FROM eav WHERE a = ? AND e = ? LIMIT 1'), tx = db.prepare('SELECT v FROM val WHERE id = ?');
  const lee = (as, e) => { for (const a of as) { const r = va.get(a, e); if (r && r.v) { const t2 = tx.get(Number(r.v)), x = numero(t2 && t2.v); if (x) return Math.round(x.n * 1e6) / 1e6; } } return null; };
  const crudo = (as, e) => { for (const a of as) { const r = va.get(a, e); if (r && r.v) { const t2 = tx.get(Number(r.v)); if (t2 && t2.v != null && String(t2.v) !== '') return String(t2.v).slice(0, 120); } } return ''; };
  return { filas: lista.map(e => { const r = el.get(e); return r ? { e, nombre: String(r.nombre || ''), m: String(r.modelo || ''), cat: String(r.cat || ''), f: String(r.fam || ''), tp: String(r.tip || ''), a: autoIds.map(as => lee(as, e)), q: cantIds.map(as => lee(as, e)), qs: cantIds.map(as => crudo(as, e)), ...(hayPos ? { qp: porPos.map(L => L ? L.map(as => lee(as, e)) : null), qsp: porPos.map(L => L ? L.map(as => crudo(as, e)) : null) } : {}) } : null; }).filter(Boolean) };
}
/**
 * v0.34.1 · Los parámetros que guardan el SECTOR, la ZONA, el BLOQUE o el AMBIENTE de cada elemento. Suelen ser parámetros que crea cada empresa,
 * con el nombre que quiera: se buscan por el nombre del parámetro y también por sus valores («SECTOR A», «BLOQUE 2»…). Por valores solo cuenta un
 * parámetro si la mayoría de lo que guarda son esos valores (un comentario suelto que diga «zona» no lo vuelve un parámetro de sectores).
 */
const PAL_SECTOR = ['sector', 'bloque', 'zona', 'ambiente'];
function sectores(db, avance) {
  const dice = typeof avance === 'function' ? avance : () => {}, tx = db.prepare('SELECT v FROM val WHERE id = ?'), nombres = new Map(), out = new Map();
  for (const r of db.prepare('SELECT id, nombre FROM attr ORDER BY id').all()) nombres.set(Number(r.id), String(r.nombre || ''));
  const ficha = (a, por) => { const nombre = nombres.get(a); let o = out.get(nombre); if (!o) { o = { nombre, por, palabra: PAL_SECTOR.find(w => cortoDe(nombre).includes(w)) || '', valores: 0, elementos: 0, ejemplos: [] }; out.set(nombre, o); }
    const d = db.prepare('SELECT COUNT(DISTINCT v) AS nv, COUNT(*) AS n FROM eav WHERE a = ?').get(a); o.valores += Number(d.nv) || 0; o.elementos += Number(d.n) || 0;
    if (o.ejemplos.length < 4) for (const r of db.prepare('SELECT DISTINCT v FROM eav WHERE a = ? LIMIT 6').all(a)) { const t2 = tx.get(Number(r.v)), v = t2 && t2.v != null ? String(t2.v).trim() : ''; if (v && !o.ejemplos.includes(v) && o.ejemplos.length < 4) o.ejemplos.push(v.slice(0, 40)); } };
  dice('Buscando parámetros de sector, zona, bloque o ambiente por su nombre…');
  for (const [a, n] of nombres) if (PAL_SECTOR.some(w => cortoDe(n).includes(w))) ficha(a, 'nombre');
  dice('Buscando en los valores de los parámetros…');
  const vals = db.prepare('SELECT id FROM val WHERE ' + PAL_SECTOR.map(() => 'v LIKE ?').join(' OR ') + ' LIMIT 3000').all(...PAL_SECTOR.map(w => '%' + w + '%')).map(r => Number(r.id));
  if (vals.length) {
    const cuenta = new Map();   /* los ids son enteros leídos del propio índice: van directos en la consulta */
    for (const r of recorre(db, 'SELECT a, COUNT(*) AS n FROM eav WHERE v IN (' + vals.join(',') + ') GROUP BY a')) cuenta.set(Number(r.a), Number(r.n));
    for (const [a, n] of cuenta) { const nombre = nombres.get(a); if (nombre == null || out.has(nombre)) continue; const tot = Number(db.prepare('SELECT COUNT(*) AS n FROM eav WHERE a = ?').get(a).n) || 0; if (tot >= 5 && n >= tot * 0.6) ficha(a, 'valor'); }
  }
  return { parametros: [...out.values()].filter(o => o.valores > 0).sort((x, y) => (x.por === y.por ? 0 : x.por === 'nombre' ? -1 : 1) || y.elementos - x.elementos).slice(0, 60) };
}
module.exports = { MAX_PES, receta, campo, numero, calcula, elementos, sectores, cortoDe, AUTO, VARIOS };
