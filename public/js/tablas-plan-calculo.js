/*
 * TABLAS DE PLANIFICACION · EL CALCULO (v1.477). Es el calculo del modulo del CDE (lib/tabla-plan.js), llevado al navegador:
 * alla corre en el servidor sobre el indice SQLite del modelo; aqui, sobre el indice del visor. Las reglas son las mismas.
 *
 * Receta: { pestanas: [campo…] (hasta 8), grupos: [campo…] (1 a 8), cantidades: [{ campo, etiqueta }] (hasta 12), excluye: […] }.
 * Campo: { tipo: 'dim', dim: modelo|cat|fam|tip|niv } o { tipo: 'param', nombre } (por nombre: sirve en cualquier modelo).
 * v1.479 (CDE v0.36.4 y v0.36.24): un campo puede juntar VARIOS parametros — { tipo: 'param', nombre, nombres: [hasta 6] } —: por elemento vale el
 * primero que tenga valor. Con `cada: true` (parametros REPETIDOS: «ID Partida», «ID Partida 02»…) el elemento entra en la fila de CADA uno de sus
 * valores; si varias casillas juntan repetidos, se emparejan por orden. Las hojas traen «d» (sus elementos que estan en mas de una hoja) y el
 * resultado, «dup» (las medidas de esos elementos), para que subtotales y total los cuenten una sola vez.
 *
 * Todo lo de este archivo es PURO respecto del visor: lee el indice a traves de una FUENTE
 *   { firma, claves: [clave…], dim(d) → Map(clave → texto), param(nombre) → Promise<Map(valor → claves) | null>, nombres(): [parametro…], nombre(clave) → texto, id(clave) → texto }
 * que arma tablas-plan.js con el indice de verdad y las pruebas con uno de mentira.
 */
const TP_DIMS = ['modelo', 'cat', 'fam', 'tip', 'niv'];
/* columnas que salen SIEMPRE en una tabla: cinco medidas, buscadas por el nombre corto del parametro, sin tildes ni mayusculas, en espanol o en ingles */
const TP_AUTO = [['Área', ['area']], ['Perímetro', ['perimetro', 'perimeter']], ['Volumen', ['volumen', 'volume']], ['Longitud', ['longitud', 'length', 'longitud total de barra', 'total bar length']], ['Diámetro', ['diametro', 'diameter']]];
const TP_VARIOS = '\u0003';   /* marca de «los elementos de la fila no comparten este valor» */
const TP_PAL_SECTOR = ['sector', 'bloque', 'zona', 'ambiente'];
const tpSinTilde = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** El nombre corto de un parametro, para compararlo: sin el grupo («Cotas / Área» o «Área [Cotas]» → «area»). Pura. */
const tpCortoDe = (nombre) => { let n = String(nombre == null ? '' : nombre); const i = n.lastIndexOf(' / '); if (i >= 0) n = n.slice(i + 3); return tpSinTilde(n.replace(/\s*\[[^\]]*\]\s*$/, '')); };
const tpCampo = (c) => { if (!c || typeof c !== 'object') return null; if (c.tipo === 'dim' && TP_DIMS.includes(c.dim)) return { tipo: 'dim', dim: c.dim }; if (c.tipo !== 'param') return null;
  const ns = [...new Set((Array.isArray(c.nombres) && c.nombres.length ? c.nombres : [c.nombre]).map(x => String(x == null ? '' : x).trim().slice(0, 300)).filter(Boolean))].slice(0, 6);
  return !ns.length ? null : ns.length > 1 ? Object.assign({ tipo: 'param', nombre: ns[0], nombres: ns }, c.cada === true ? { cada: true } : {}) : { tipo: 'param', nombre: ns[0] }; };
