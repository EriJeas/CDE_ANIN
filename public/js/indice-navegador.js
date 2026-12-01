/*
 * EL ÍNDICE DE PARÁMETROS, ARMADO EN EL NAVEGADOR (v0.36.3) · para los modelos que no caben en el servidor (512 MB), como hace el visor
 * (exporta-indice.js: el navegador de quien abre el modelo lo indexa y el servidor solo guarda).
 *
 * Usa el MISMO extractor que el servidor (window.CDE_EXTRACTOR: compartido-visor/extractor-modelos.js tal cual, ver lib/compartido-navegador.js),
 * por su camino «de la API»: cada objeto con sus propiedades pasa por el Resumen del extractor (clasificadores del visor: archivo, categoría,
 * familia, tipo, nivel; elemento, parte o contenedor), padres antes que hijos, después de aprender las categorías declaradas de una muestra.
 * Las propiedades salen del visualizador de Autodesk que ya tiene el modelo abierto (getBulkProperties2, como el visor), con los ids de la base de
 * propiedades (los del índice del CDE). Cada propiedad visible va al índice como en el servidor: «Grupo / Nombre» → valor (texto como lo guarda
 * SQLite), sin las pestañas internas (__x__) ni los atributos ocultos.
 *
 * Lo que se sube, por trozos (el servidor lo escribe con la clase Indice del extractor): { elem: [[e, nombre, modelo, cat, fam, tip, niv, clase, anc]] }
 * y { attrs: [[id, grupo, nombre]], vals: [[id, texto]], eavd: [[a, v, e1, e2-e1, …]] } (el formato liviano del visor).
 *
 * window.CDE_INDICE_NAV.arma({ X, arbol: { padre (Int32Array por id del índice), n, existe(id), nombreDe(id) }, props(ids) → Promise<[{ id, nombre,
 *   propiedades: [{ g, n, v, tipo, oculto }] }]>, formato, envia(trozo) → Promise, avance(texto, fraccion), corta() }) → Promise<resumen>
 */
