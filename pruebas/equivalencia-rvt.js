/* v0.36.4 · PRUEBA (la usa pruebas-arranque.js): equivalencia en un RVT. El visualizador mezcla los parámetros del tipo en el ejemplar (instanceof_objid); el servidor
   guarda solo los propios. El índice que arma el navegador (public/js/indice-navegador.js) debe ser idéntico al del servidor (leeBaseSdb): elementos, parámetros (también
   los que solo existen vacíos), valores y llenado. */
// el visualizador mezcla los parámetros del tipo en el ejemplar (instanceof_objid); el servidor guarda solo los propios
const path = require('path'), fs = require('fs'), vm = require('vm'), { DatabaseSync } = require('node:sqlite'), { Worker } = require('worker_threads');
const RAIZ = path.join(__dirname, '..'), X = require(RAIZ + '/compartido-visor/extractor-modelos');
module.exports = async function equivalenciaRvt() {
const DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cde-rvt-')), SDB = path.join(DIR, 'm.sdb');
const db = new DatabaseSync(SDB);
db.exec('CREATE TABLE _objects_attr (id INTEGER PRIMARY KEY, name TEXT, category TEXT, data_type INTEGER, data_type_context TEXT, description TEXT, display_name TEXT, flags INTEGER, display_precision INTEGER); CREATE TABLE _objects_val (id INTEGER PRIMARY KEY, value BLOB); CREATE TABLE _objects_eav (id INTEGER PRIMARY KEY, entity_id INTEGER, attribute_id INTEGER, value_id INTEGER);');
const AT = [[1, 'parent', '__parent__', 11, 0], [2, 'name', '__name__', 20, 0], [3, 'Category', '__category__', 20, 1], [4, 'instanceof_objid', '__instanceof__', 11, 0], [5, 'Nivel', 'Restricciones', 20, 0], [6, 'Área', 'Cotas', 3, 0], [7, 'Marca de tipo', 'Datos de identidad', 20, 0],
  [8, 'CGM_Código de Partida', 'Personalizar', 20, 0], [9, 'CGM_Código de Partida', 'Tipo Personalizar', 20, 0], [10, 'Comentarios', 'Datos de identidad', 20, 0], [11, 'Coste', 'Datos de identidad', 3, 0], [12, 'Fabricante', 'Datos de identidad', 20, 0]];
for (const a of AT) db.prepare('INSERT INTO _objects_attr (id, name, category, data_type, display_name, flags) VALUES (?,?,?,?,?,?)').run(a[0], a[1], a[2], a[3], a[1], a[4]);
const vals = new Map(), val = (v) => { const k = typeof v + ':' + String(v); if (!vals.has(k)) { vals.set(k, vals.size + 1); db.prepare('INSERT INTO _objects_val VALUES (?,?)').run(vals.get(k), v); } return vals.get(k); };
const ins = db.prepare('INSERT INTO _objects_eav (entity_id, attribute_id, value_id) VALUES (?,?,?)'), pon = (e, a, v) => ins.run(e, a, val(v));
db.exec('BEGIN'); let id = 1; pon(1, 2, 'Hospital-ARQ.rvt'); pon(1, 3, 'Revit Document');
const CATS = [['Muros', 'Revit Walls', [['Muro básico', ['Muro 15 cm', 'Muro 25 cm']]]], ['Puertas', 'Revit Doors', [['Puerta simple', ['0.90 x 2.10']], ['Puerta doble', ['1.80 x 2.10']]]], ['Suelos', 'Revit Floors', [['Losa', ['Losa 20 cm']]]]];
let nInst = 0;
for (const [cn, creal, fams] of CATS) { id++; const c = id; pon(c, 1, 1); pon(c, 2, cn); pon(c, 3, 'Revit Category');
  for (const [fn, tipos] of fams) { id++; const f = id; pon(f, 1, c); pon(f, 2, fn); pon(f, 3, 'Revit Family');
    tipos.forEach((tn, ti) => { id++; const t = id; pon(t, 1, f); pon(t, 2, tn); pon(t, 3, 'Revit Family Type'); pon(t, 7, 'T-' + tn); if (ti === 0) pon(t, 9, '02.0' + (CATS.findIndex(x => x[0] === cn) + 3) + '.01'); pon(t, 11, 120.5 + ti); pon(t, 12, '');
      for (let k = 0; k < 12; k++) { id++; const e = id; nInst++; pon(e, 1, t); pon(e, 2, fn + ' [' + (500000 + nInst) + ']'); pon(e, 3, creal); pon(e, 4, t); pon(e, 5, 'Nivel ' + (1 + k % 3)); pon(e, 6, 2.5 + k);
        if (k % 3) pon(e, 8, 'P-' + cn + '-' + (k % 2)); pon(e, 10, '');   /* Comentarios: siempre vacío · Fabricante (del tipo): siempre vacío */ } }); } }
db.exec('COMMIT'); db.close();
// el visualizador de Autodesk simulado: getBulkProperties2 MEZCLA en el ejemplar los parámetros de su tipo (los que el ejemplar no tiene) y trae instanceof_objid
const d2 = new DatabaseSync(SDB, { readOnly: true }), atS = new Map(d2.prepare('SELECT * FROM _objects_attr').all().map(a => [Number(a.id), a])), por = new Map();
for (const f of d2.prepare('SELECT entity_id e, attribute_id a, v.value v FROM _objects_eav JOIN _objects_val v ON v.id = value_id').all()) { let l = por.get(f.e); if (!l) { l = []; por.set(f.e, l); } l.push(f); }
d2.close(); let max = 0; for (const e of por.keys()) if (e > max) max = e; const padre = new Int32Array(max + 1), nombre = new Map(), inst = new Map();
for (const [e, l] of por) for (const f of l) { const a = atS.get(f.a); if (a.category === '__parent__') padre[e] = Number(f.v); if (a.category === '__name__') nombre.set(e, String(f.v)); if (a.category === '__instanceof__') inst.set(e, Number(f.v)); }
const propsLMV = (e) => { const propias = (por.get(e) || []).map(f => { const a = atS.get(f.a); return { attributeName: a.name, displayCategory: a.category, displayName: a.display_name || a.name, displayValue: f.v, type: a.data_type, hidden: (a.flags & 1) === 1 }; });
  const t = inst.get(e); if (!t) return propias; const ya = new Set(propias.map(p => p.displayCategory + '|' + p.displayName));
  return propias.concat((por.get(t) || []).map(f => { const a = atS.get(f.a); return { attributeName: a.name, displayCategory: a.category, displayName: a.display_name || a.name, displayValue: f.v, type: a.data_type, hidden: (a.flags & 1) === 1 }; }).filter(p => !ya.has(p.displayCategory + '|' + p.displayName) && !/^__(parent|name|instanceof)__$/.test(p.displayCategory))); };
// el mismo adaptador que forma-paso.js (instanceof_objid → tipo; lo demás, propiedades)
const props = (ids) => Promise.resolve(ids.map(e => { let tipo = 0; const ps = []; for (const p of propsLMV(e)) { if (p.attributeName === 'instanceof_objid' || p.displayName === 'instanceof_objid') { tipo = Number(p.displayValue) || 0; continue; } ps.push({ g: p.displayCategory || '', n: p.displayName || p.attributeName || '', v: p.displayValue, tipo: p.type, oculto: !!p.hidden }); } return { id: e, nombre: nombre.get(e) || '', tipo, propiedades: ps }; }));
  const r1 = path.join(DIR, 'srv.sqlite'), ix1 = new X.Indice(r1); X.leeBaseSdb(SDB, X.clasificadores(), 'rvt', null, ix1); ix1.cierra({});
  const ctx = { console, setTimeout, Promise, Map, Set }; vm.createContext(ctx); vm.runInContext(require(RAIZ + '/lib/compartido-navegador').paquete().txt, ctx); vm.runInContext(fs.readFileSync(RAIZ + '/public/js/indice-navegador.js', 'utf8'), ctx);
  const r2 = path.join(DIR, 'nav.sqlite'), w = new Worker(RAIZ + '/lib/trabajador-indice-navegador.js', { workerData: { ruta: r2, modelo: 'Hospital-ARQ.rvt' } }); let nid = 0; const pend = new Map();
  w.on('message', (m) => { const p = pend.get(m.id); pend.delete(m.id); p(m); }); const pide = (msg) => new Promise((ok) => { const i = ++nid; pend.set(i, ok); w.postMessage(Object.assign({ id: i }, msg)); });
  const res = await ctx.CDE_INDICE_NAV.arma({ X: ctx.CDE_EXTRACTOR, formato: 'rvt', arbol: { padre, n: padre.length, existe: (o) => o === 1 || padre[o] > 0, nombreDe: (o) => nombre.get(o) || '' }, props, envia: async (t) => { await pide({ trozo: JSON.parse(JSON.stringify(t)) }); } });
  await pide({ cierra: true }); await w.terminate();
  const q = (r, sql) => { const d = new DatabaseSync(r, { readOnly: true }); try { return d.prepare(sql).all().map(x => Object.values(x).join('|')); } finally { d.close(); } };
  const S = ['SELECT e, modelo, cat, fam, tip, niv, clase FROM elem ORDER BY e', 'SELECT nombre FROM attr ORDER BY nombre', 'SELECT a.nombre, e, v.v FROM eav JOIN attr a ON a.id = eav.a JOIN val v ON v.id = eav.v ORDER BY 1, 2, 3'];
  const dif = (a, b) => { const sb = new Set(b); return a.filter(x => !sb.has(x)); };
  const out = S.map(sql => { const A = q(r1, sql), B = q(r2, sql); return { n: [A.length, B.length], igual: A.join() === B.join(), soloServidor: dif(A, B).slice(0, 3), soloNavegador: dif(B, A).slice(0, 3) }; });
  const llenado = (r) => q(r, "SELECT a.nombre, COUNT(DISTINCT eav.e) FROM attr a LEFT JOIN eav ON eav.a = a.id AND eav.e IN (SELECT e FROM elem WHERE clase = 1) GROUP BY a.nombre ORDER BY 1");
  const r = { instancias: nInst, elementos: res.elementos, clases: q(r2, 'SELECT clase, COUNT(*) FROM elem GROUP BY clase').join(';'), comparacion: out, llenadoServidor: llenado(r1).join(';'), llenadoNavegador: llenado(r2).join(';') };
  fs.rmSync(DIR, { recursive: true, force: true }); return r;
};