const tpNombresDe = (c) => (c && c.nombres && c.nombres.length ? c.nombres : c && c.nombre ? [c.nombre] : []);
const TP_MAX_PES = 8;   /* parametros de pestanas por tabla (cada uno, una fila de pestanas) */
function tpReceta(t) {
  t = t || {};
  const pestanas = (Array.isArray(t.pestanas) ? t.pestanas : (t.pestanas ? [t.pestanas] : [])).map(tpCampo).filter(Boolean).slice(0, TP_MAX_PES);
  const grupos = (Array.isArray(t.grupos) ? t.grupos : []).map(tpCampo).filter(Boolean).slice(0, t.sueltos === true ? 48 : 8);   /* sueltos: el Lookahead 4D pide las fechas parametro por parametro */
  const cantidades = (Array.isArray(t.cantidades) ? t.cantidades : []).map(c => { const k = tpCampo(c && c.campo); return k && k.tipo === 'param' ? { campo: k, etiqueta: String((c.etiqueta || '')).trim().slice(0, 60) } : null; }).filter(Boolean).slice(0, 12);
  const excluye = (Array.isArray(t.excluye) ? t.excluye : []).map(r => { if (!r || typeof r !== 'object') return null; const etiqueta = String(r.etiqueta || '').slice(0, 200);
    if (Array.isArray(r.ks) && r.ks.length && r.ks.length <= 8) return { ks: r.ks.map(k => String(k == null ? '' : k).slice(0, 300)), etiqueta };
    if (typeof r.cat === 'string') return { cat: r.cat.slice(0, 300), etiqueta }; if (typeof r.fam === 'string') return { fam: r.fam.slice(0, 300), etiqueta }; const e = Number(r.e); return Number.isInteger(e) && e > 0 ? { e, etiqueta } : null; }).filter(Boolean).slice(0, 300);
  return t.sueltos === true ? { pestanas, grupos, cantidades, excluye, sueltos: true } : { pestanas, grupos, cantidades, excluye };
}
/** El numero de un valor de cantidad («12,50 m²», «1,234.5 m3», «3») y su unidad. «1,234» es mil doscientos treinta y cuatro. Pura. */
function tpNumero(v) {
  const s = String(v == null ? '' : v).trim(), m = /^(-?[\d.,\s]*\d)([eE][-+]?\d+)?\s*(.*)$/.exec(s); if (!m) return null;   /* «1.25e-05» es un numero, no «1.25» con unidad «e-05» */
  let t = m[1].replace(/\s/g, ''); const pc = t.lastIndexOf(','), pp = t.lastIndexOf('.');
  if (pc >= 0 && pp >= 0) t = pc > pp ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (pc >= 0) t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Number(t + (m[2] || '')); return Number.isFinite(n) ? { n, u: m[3].trim().slice(0, 12) } : null;
}

/**
 * La SESION de calculo sobre una fuente: los elementos en orden, el diccionario de textos (un entero por elemento y columna:
 * un federado de cientos de miles de elementos cabe) y las columnas ya leidas, para que abrir los elementos de una fila no
 * vuelva a leer nada. Vale mientras la fuente no cambie (su firma).
 */
function tpSesion(F) {
  const N = F.claves.length, claves = F.claves, pos = new Map(); for (let p = 0; p < N; p++) pos.set(claves[p], p);
  const dic = [''], dicI = new Map([['', 0]]), iv = (s) => { let k = dicI.get(s); if (k == null) { k = dic.length; dic.push(s); dicI.set(s, k); } return k; };
  const S = { F, firma: F.firma, N, claves, pos, dic, iv, dims: {}, cols: new Map(), numC: new Map(), autoNombres: null };
  S.dim = (d) => { if (S.dims[d]) return S.dims[d]; const col = new Int32Array(N), M = F.dim(d); if (M) for (const [k, v] of M) { const p = pos.get(k); if (p != null) col[p] = iv(String(v == null ? '' : v)); } S.dims[d] = col; return col; };
  /* la columna de un parametro: por elemento, el texto de su valor en el diccionario (0 = sin valor); null si el modelo no tiene ese parametro */
  S.columna = async (nombre) => { if (S.cols.has(nombre)) return S.cols.get(nombre); const M = await F.param(nombre); let col = null;
    if (M) { col = new Int32Array(N); for (const [v, ids] of M) { const x = iv(String(v == null ? '' : v)); if (!x) continue; for (const k of ids) { const p = pos.get(k); if (p != null && !col[p]) col[p] = x; } } }
    S.cols.set(nombre, col); return col; };
  /* la columna de un campo con varios parametros, en su orden: por elemento vale el primero con valor; null si el modelo no tiene ninguno */
  S.columnaDe = async (ns, falta) => { if (ns.length === 1) { const c = await S.columna(ns[0]); if (!c && falta) falta(ns[0]); return c; }
    const k = '\u0002' + ns.join('\u0002'); let col = S.cols.get(k), alguno = false; if (col !== undefined && !falta) return col; col = new Int32Array(N);
    for (const n of ns) { const c = await S.columna(n); if (!c) { if (falta) falta(n); continue; } alguno = true; for (let p = 0; p < N; p++) if (!col[p] && c[p]) col[p] = c[p]; }
    col = alguno ? col : null; S.cols.set(k, col); return col; };
  /* una medida automatica puede venir de varios parametros con el mismo nombre corto (uno por grupo): vale el primero con valor */
  S.autoDe = () => { if (!S.autoNombres) { S.autoNombres = TP_AUTO.map(() => []); for (const n of F.nombres()) { const c = tpCortoDe(n); TP_AUTO.forEach((a, j) => { const q = a[1].indexOf(c); if (q >= 0) S.autoNombres[j].push([q, n]); }); }
    /* los nombres de cada medida van por preferencia: el acero de refuerzo, que no trae «Longitud», entra con su «Longitud total de barra» */
    S.autoNombres = S.autoNombres.map(L => L.map((x, i) => [x[0], i, x[1]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2])); } return S.autoNombres; };
  S.columnaAuto = async (j) => { const k = '\u0001auto' + j; if (S.cols.has(k)) return S.cols.get(k); const ns = S.autoDe()[j]; let col = null;
    if (ns.length) { col = new Int32Array(N); for (const n of ns) { const c = await S.columna(n); if (!c) continue; for (let p = 0; p < N; p++) if (!col[p] && c[p]) col[p] = c[p]; } }
    S.cols.set(k, col); return col; };
  S.num = (x) => { let r = S.numC.get(x); if (r === undefined) { r = tpNumero(dic[x]); S.numC.set(x, r); } return r; };
  return S;
}