(function (G) {
  'use strict';
  const LOTE = 2000, PASO_PARES = 250000, PASO_ELEM = 10000;   // trozos chicos: el servidor (512 MB) los escribe y los suelta
  const RX_INTERNA = /^__.*__$/, RX_CATEGORIA = /^__category__$/i;
  /** El valor como texto para CLASIFICAR, igual que lo lee el servidor de la base de propiedades (valDe: String del valor). */
  function comoTexto(v) {
    if (v == null) return '';
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'object') return '';
    return String(v);
  }
  /* Al ÍNDICE, un número real (atributo doble o flotante de Autodesk) no se convierte aquí: va como número y lo escribe el SQLite del servidor
     (CAST AS TEXT), igual que cuando el servidor copia la base de propiedades; así coincide hasta el último decimal, sea cual sea su versión. */
  const esReal = (v, tipo) => typeof v === 'number' && (tipo === 3 || tipo === 4);
  const espera = () => new Promise((ok) => setTimeout(ok, 0));

  async function arma(o) {
    const X = o.X || G.CDE_EXTRACTOR; if (!X || !X.Resumen) throw new Error('Falta el extractor compartido (js/compartido-visor.js).');
    const cl = X.clasificadores(), A = o.arbol, padre = A.padre, N = A.n || padre.length, corta = o.corta || (() => {}), avance = o.avance || (() => {});
    // 1) el árbol en arreglos (como leeBaseSdb): hijos, existencia, profundidad; los nombres de los nodos con hijos (los antecesores)
    avance('Leyendo el árbol del modelo…', 0);
    const nHijos = new Uint32Array(N), existe = new Uint8Array(N);
    for (let e = 1; e < N; e++) if (A.existe(e)) { existe[e] = 1; const p = padre[e]; if (p > 0 && p < N) nHijos[p]++; }
    const nombres = new Map(); for (let e = 1; e < N; e++) if (existe[e] && nHijos[e]) nombres.set(e, A.nombreDe(e));
    const raices = []; for (let e = 1; e < N; e++) if (existe[e] && !padre[e] && nHijos[e]) raices.push(e);
    const ix = { padre: { get: (id) => padre[id] || undefined, has: (id) => !!padre[id] }, nombre: { get: (id) => (nombres.has(id) ? nombres.get(id) : A.nombreDe(id)) },
      hijos: { get: (id) => nHijos[id] || 0, has: (id) => id > 0 && id < N && existe[id] === 1 }, raizId: raices.length === 1 ? raices[0] : 0, raices,
      hojas: () => { const h = []; for (let e = 1; e < N; e++) if (existe[e] && !nHijos[e]) h.push(e); return h; }, size: N };
    const prof = new Uint16Array(N);
    for (let e = 1; e < N; e++) { if (!existe[e] || prof[e]) continue; const cad = []; let n = e, t = 0; while (n && !prof[n] && t++ < 400) { cad.push(n); n = padre[n]; } let d = n ? prof[n] : 0; for (let k = cad.length - 1; k >= 0; k--) prof[cad[k]] = ++d; }
    let maxP = 0; for (let e = 1; e < N; e++) if (prof[e] > maxP) maxP = prof[e];
    const cuenta = new Uint32Array(maxP + 2); for (let e = 1; e < N; e++) if (existe[e]) cuenta[prof[e]]++;
    const ini = new Uint32Array(maxP + 2); for (let d = 1; d <= maxP; d++) ini[d + 1] = ini[d] + cuenta[d];
    const orden = new Int32Array(ini[maxP + 1]); { const pos = ini.slice(); for (let e = 1; e < N; e++) if (existe[e] && prof[e]) orden[pos[prof[e]]++] = e; }
    const total = orden.length; corta();
    // 2) las categorías declaradas, de una muestra de hojas y sus padres (como el camino de la API del extractor)
    const R = new X.Resumen(cl, ix, o.formato || '');
    /* [clave, texto, grupo, nombre, al índice, real, propia]: clasifican también la pestaña interna __category__ y los atributos ocultos (como leeBaseSdb); al índice van
       solo los visibles. v0.36.4 · En un RVT el visualizador entrega cada ejemplar con los parámetros de su TIPO mezclados (lo dice el visor, lod.js v1.307); el servidor
       guarda en el índice solo los PROPIOS de cada objeto (los del tipo quedan en el objeto de tipo). Aquí igual: lo que el ejemplar trae idéntico a su tipo (mismo grupo,
       nombre y valor) no es propio: clasifica (como el servidor usa el tipo cuando el ejemplar no tiene el dato) pero no va al índice ni cuenta como «tiene propiedades». */
    const propiasDe = new Map();   // id del objeto de tipo -> Set('grupo\0nombre\0valor') de sus propiedades
    const pares = (r) => { const out = [], deTipo = r.tipo ? propiasDe.get(r.tipo) : null; for (const p of (r.propiedades || [])) { const g = String(p.g || ''), n = String(p.n || ''); if (!n) continue; const interna = RX_INTERNA.test(g); if (interna && !RX_CATEGORIA.test(g)) continue; const t = comoTexto(p.v);
        if (t === '') { if (!interna && !p.oculto) vacios.add(g + '\u0000' + n); continue; }   // el parámetro existe aunque esté vacío: el servidor también lo lista (sin valores)
        const propia = !(deTipo && deTipo.has(g + '\u0000' + n + '\u0000' + t)); out.push([g + ' / ' + n, t, g, n, !interna && !p.oculto && propia, esReal(p.v, p.tipo) ? p.v : null]); } return out; };
    const vacios = new Set();
    /* las propiedades de los objetos de tipo de un lote que aún no se conocen (los tipos son pocos: se piden una vez) */
    const conoceTipos = async (res) => { const faltan = [...new Set(res.map(r => r.tipo).filter(t => t > 0 && !propiasDe.has(t)))]; for (let i = 0; i < faltan.length; i += LOTE) for (const r of await o.props(faltan.slice(i, i + LOTE))) { const set = new Set(); for (const p of (r.propiedades || [])) { const t = comoTexto(p.v); if (t !== '') set.add(String(p.g || '') + '\u0000' + String(p.n || '') + '\u0000' + t); } propiasDe.set(Number(r.id), set); } for (const t of faltan) if (!propiasDe.has(t)) propiasDe.set(t, new Set()); };
    { const hojas = ix.hojas(), paso = Math.max(1, Math.ceil(hojas.length / 300)), muestra = new Set();
      for (let i = 0; i < hojas.length; i += paso) { muestra.add(hojas[i]); const pa = padre[hojas[i]]; if (pa) muestra.add(pa); }
      const decl = new Set(), lista = [...muestra];
      for (let i = 0; i < lista.length; i += LOTE) { for (const r of await o.props(lista.slice(i, i + LOTE))) for (const [k, v] of pares(r)) if (X.claseDe(k) === 'cat' && String(v).trim()) decl.add(cl.norm('Categoria', String(v).trim())); corta(); }
      R.aprende(decl); R.pasoMuestra = Math.max(1, Math.floor(total / 3000)); }
    // 3) todos los objetos, padres antes que hijos: clasificación (Resumen) y propiedades al índice
    const attrs = new Map(), vals = new Map(); let nuevosA = [], nuevosV = [], porA = new Map(), nPares = 0, totalPares = 0, elem = [];
    const idA = (g, n) => { const k = g + '\u0000' + n; let a = attrs.get(k); if (a == null) { a = attrs.size + 1; attrs.set(k, a); nuevosA.push([a, g, n]); } return a; };
    const idV = (t, real) => { const k = real == null ? t : '\u0001' + t; let v = vals.get(k); if (v == null) { v = vals.size + 1; vals.set(k, v); nuevosV.push(real == null ? [v, t] : [v, real, 'r']); } return v; };
    const vuelcaElem = async () => { if (!elem.length) return; const l = elem; elem = []; await o.envia({ elem: l }); };
    const vuelcaPares = async () => {
      if (!nPares && !nuevosA.length && !nuevosV.length) return;
      const eavd = [];
      for (const [a, porV] of porA) for (const [v, es] of porV) { const ord = Int32Array.from(es).sort(); const f = new Array(ord.length + 2); f[0] = a; f[1] = v; let prev = 0; for (let i = 0; i < ord.length; i++) { f[i + 2] = ord[i] - prev; prev = ord[i]; } eavd.push(f); }
      const t = { attrs: nuevosA, vals: nuevosV, eavd }; nuevosA = []; nuevosV = []; porA = new Map(); totalPares += nPares; nPares = 0; await o.envia(t);
    };
    const t0 = Date.now(); let leidos = 0;
    for (let k = 0; k < total; k += LOTE) {
      const ids = Array.from(orden.subarray(k, Math.min(total, k + LOTE)));
      const res = await o.props(ids); corta(); await conoceTipos(res);
      res.sort((a, b) => (prof[a.id] || 0) - (prof[b.id] || 0));
      for (const r of res) {
        const e = Number(r.id); if (!(e > 0 && e < N)) continue;
        const ps = pares(r), nombre = r.nombre != null && r.nombre !== '' ? String(r.nombre) : A.nombreDe(e);
        if (!ps.some(x => x[4])) continue;   // como el servidor: solo los nodos con alguna propiedad visible entran al índice
        const rr = R.agrega({ objectid: e, name: nombre, pares: ps.map(x => [x[0], x[1]]), conProps: true });
        if (!rr) continue;
        elem.push([e, nombre.slice(0, 300), rr.c.archivo || '(un solo archivo)', rr.c.cat, rr.c.fam, rr.c.tip, rr.c.niv, rr.clase, rr.anc || 0]);
        for (const x of ps) { if (!x[4]) continue; const a = idA(x[2], x[3]), v = idV(x[1], x[5]); let m = porA.get(a); if (!m) { m = new Map(); porA.set(a, m); } let l = m.get(v); if (!l) { l = []; m.set(v, l); } l.push(e); nPares++; }
      }
      leidos += ids.length;
      if (elem.length >= PASO_ELEM) await vuelcaElem();
      if (nPares >= PASO_PARES) await vuelcaPares();
      const falta = leidos ? Math.round((Date.now() - t0) / leidos * (total - leidos) / 60000) : 0;
      avance('Tu navegador arma el índice: ' + leidos.toLocaleString('es-PE') + ' de ' + total.toLocaleString('es-PE') + ' objetos' + (falta >= 1 ? ' (faltan ~' + falta + ' min)' : ''), leidos / Math.max(1, total));
      await espera();
    }
    for (const k of vacios) { const i = k.indexOf('\u0000'); idA(k.slice(0, i), k.slice(i + 1)); }   // los parámetros que solo aparecieron vacíos: listados, sin valores (como el servidor)
    await vuelcaElem(); await vuelcaPares();
    return { objetos: R.objetos, elementos: R.elementos, partes: R.partes, nodos: total, pares: totalPares, parametros: attrs.size, valores: vals.size, capasNiveles: R.off };
  }
  G.CDE_INDICE_NAV = { arma, comoTexto };
})(typeof window !== 'undefined' ? window : globalThis);