/**
 * Calcula la tabla. `avance(texto)` cuenta la fase (y deja respirar a la pantalla). Devuelve lo mismo que el servidor del CDE:
 * { total, sinValor, qTexto, faltan, nPestanas, conPestanas, niveles, unidades, auto: { cols, unidades, hay }, hojas: [{ k, n, q, sinQ, qv, es, m, c, f, tp, a, an }], ms }.
 */
async function tpCalcula(S, t, avance) {
  const dice = typeof avance === 'function' ? avance : async () => {}, t0 = Date.now();
  const R = tpReceta(t), campos = R.pestanas.concat(R.grupos); if (!R.grupos.length) { const e = new Error('La tabla necesita al menos un nivel de agrupación.'); e.datos = true; throw e; }
  await dice('Leyendo los elementos del modelo…');
  const N = S.N, dic = S.dic, dims = { modelo: S.dim('modelo'), cat: S.dim('cat'), fam: S.dim('fam'), tip: S.dim('tip') }; for (const c of campos) if (c.tipo === 'dim' && !dims[c.dim]) dims[c.dim] = S.dim(c.dim);
  const faltan = [], autoN = S.autoDe();
  const multi = campos.map(c => c.tipo === 'param' && c.cada === true && tpNombresDe(c).length > 1), hayMulti = multi.some(Boolean);   /* casillas con repetidos (cada valor) */
  const nParam = campos.reduce((n, c, i) => n + (c.tipo !== 'param' ? 0 : multi[i] ? tpNombresDe(c).length : 1), 0) + R.cantidades.length + autoN.filter(a => a.length).length; let iParam = 0;
  const columnaDe = async (ns) => { iParam++; await dice('Leyendo «' + ns.join(' + ') + '» (' + iParam + ' de ' + nParam + ')…'); return S.columnaDe(ns, (n) => faltan.push(n)); };
  const vacia = () => new Int32Array(N);
  const cols = []; for (let i = 0; i < campos.length; i++) { const c = campos[i];
    if (c.tipo === 'dim') cols.push(dims[c.dim]);
    else if (multi[i]) { const L = []; for (const n of tpNombresDe(c)) L.push((await columnaDe([n])) || vacia()); cols.push(L); }   /* una casilla con repetidos: una columna por parametro */
    else cols.push((await columnaDe(tpNombresDe(c))) || vacia()); }
  const cant = []; for (const c of R.cantidades) cant.push(await columnaDe(tpNombresDe(c.campo)));
  const unidades = R.cantidades.map(() => new Map()), nNum = R.cantidades.map(() => 0), nTxt = R.cantidades.map(() => 0);
  const auto = []; for (let j = 0; j < TP_AUTO.length; j++) { if (autoN[j].length) { iParam++; await dice('Leyendo «' + TP_AUTO[j][0] + '» (' + iParam + ' de ' + nParam + ')…'); } auto.push(await S.columnaAuto(j)); }
  const uAuto = TP_AUTO.map(() => new Map()), NA = TP_AUTO.length, iDia = NA - 1;
  await dice('Agrupando ' + N.toLocaleString('es-PE') + ' elementos…');
  const hojas = new Map(); let sinValor = 0;
  /* la hoja de un elemento con estos valores de casillas: cada hoja es de UN modelo, UNA categoria y UNA familia (aunque la tabla no agrupe por ellos): asi esos filtros son exactos */
  const hojaDe = (vals, p) => { const clave = vals.join(',') + ',|' + dims.modelo[p] + ',' + dims.cat[p] + ',' + dims.fam[p];
    let h = hojas.get(clave); if (!h) { h = { k: vals.map(x => dic[x]), n: 0, q: R.cantidades.map(() => 0), sinQ: R.cantidades.map(() => 0), qi: R.cantidades.map(() => 0), es: [], m: dic[dims.modelo[p]], c: dic[dims.cat[p]], f: dic[dims.fam[p]], tp: dic[dims.tip[p]], a: new Array(NA).fill(0), an: new Array(NA).fill(0) }; hojas.set(clave, h); }
    else { if (h.tp !== TP_VARIOS && h.tp !== dic[dims.tip[p]]) h.tp = TP_VARIOS; }
    return h; };
  /* suma el elemento p a la hoja h; las estadisticas de la columna (numero o texto, unidades) cuentan el elemento una sola vez (primero) */
  const suma = (h, p, primero) => {
    h.n++; h.es.push(S.claves[p]);
    for (let j = 0; j < cant.length; j++) { const v = cant[j] ? cant[j][p] : 0, x = v ? S.num(v) : null; if (x) { h.q[j] += x.n; if (primero) { nNum[j]++; if (x.u) unidades[j].set(x.u, (unidades[j].get(x.u) || 0) + 1); } } else { h.sinQ[j]++; if (v && primero) nTxt[j]++; }
      if (v) h.qi[j] = h.qi[j] === 0 ? v : (h.qi[j] === v ? v : -1); }   /* qi: el valor de la columna si todos los elementos de la hoja comparten el mismo (-1: varios) */
    /* area, perimetro, volumen y longitud se SUMAN; el diametro no: vale si todos los elementos con diametro comparten el mismo (si no, an = -1) */
    for (let j = 0; j < NA; j++) { const v = auto[j] ? auto[j][p] : 0, x = v ? S.num(v) : null; if (!x) continue; if (x.u && primero) uAuto[j].set(x.u, (uAuto[j].get(x.u) || 0) + 1);
      if (j !== iDia) { h.a[j] += x.n; h.an[j]++; } else if (h.an[j] === 0) { h.a[j] = x.n; h.an[j] = 1; } else if (h.an[j] > 0) { if (Math.abs(h.a[j] - x.n) > 1e-9) { h.an[j] = -1; h.a[j] = 0; } else h.an[j]++; } } };
  const LM = hayMulti ? Math.max(...cols.filter((c, i) => multi[i]).map(c => c.length)) : 0, dupE = [], dupM = [];
  const medidas = (p) => TP_AUTO.map((a, j) => { const v = auto[j] ? auto[j][p] : 0, x = v ? S.num(v) : null; return x ? Math.round(x.n * 1e6) / 1e6 : null; })
    .concat(cant.map((q) => { const v = q ? q[p] : 0, x = v ? S.num(v) : null; return x ? Math.round(x.n * 1e6) / 1e6 : null; }));
  for (let p = 0; p < N; p++) {
    if (!hayMulti) { const vals = cols.map(c => c[p]); if (vals.includes(0)) sinValor++; suma(hojaDe(vals, p), p, true); continue; }
    /* con repetidos: una combinacion por posicion (el 1.º de cada casilla con repetidos con el 1.º de las demas…); sin repetir la misma */
    const combos = new Map();
    for (let s = 0; s < LM; s++) { let algo = false; const vals = cols.map((c, i) => { if (!multi[i]) return c[p]; const x = s < c.length ? c[s][p] : 0; if (x) algo = true; return x; }); if (algo) combos.set(vals.join(','), vals); }
    if (!combos.size) { const vals = cols.map((c, i) => multi[i] ? 0 : c[p]); combos.set(vals.join(','), vals); }
    let vacio = false, primero = true; const hs = []; for (const vals of combos.values()) { if (vals.includes(0)) vacio = true; const h = hojaDe(vals, p); suma(h, p, primero); primero = false; hs.push(h); }
    if (vacio) sinValor++;
    if (hs.length > 1) { for (const h of hs) (h.d || (h.d = [])).push(S.claves[p]); dupE.push(S.claves[p]); dupM.push(medidas(p)); }
  }
  /* una columna es de TEXTO si la mayoria de sus valores no son numeros (una marca, un codigo): no se suma, se muestra el valor (o «varios») */
  const qTexto = R.cantidades.map((c, j) => nTxt[j] > nNum[j]);
  for (const h of hojas.values()) { h.a = h.a.map(v => Math.round(v * 1e6) / 1e6); h.qv = h.qi.map((v, j) => !qTexto[j] || !v ? '' : v < 0 ? TP_VARIOS : dic[v].slice(0, 120)); delete h.qi; }
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
  return { total: N, sinValor, qTexto, faltan: [...new Set(faltan)], ...(hayMulti ? { dup: { e: dupE, m: dupM } } : {}), nPestanas: R.pestanas.length, conPestanas: R.pestanas.length > 0, niveles: campos.length, unidades: unidades.map(top),
    auto: { cols: TP_AUTO.map(a => a[0]), unidades: uAuto.map(top), hay: auto.map(a => !!a) }, hojas: [...hojas.values()], ms: Date.now() - t0 };
}

/** Los ELEMENTOS de una fila (al abrir el ultimo nivel): de cada uno, su nombre, modelo, categoria, familia, tipo, las cinco medidas y las cantidades de la tabla. */
async function tpElementos(S, ids, t) {
  const R = tpReceta(Object.assign({ grupos: [{ tipo: 'dim', dim: 'cat' }] }, t || {})), lista = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isFinite))].slice(0, 2000);
  const dic = S.dic, dM = S.dim('modelo'), dC = S.dim('cat'), dF = S.dim('fam'), dT = S.dim('tip');
  const auto = []; for (let j = 0; j < TP_AUTO.length; j++) auto.push(await S.columnaAuto(j));
  const cant = []; for (const c of R.cantidades) cant.push(await S.columnaDe(tpNombresDe(c.campo)));
  const lee = (col, p) => { const v = col ? col[p] : 0, x = v ? S.num(v) : null; return x ? Math.round(x.n * 1e6) / 1e6 : null; };
  const crudo = (col, p) => { const v = col ? col[p] : 0; return v ? dic[v].slice(0, 120) : ''; };
  return { filas: lista.map(e => { const p = S.pos.get(e); return p == null ? null : { e, id: String(S.F.id ? S.F.id(e) : e), nombre: String(S.F.nombre(e) || ''), m: dic[dM[p]], cat: dic[dC[p]], f: dic[dF[p]], tp: dic[dT[p]], a: auto.map(c => lee(c, p)), q: cant.map(c => lee(c, p)), qs: cant.map(c => crudo(c, p)) }; }).filter(Boolean) };
}

/**
 * Los parametros que guardan el SECTOR, la ZONA, el BLOQUE o el AMBIENTE de cada elemento. Suelen ser parametros que crea cada
 * empresa, con el nombre que quiera: se buscan por el nombre del parametro y tambien por sus valores («SECTOR A», «BLOQUE 2»…).
 * Por valores solo cuenta un parametro si la mayoria de lo que guarda son esos valores. `mapas` es Map(parametro → Map(valor → claves))
 * con lo que el indice tiene leido; `pendientes`, los nombres que el indice aun no leyo (esos solo se reconocen por el nombre). Pura.
 */
function tpSectores(mapas, pendientes) {
  const out = new Map(), palabra = (n) => TP_PAL_SECTOR.find(w => tpCortoDe(n).includes(w)) || '';
  const ficha = (nombre, M, por) => { const o = { nombre, por, palabra: palabra(nombre), valores: 0, elementos: 0, ejemplos: [] };
    if (M) for (const [v, ids] of M) { const s = String(v == null ? '' : v).trim(); if (!s) continue; o.valores++; o.elementos += ids.length != null ? ids.length : ids.size; if (o.ejemplos.length < 4 && !o.ejemplos.includes(s.slice(0, 40))) o.ejemplos.push(s.slice(0, 40)); }
    out.set(nombre, o); };
  for (const [nombre, M] of mapas) { if (/^●/.test(nombre)) continue; if (palabra(nombre)) ficha(nombre, M, 'nombre'); }
  for (const nombre of (pendientes || [])) if (!out.has(nombre) && !/^●/.test(nombre) && palabra(nombre)) { ficha(nombre, null, 'nombre'); out.get(nombre).pendiente = true; }
  for (const [nombre, M] of mapas) { if (out.has(nombre) || /^●/.test(nombre)) continue; let tot = 0, n = 0;
    for (const [v, ids] of M) { const c = ids.length != null ? ids.length : ids.size; tot += c; const s = tpSinTilde(v); if (TP_PAL_SECTOR.some(w => s.includes(w))) n += c; }
    if (tot >= 5 && n >= tot * 0.6) ficha(nombre, M, 'valor'); }
  return { parametros: [...out.values()].filter(o => o.valores > 0 || o.pendiente).sort((x, y) => (x.por === y.por ? 0 : x.por === 'nombre' ? -1 : 1) || y.elementos - x.elementos).slice(0, 60) };
}
