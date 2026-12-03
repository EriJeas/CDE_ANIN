/*
 * BATERIA v1.464 — «MODELOS DEO - ESTUDIOS» REESTRUCTURADO: GRAFICOS DE PARAMETROS POR FECHA DE EXTRACCION.
 *
 * Erick (13/11/2026): «necesito que se reestructure el portal de modelos, según lo indicado en la imagen, empecemos con la estructura
 * de gráficos, lo de la estructura de metrados aún lo estoy armando». Servidor REAL + Autodesk SIMULADO + navegador real:
 *   - tres columnas: «Proyectos» (izquierda, desplegable, con su ayuda), al centro «Proyectos y modelos extraídos» (Proyecto -> Modelo
 *     (Carpeta)), los botones «Gráficos de parámetros» / «Metrados» y los gráficos; a la derecha «Conteo de archivos» (desplegable);
 *   - cinco gráficos (3D, 4D, 5D, 7D y Contratista): una barra por fecha de extracción con el total de parámetros de la dimensión con
 *     valor, la línea que une lo alto de cada barra, la lista para ver un solo parámetro, el desglose al pulsar una barra y ⤢;
 *   - cada extracción deja su foto: la del servidor al terminar, la del visor la manda la página, las anteriores la primera vez;
 *   - la ventana «Dimensiones» (qué parámetros cuentan en cada gráfico): la cambia el administrador, se mueve y cambia de tamaño.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const SALIDA = fs.existsSync('/mnt/user-data/outputs') ? '/mnt/user-data/outputs' : os.tmpdir();
const srv = fs.readFileSync('server.js', 'utf8'), mo = fs.readFileSync('public/js/modelos.js', 'utf8'), pag = fs.readFileSync('public/modelos.html', 'utf8');
const ANIN = { 7: { 'ANIN_3D_Codigo': 'M-1', 'ANIN_4D_Fase': 'F1', 'ANIN_4D_Actividad': 'A-01', 'ANIN_5D_Partida': '01.01', 'ANIN_7D_Activo': 'ACT-1', 'Contratista_Empresa': 'Constructora Demo', 'A4DX_Prueba': 'x' },
  9: { 'ANIN_4D_Fase': 'F1', 'ANIN_4D_Actividad': 'A-02', 'ANIN_5D_Partida': '01.02', 'Contratista_Empresa': 'Constructora Demo' },
  13: { 'ANIN_3D_Codigo': 'P-1', 'ANIN_4D_Fase': 'F2', 'ANIN_7D_Activo': 'ACT-2' } };
function modelo() {
  // [id, padre, nombre, propiedades propias {grupo:{n:v}}, instanceof]
  const N = [
    [1, 0, 'HM-ZZ-M3-900.nwd', { Item: { Name: 'HM-ZZ-M3-900.nwd', Type: 'Archivo' } }],
    [2, 1, 'HM-AR-M3-901.nwc', { Item: { Name: 'HM-AR-M3-901.nwc', Type: 'Archivo' } }],
    [3, 2, 'NIVEL 01', { Item: { Name: 'NIVEL 01', Type: 'Capa' } }],
    [4, 3, 'Muros', { Item: { Name: 'Muros', Type: 'Categoria' } }],
    [5, 4, 'Muro basico', { Item: { Name: 'Muro basico' } }],
    [6, 5, 'M-15', { Item: { Name: 'M-15' }, 'Datos de tipo': { 'Coste': '120' } }],
    [7, 6, 'Muro basico', { 'Elemento': { 'Categoría': 'Muros', 'Familia': 'Muro basico', 'Tipo': 'M-15', 'Nivel': 'NIVEL 01', 'Marca': 'A1' }, 'Datos ANIN': ANIN[7], Item: { Name: 'Muro basico' } }, 6],
    [8, 7, 'Sólido', { Item: { Name: 'Sólido', Type: 'Geometria' } }],
    [9, 6, 'Muro basico', { 'Elemento': { 'Categoría': 'Muros', 'Familia': 'Muro basico', 'Tipo': 'M-15', 'Nivel': 'NIVEL 01', 'Marca': '' }, 'Datos ANIN': ANIN[9], Item: { Name: 'Muro basico' } }, 6],
    [10, 9, 'Sólido', { Item: { Name: 'Sólido', Type: 'Geometria' } }],
    [11, 3, 'Puertas', { Item: { Name: 'Puertas' } }],
    [12, 11, 'P-1', { Item: { Name: 'P-1' } }],
    [13, 12, 'Puerta', { 'Elemento': { 'Categoría': 'Puertas', 'Familia': 'P-1', 'Tipo': '0.90x2.10', 'Nivel': 'NIVEL 01', 'Marca': 'P01' }, 'Datos ANIN': ANIN[13], Item: { Name: 'Puerta' } }],
  ];
  return { N };
}
function comoApi() {
  const { N } = modelo(), por = new Map(N.map(x => [x[0], x]));
  const nodo = (id) => { const hs = N.filter(x => x[1] === id); const o = { objectid: id, name: por.get(id)[2] }; if (hs.length) o.objects = hs.map(h => nodo(h[0])); return o; };
  const arbol = { data: { type: 'objects', objects: [nodo(1)] } };
  const props = {};
  for (const [id, , nombre, pr, inst] of N) {
    const p = JSON.parse(JSON.stringify(pr));
    if (inst) { const t = por.get(inst)[3]; for (const g of Object.keys(t)) { p[g] = p[g] || {}; for (const k of Object.keys(t[g])) if (!(k in p[g])) p[g][k] = t[g][k]; } }
    props[id] = { objectid: id, name: nombre, properties: p };
  }
  return { arbol, props };
}
function creaSdb(archivo) {
  const { DatabaseSync } = require('node:sqlite');
  const { N } = modelo();
  const db = new DatabaseSync(archivo);
  db.exec('CREATE TABLE _objects_id (id INTEGER PRIMARY KEY, external_id BLOB, viewable_id BLOB);' +
    'CREATE TABLE _objects_attr (id INTEGER PRIMARY KEY, name TEXT, category TEXT, data_type INTEGER, data_type_context TEXT, description TEXT, display_name TEXT, flags INTEGER, display_precision INTEGER);' +
    'CREATE TABLE _objects_val (id INTEGER PRIMARY KEY, value BLOB);' +
    'CREATE TABLE _objects_eav (id INTEGER PRIMARY KEY, entity_id INTEGER, attribute_id INTEGER, value_id INTEGER);');
  const attrs = new Map(), vals = new Map();
  const attr = (g, n, flags) => { const k = g + '\u0001' + n; if (!attrs.has(k)) { attrs.set(k, attrs.size + 1); db.prepare('INSERT INTO _objects_attr (id, name, category, display_name, flags) VALUES (?,?,?,?,?)').run(attrs.size, n.toLowerCase().replace(/\s/g, '_'), g, n, flags || 0); } return attrs.get(k); };
  const val = (v) => { const k = typeof v + ':' + v; if (!vals.has(k)) { vals.set(k, vals.size + 1); db.prepare('INSERT INTO _objects_val (id, value) VALUES (?,?)').run(vals.size, v); } return vals.get(k); };
  const filas = [];
  for (const [id, padre, nombre, pr, inst] of N) {
    db.prepare('INSERT INTO _objects_id (id, external_id) VALUES (?,?)').run(id, 'ext' + id);
    filas.push([id, attr('__name__', 'name'), val(nombre)]);
    if (padre) filas.push([id, attr('__parent__', 'parent'), val(padre)]);
    if (inst) filas.push([id, attr('__instanceof__', 'instanceof_objid'), val(inst)]);
    for (const g of Object.keys(pr)) for (const n of Object.keys(pr[g])) filas.push([id, attr(g, n), val(pr[g][n])]);
  }
  for (const [id, padre] of N) if (padre) filas.push([padre, attr('__child__', 'child'), val(id)]);
  const ins = db.prepare('INSERT INTO _objects_eav (entity_id, attribute_id, value_id) VALUES (?,?,?)');
  for (const f of filas) ins.run(...f);
  db.close();
}

console.log('--- 0. Donde esta ---');
ok(pag.includes('<main id="mMain">') && pag.includes('<section id="mIzq">') && pag.includes('<section id="mCentro">') && pag.includes('<section id="mDer">') && pag.includes('id="mArbolCaja"') && pag.includes('id="mVerGraf"') && pag.includes('id="mVerMet"') && pag.includes('id="mDims"') && pag.includes('id="mConteo"') && pag.includes('id="mDimWin"'),
   'la pagina: tres columnas (proyectos | listado, botones y graficos | conteo de archivos), la ventana «Dimensiones»');
ok(srv.includes("const MDD = require('./public/js/modelos-dimensiones.js');") && srv.includes("app.get('/api/modelos/:pid/historial', requirePortal,") && srv.includes("app.post('/api/modelos/:pid/historial', requirePortal,") && srv.includes("app.put('/api/modelos/dimensiones', requirePortal,") &&
   srv.includes('try { mdHistGuarda(pid, m.k, m.nombre, { fecha: guardado.fecha,'), 'el servidor: las fotos por extraccion (la del servidor al terminar), su serie por dimension y las reglas «Dimensiones»');
ok(/modelos-dimensiones\.js\?v=547/.test(pag) && /modelos\.js\?v=547/.test(pag), 'token de cache 547');

console.log('--- 1. Las reglas de las dimensiones y las fotos (funciones puras) ---');
const MDD = require('./public/js/modelos-dimensiones.js');
ok(MDD.coincide('ANIN_4D_Fase', '4D') && MDD.coincide('Fase 4D', '4d') && !MDD.coincide('A4DX_Prueba', '4D') && !MDD.coincide('ANIN_14D', '4D') && MDD.coincide('Empresa Contratista', 'contratista') && MDD.coincide('SubContratista', 'Contratista') && MDD.coincide('Código de partida', 'codigo de'),
   'un texto corto (4D) cuenta solo como palabra suelta; uno largo (Contratista), en cualquier parte; sin mayusculas ni tildes');
// v1.465: las dimensiones salen de la librería maestra (aqui una inventada) y el contratista, de su prefijo
const LIB = { filas: [['ANIN_3D_Codigo', 3], ['ANIN_4D_Fase', 4], ['ANIN_4D_Actividad', 4], ['ANIN_5D_Partida', 5], ['ANIN_7D_Activo', 7]].map(([p, d]) => ({ p, d })) };
const cfg0 = MDD.limpia({ v: 2, dims: [{ id: 'con', prefijos: ['CONTRATISTA_'] }] });
ok(cfg0.dims.map(d => d.nombre).join() === 'Parámetros 3D,Parámetros 4D,Parámetros 5D,Parámetros 7D,Parámetros Contratista' && cfg0.dims.find(d => d.id === 'con').prefijos.join() === 'CONTRATISTA_',
   'las cinco dimensiones: 3D, 4D, 5D, 7D y Contratista (con su prefijo)');
const c1 = MDD.limpia({ dims: [{ id: '4d', contiene: ['4D', ' ', '4D', 'Fase'], agrega: ['Marca'], quita: ['ANIN_4D_Actividad'] }, { id: 'xx', contiene: ['no'] }] });
ok(c1.dims.length === 5 && c1.dims[1].contiene.join() === '4D,Fase' && MDD.esDe('Marca', c1.dims[1]) && !MDD.esDe('ANIN_4D_Actividad', c1.dims[1]) && MDD.esDe('ANIN_4D_Fase', c1.dims[1]) && c1.dims[0].contiene.join() === '',
   'la configuracion se limpia (sin repetidos ni dimensiones inventadas); se anade y se quita a mano');
const S = { MDD, Math, Date, Number, String, Array, Object, Map, Set, isNaN, JSON }; vm.createContext(S);
const { declaracion } = require('./reporte-forma');
const memoria = {};
S.leeJsonSeguro = (r, d) => (r in memoria ? JSON.parse(memoria[r]) : d); S.guardaJson = (r, x) => { memoria[r] = JSON.stringify(x); }; S.respaldo = { marca() {} }; S.fs = { mkdirSync() {} }; S.MODELOS_DIR = '/x';
vm.runInContext(['mdDiaPeru', 'mdFilasLimpias', 'mdHistGuarda', 'mdHistSerie'].map(n => declaracion(srv, n)).join('\n') + '\nconst MD_HIST_MAX = 3; const mdHistRuta = (p, k) => "/x/" + p + "__" + k + ".historial.json";', S);
ok(vm.runInContext('mdDiaPeru("2026-10-02T03:30:00Z")', S) === '2026-10-01' && vm.runInContext('mdDiaPeru("2026-10-02T15:00:00Z")', S) === '2026-10-02', 'el dia de cada extraccion es el de Peru (UTC-5): las 22:30 del 1 de octubre siguen siendo el 1');
ok(JSON.stringify(vm.runInContext('mdFilasLimpias([["A", 3], ["A", 9], ["B", -2], ["C", 99], [null, 1], "x", ["D", "2"]], 10)', S)) === '[["A",3],["B",0],["C",10],["D",2]]', 'las filas que llegan se limpian: sin repetidos, enteros entre 0 y el total');
vm.runInContext('mdHistGuarda("p", "k", "M", { fecha: "2026-09-01T15:00:00Z", total: 5, filas: [["ANIN_4D_Fase", 1], ["Marca", 2]] });' +
  'mdHistGuarda("p", "k", "M", { fecha: "2026-09-08T15:00:00Z", total: 5, filas: [["ANIN_4D_Fase", 2], ["ANIN_4D_Actividad", 1]] });' +
  'mdHistGuarda("p", "k", "M", { fecha: "2026-09-08T20:00:00Z", total: 5, filas: [["ANIN_4D_Fase", 3], ["ANIN_4D_Actividad", 2]] });', S);
let h = JSON.parse(memoria['/x/p__k.historial.json']);
ok(h.fotos.length === 2 && h.fotos[1].fecha === '2026-09-08T20:00:00Z' && h.nombres.length === 3 && h.fotos[1].v.length === 2, 'una foto por dia (la ultima del dia reemplaza a la anterior); cada nombre de parametro se guarda una sola vez');
vm.runInContext('mdHistGuarda("p", "k", "M", { fecha: "2026-09-15T15:00:00Z", total: 5, filas: [["ANIN_4D_Fase", 4]] }); mdHistGuarda("p", "k", "M", { fecha: "2026-09-22T15:00:00Z", total: 5, filas: [["ANIN_4D_Fase", 5]] });', S);
h = JSON.parse(memoria['/x/p__k.historial.json']);
ok(h.fotos.length === 3 && h.fotos[0].fecha === '2026-09-08T20:00:00Z' && h.nombres.indexOf('Marca') < 0, 'hasta el maximo de fotos (aqui 3): se van las mas antiguas, y los nombres que ya nadie usa');
const se = vm.runInContext('mdHistSerie(' + JSON.stringify(h) + ', ' + JSON.stringify(cfg0) + ', ' + JSON.stringify(LIB) + ')', S), d4 = se.dims.find(d => d.id === '4d');
ok(JSON.stringify(d4.params) === '["ANIN_4D_Actividad","ANIN_4D_Fase"]' && JSON.stringify(d4.m) === '[[2,3],[null,4],[null,5]]' && se.fotos.length === 3 && se.dims.find(d => d.id === '3d').params.length === 0,
   'la serie de una dimension: sus parametros y, por fecha, el valor de cada uno (vacio si ese dia no existia)');

(async () => {
  console.log('--- 2. El servidor real con Autodesk simulado ---');
  const sdb = path.join(os.tmpdir(), 'v464-' + Date.now() + '.sdb'); creaSdb(sdb);
  const { arbol, props } = comoApi();
  const aps = http.createServer((req, res) => {
    let b = ''; req.on('data', t => { b += t; }); req.on('end', () => {
      const u = decodeURIComponent(req.url);
      const j = (x, c, hh) => { res.writeHead(c || 200, Object.assign({ 'Content-Type': 'application/json' }, hh || {})); res.end(JSON.stringify(x)); };
      if (/^\/cdn\//.test(u)) { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(sdb).size }); return fs.createReadStream(sdb).pipe(res); }
      const m = /designdata\/([^/?]+)/.exec(req.url);
      if (/\/manifest\/[^?]*\/signedcookies$/.test(req.url)) return j({ size: fs.statSync(sdb).size, url: 'http://127.0.0.1:' + aps.address().port + '/cdn/model.sdb' }, 200, { 'Set-Cookie': ['CloudFront-Policy=p1; Path=/', 'CloudFront-Key-Pair-Id=k1; Path=/', 'CloudFront-Signature=s1; Path=/'] });
      if (/\/manifest$/.test(req.url)) return j({ status: 'success', progress: 'complete', derivatives: [{ outputType: 'svf2', status: 'success', children: [{ role: 'Autodesk.CloudPlatform.PropertyDatabase', type: 'resource', urn: 'urn:adsk.viewing:fs.file:' + m[1] + '/output/Resource/model.sdb', status: 'success' }] }] });
      if (/\/metadata$/.test(req.url)) return j({ data: { type: 'metadata', metadata: [{ name: 'Vista', role: '3d', guid: 'g1' }] } });
      if (/properties:query$/.test(req.url)) { const q = JSON.parse(b || '{}'); const col = q.query.$in.slice(1).map(id => props[id]).filter(Boolean); return j({ pagination: { offset: 0, limit: 1000, totalResults: col.length }, data: { type: 'properties', collection: col } }); }
      if (/\/metadata\/g1/.test(req.url)) return j(arbol);
      j({ error: 'no' }, 404);
    });
  });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v464-')), puerto = 47300 + Math.floor(Math.random() * 150);
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1', EXTRACTOR_RAPIDO: '1', VISOR_MAESTRO: 'MIEMBRO1:clave-m', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v464' });
  delete env.GH_TOKEN; delete env.GH_REPO; delete env.VISOR_ACCESO;
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v464.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const jar = { adm: '', miembro: '' };
  const pide = (quien, m, rt, cuerpo) => new Promise((resv) => { const q = http.request({ host: '127.0.0.1', port: puerto, path: rt, method: m, timeout: 15000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jar[quien] ? { Cookie: jar[quien] } : {}, cuerpo ? { 'Content-Type': 'application/json' } : {}) }, (x) => {
    let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { const c = (x.headers['set-cookie'] || []).map(v => v.split(';')[0]); if (c.length) jar[quien] = c.join('; '); let j = null; try { j = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j, b }); }); });
    q.on('error', (e) => resv({ s: 0, b: String(e && e.message) })); q.on('timeout', () => { q.destroy(); resv({ s: 0, b: 'timeout' }); }); if (cuerpo) q.write(JSON.stringify(cuerpo)); q.end(); });
  let listo = false; for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('adm', 'GET', '/acceso')).s === 200; }
  const ESCB = { k: 'ESCB', nombre: 'HM-ZZ-M3-900.nwd', ruta: 'Archivos de proyecto/02_SHARED/02.04_BM/NWD', version: 6, tipUrn: 'urn:adsk.wipprod:fs.file:vf.ESCB?version=6' };
  const crypto = require('crypto'), mdRuta = (pid, k) => path.join(datos, 'modelos', String(pid).replace(/[^\w.-]/g, '_') + '__' + crypto.createHash('sha1').update(String(k)).digest('hex').slice(0, 16) + '.json');
  let semilla = '';
  if (!listo) { ok(false, 'el servidor arranca'); console.log(log.slice(-1200)); }
  else {
    await pide('adm', 'POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
    await pide('adm', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
    await pide('miembro', 'POST', '/api/acceso/entrar', { codigo: 'MIEMBRO1', clave: 'clave-m' }); await pide('miembro', 'POST', '/api/__prueba/sesion-autodesk', { token: 'tk-m', nombre: 'Ana', portal: true });
    const dA = await pide('adm', 'GET', '/api/modelos/dimensiones'), dM = await pide('miembro', 'GET', '/api/modelos/dimensiones');
    if (process.env.V464_DEPURA) console.log(JSON.stringify([dA.s, dA.j, dM.s, dM.j]).slice(0, 600));
    ok(dA.s === 200 && dA.j.dims.length === 5 && dA.j.puedeEditar === true && dM.j.puedeEditar === false, '«Dimensiones»: las cinco iniciales; el administrador las puede cambiar, un miembro no');
    const pM = await pide('miembro', 'PUT', '/api/modelos/dimensiones', { dims: [{ id: '4d', contiene: ['X'] }] });
    ok(pM.s === 403 && !fs.existsSync(path.join(datos, 'modelos', 'dimensiones.json')), '   un miembro que intenta cambiarlas: 403, nada guardado');
    // v1.465: la librería maestra (inventada) y el prefijo de contratista de este modelo, como lo dejaria el administrador
    const pL = await pide('adm', 'PUT', '/api/modelos/libreria', { archivo: 'libreria-prueba.xlsx', filas: LIB.filas }), pC = await pide('adm', 'PUT', '/api/modelos/dimensiones', cfg0);
    ok(pL.s === 200 && pL.j.n === 5 && pC.s === 200, '   (la librería de prueba y el prefijo del contratista, puestos por el administrador)');
    // extracciones ANTERIORES a esta version (sin foto): su resumen guardado, con dos fechas pasadas
    fs.mkdirSync(path.join(datos, 'modelos'), { recursive: true });
    const viejo = (fecha, params) => fs.writeFileSync(mdRuta('b.p1', 'ESCB'), JSON.stringify({ pid: 'b.p1', k: 'ESCB', nombre: ESCB.nombre, ruta: ESCB.ruta, versionLeida: fecha < '2026-10' ? 4 : 5, fecha, quien: 'Ana', origen: 'api', objetos: 13, elementos: 5, params: params.map(([k, n]) => ({ k, llenos: n })), completitud: { completo: true, avisos: [] } }));
    viejo('2026-09-15T15:00:00.000Z', [['ANIN_4D_Fase', 1], ['ANIN_3D_Codigo', 1], ['Marca', 1], ['A4DX_Prueba', 1]]);
    const h1 = await pide('adm', 'GET', '/api/modelos/b.p1/historial?k=ESCB');
    viejo('2026-10-01T15:00:00.000Z', [['ANIN_4D_Fase', 2], ['ANIN_4D_Actividad', 1], ['ANIN_3D_Codigo', 1], ['ANIN_5D_Partida', 1], ['Contratista_Empresa', 1], ['Marca', 2]]);
    const h2 = await pide('adm', 'GET', '/api/modelos/b.p1/historial?k=ESCB');
    ok(h1.s === 200 && h1.j.fotos.length === 1 && h1.j.fotos[0].dia === '2026-09-15' && !h1.j.falta && h2.j.fotos.length === 2 && h2.j.fotos[1].dia === '2026-10-01',
       'una extraccion anterior a esta version queda registrada la primera vez que se abre (de su resumen guardado): 15/09 y 01/10');
    // la extraccion en el servidor (hoy) deja su foto al terminar
    const extrae = async () => { const x = await pide('adm', 'POST', '/api/modelos/b.p1/extraer', ESCB); let j = null; for (let i = 0; i < 80; i++) { await new Promise(r => setTimeout(r, 400)); j = (await pide('adm', 'GET', '/api/modelos/trabajo/' + x.j.trabajo)).j; if (j && j.estado !== 'andando') break; } return j; };
    const x1 = await extrae();
    const h3 = (await pide('adm', 'GET', '/api/modelos/b.p1/historial?k=ESCB')).j || {}, e3 = (await pide('adm', 'GET', '/api/modelos/b.p1/extraccion?k=ESCB')).j || {};
    const ll = (await pide('adm', 'GET', '/api/modelos/b.p1/llenado?k=ESCB&ambito=todos')).j || {}, llDe = (p) => (ll.filas.find(f => f.param === p) || {}).llenos;
    const dim = (H, id) => (H.dims || []).find(d => d.id === id) || {};
    ok(x1 && x1.estado === 'listo' && h3.fotos && h3.fotos.length === 3 && h3.fotos[2].fecha === e3.fecha && !h3.falta && h3.fotos[2].total === ll.total, 'la extraccion en el servidor deja su foto al terminar: 3 fechas (la de hoy con el total del llenado: ' + (h3.fotos ? h3.fotos[2].total : '?') + ' elementos)');
    console.log('     4D: ' + JSON.stringify(dim(h3, '4d')));
    ok(JSON.stringify(dim(h3, '4d').params) === '["ANIN_4D_Actividad","ANIN_4D_Fase"]' && JSON.stringify(dim(h3, '4d').m) === JSON.stringify([[null, 1], [1, 2], [llDe('ANIN_4D_Actividad'), llDe('ANIN_4D_Fase')]]) && llDe('ANIN_4D_Fase') === 3,
       '   «Parámetros 4D»: sus 2 parametros (A4DX_Prueba no es 4D) y, por fecha, sus valores: los de hoy son los del llenado (ANIN_4D_Fase: 3 elementos con valor)');
    ok(JSON.stringify(dim(h3, '3d').params) === '["ANIN_3D_Codigo"]' && JSON.stringify(dim(h3, '5d').params) === '["ANIN_5D_Partida"]' && JSON.stringify(dim(h3, '7d').params) === '["ANIN_7D_Activo"]' && JSON.stringify(dim(h3, 'con').params) === '["Contratista_Empresa"]' &&
       dim(h3, '7d').m[0][0] === null && dim(h3, '7d').m[2][0] === llDe('ANIN_7D_Activo'), '   3D, 5D, 7D y Contratista con los suyos (el 7D no existia en las fechas anteriores)');
    const x2 = await extrae(), h4 = (await pide('adm', 'GET', '/api/modelos/b.p1/historial?k=ESCB')).j || {}, e4 = (await pide('adm', 'GET', '/api/modelos/b.p1/extraccion?k=ESCB')).j || {};
    ok(x2 && x2.estado === 'listo' && h4.fotos.length === 3 && h4.fotos[2].fecha === e3.fecha && e4.fecha !== e3.fecha, 'extraer otra vez la misma version: sigue habiendo una foto por version, la de su primera extraccion (v1.469; antes, una por dia)');
    // una extraccion EN EL VISOR (su indice se calcula en el navegador): la foto la manda la pagina
    fs.writeFileSync(mdRuta('b.p1', 'KV2'), JSON.stringify({ pid: 'b.p1', k: 'KV2', nombre: 'HM-AR-M3-902.rvt', ruta: 'Archivos de proyecto/01_WIP/01.02_ARQ', versionLeida: 3, fecha: '2026-11-02T14:00:00.000Z', quien: 'Ana', origen: 'visor', objetos: 4, elementos: 4,
      indiceVisor: { version: 'vx1', trozos: 1, bytes: 10, parametros: 4, pares: 9, fecha: '2026-11-02T14:00:00.000Z', formato: 1 }, categorias: [['Muros', 4]], params: [], completitud: { completo: true, avisos: [] } }));
    const k0 = (await pide('miembro', 'GET', '/api/modelos/b.p1/historial?k=KV2')).j || {};
    const kMal = await pide('miembro', 'POST', '/api/modelos/b.p1/historial', { k: 'KV2', fecha: '2026-10-30T10:00:00.000Z', total: 4, filas: [['ANIN_4D_Fase', 3]] });
    ok(k0.falta === true && k0.fotos.length === 0 && k0.puedeRegistrar === true && k0.puedeEditar === false && kMal.s === 409, 'la del visor queda pendiente («falta»); el servidor solo acepta la foto de la extraccion vigente (otra fecha: 409)');
    const filas = [{ nombre: ESCB.nombre, ruta: ESCB.ruta, nVer: 6, fUlt: '2026-10-21T15:00:00Z', k: 'ESCB', tipUrn: ESCB.tipUrn, desc: 'Federado' },
      { nombre: 'HM-AR-M3-902.rvt', ruta: 'Archivos de proyecto/01_WIP/01.02_ARQ', nVer: 3, fUlt: '2026-10-30T15:00:00Z', k: 'KV2', tipUrn: 'urn:adsk.wipprod:fs.file:vf.KV2?version=3', desc: 'Arquitectura' },
      { nombre: 'HM-ES-M3-903.ifc', ruta: 'Archivos de proyecto/01_WIP/01.03_EST', nVer: 1, fUlt: '2026-10-28T15:00:00Z', k: 'KX3', tipUrn: 'urn:adsk.wipprod:fs.file:vf.KX3?version=1', desc: 'Estructuras' },
      { nombre: 'memoria.pdf', ruta: 'Archivos de proyecto/01_WIP/01.02_ARQ', nVer: 1, fUlt: '2026-10-20T10:00:00Z', k: 'P1' }];
    semilla = ((await pide('adm', 'POST', '/api/__prueba/censo', { filas, proys: [{ id: 'b.p1', nombre: 'P1' }], noLeidas: [], incompleto: false, urnPorRuta: { 'Archivos de proyecto/02_SHARED': 'urn:adsk.wipprod:fs.folder:co.S', [ESCB.ruta]: 'urn:adsk.wipprod:fs.folder:co.N', 'Archivos de proyecto/01_WIP/01.02_ARQ': 'urn:adsk.wipprod:fs.folder:co.A' } })).j || {}).trabajo || '';
    ok(!!semilla, 'censo de prueba sembrado (3 modelos: 2 extraidos)');
  }
  console.log('--- 3. La pagina (navegador real) ---');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v464p-'));
  fs.writeFileSync(path.join(tmp, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, SEM: semilla, SAL: SALIDA }));
  fs.writeFileSync(path.join(tmp, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys
C=json.load(open(sys.argv[1])); B=C["B"]; SEM=C["SEM"]; SAL=C["SAL"]
R={"err":[]}
PROY=json.dumps({"proyectos":[{"id":"b.p1","nombre":"100088 - HOSPITAL MODELO","hub":"h","nube":"ANIN"}],"puedeExtraer":True})
LL={"version":1,"total":4,"filas":[{"id":1,"param":"ANIN_4D_Fase","llenos":3,"valores":2,"total":4,"muestra":[],"masValores":0,"huecos":[],"pct":75},{"id":2,"param":"ANIN_5D_Partida","llenos":1,"valores":1,"total":4,"muestra":[],"masValores":0,"huecos":[],"pct":25},{"id":3,"param":"Contratista_Empresa","llenos":4,"valores":1,"total":4,"muestra":[],"masValores":0,"huecos":[],"pct":100},{"id":4,"param":"Marca","llenos":2,"valores":2,"total":4,"muestra":[],"masValores":0,"huecos":[],"pct":50}]}
def visor(rt):
  if "/extraccion?" in rt.request.url:
    r=rt.fetch(); j=r.json(); j.pop("indiceVisor", None); j["conIndice"]=True; rt.fulfill(response=r, json=j); return
  u=rt.request.url
  if "/parametros?" in u: return rt.fulfill(json={"parametros":[{"id":1,"nombre":"ANIN_4D_Fase"},{"id":2,"nombre":"ANIN_5D_Partida"},{"id":3,"nombre":"Contratista_Empresa"},{"id":4,"nombre":"Marca"}]})
  if "/tablero?" in u: return rt.fulfill(json={"total":4,"dims":{"cat":[["Muros",4]],"niv":[],"fam":[],"tip":[],"modelo":[]}})
  if "/llenado?" in u: return rt.fulfill(json=LL)
  if "/inventario?" in u: return rt.fulfill(json={"total":4,"mostradas":0,"tope":3000,"filas":[],"cols":[],"cats":[]})
  rt.continue_()
def esp(pg, js, t=20000): pg.wait_for_function(js, timeout=t)
def abre(ctx, sesion):
  for x in sesion: ctx.request.post(B+x[0], data=x[1])
  pg=ctx.new_page(); pg.on("pageerror", lambda x: R["err"].append(str(x)[:300])); pg.on("dialog", lambda d: d.accept())
  pg.route("**/api/modelos/proyectos", lambda rt: rt.fulfill(status=200, content_type="application/json", body=PROY))
  pg.route("**/api/docforma/documentos-todo*", lambda rt: rt.fulfill(status=200, content_type="application/json", body=json.dumps({"trabajo":SEM})))
  pg.route("**/api/modelos/b.p1/*?k=KV2*", visor)
  return pg
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1700,"height":1000}, device_scale_factor=2, accept_downloads=True)
  pg=abre(ctx, [["/api/acceso/admin",{"usuario":"admin","clave":"clave-de-prueba"}],["/api/__prueba/sesion-autodesk",{"token":"tk-prueba","nombre":"Erick","portal":True}]])
  q=lambda js: pg.evaluate(js)
  pg.goto(B+"/modelos"); esp(pg, "!!document.querySelector('#pLista [data-p]')", 30000)
  R["inicio"]=q("[document.getElementById('mDims').innerText, document.getElementById('mModelos').innerText, document.getElementById('mConteo').innerText, [...document.querySelectorAll('.mAyuda')].map(x=>x.closest('section').id+': '+x.innerText)]")
  def cols(): return q("(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(); const a=r('mIzq'),c=r('mCentro'),d=r('mDer'); return [Math.round(a.width),Math.round(c.width),Math.round(d.width), a.right<=c.left, c.right<=d.left, Math.abs(a.top-c.top)<2 && Math.abs(c.top-d.top)<2]})()")
  R["cols"]=cols()
  pg.click("#pLista [data-p='b.p1']"); esp(pg, "!!document.querySelector('#mModelos .mRaiz') && !!document.querySelector('#mConteo [data-dt]')", 30000); pg.wait_for_timeout(400)
  R["arbol"]=q("[document.querySelector('#mModelos .mRaiz').innerText, [...document.querySelectorAll('#mModelos .mod')].map(x=>x.innerText.replace(/\\s+/g,' ')), document.getElementById('mSoloExt').checked, !!document.querySelector('#mConteo #mConteoInfo'), document.querySelectorAll('#mConteo .kpi[data-dt]').length]")
  pg.click("#mSoloExt"); pg.wait_for_timeout(200)
  R["todos"]=q("[...document.querySelectorAll('#mModelos .mod')].map(x=>x.getAttribute('data-k'))")
  pg.click("#mSoloExt"); pg.click("#mModelos .mRaiz"); pg.wait_for_timeout(150)
  R["plegado"]=q("[document.querySelector('#mModelos .mArbol').classList.contains('cerrado'), getComputedStyle(document.querySelector('#mModelos .mHijos')).display]")
  pg.click("#mModelos .mRaiz"); pg.wait_for_timeout(150)
  pg.click("#mModelos .mod[data-k='ESCB']"); esp(pg, "document.querySelectorAll('#mDims .mDimCaja svg').length===5", 30000); pg.wait_for_timeout(600)
  R["graf"]=q("[document.querySelector('#mDimsCab').innerText, [...document.querySelectorAll('#mDims .mDimCaja')].map(c=>[c.querySelector('h2 span').textContent, c.querySelectorAll('.mDimHit').length, c.querySelectorAll('path.mDimB').length, (c.querySelector('polyline.mDimL')||{getAttribute:()=>''}).getAttribute('points').split(' ').length, [...c.querySelectorAll('select[data-dimsel] option')].map(o=>o.textContent), !!c.querySelector('[data-zoom]'), c.querySelector('.mDimFila .sub').innerText])]")
  R["rej"]=q("(()=>{const cs=[...document.querySelectorAll('#mDims .mDimCaja')].map(c=>c.getBoundingClientRect()); return [cs.length, new Set(cs.slice(0,3).map(r=>Math.round(r.top))).size, Math.round(cs[3].top)>Math.round(cs[0].top)]})()")
  R["detalle"]=q("[getComputedStyle(document.getElementById('mDetTit')).display, !!document.querySelector('#mTablero #mCab'), !!document.getElementById('mLlenado')]")
  pg.set_viewport_size({"width":1700,"height":1420}); pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(300)
  pg.screenshot(path=SAL+"/v1.464-graficos-parametros.png", full_page=False)
  pg.set_viewport_size({"width":1700,"height":1000}); pg.wait_for_timeout(200)
  # pasar por una barra: su ayuda
  hit=pg.locator("#mDims [data-caja='dim-4d'] .mDimHit").nth(2); bb=hit.bounding_box(); pg.mouse.move(bb["x"]+bb["width"]/2, bb["y"]+bb["height"]-20); pg.wait_for_timeout(200)
  R["tip"]=q("[getComputedStyle(document.getElementById('mDimTip')).display, document.getElementById('mDimTip').innerText, !!document.querySelector('#mDims [data-caja=dim-4d] path.mDimB.hov')]")
  pg.mouse.move(5,5)
  # un parametro en la lista del 4D
  pg.select_option("#mDims select[data-dimsel='4d']", "ANIN_4D_Actividad"); pg.wait_for_timeout(300)
  R["sel"]=q("[document.querySelector('#mDims select[data-dimsel=\"4d\"]').value, document.querySelector('#mDims [data-caja=dim-4d] .mDimFila .sub').innerText, [...document.querySelectorAll('#mDims [data-caja=dim-4d] .mDimHit')].map(x=>x.getAttribute('data-tip').split(String.fromCharCode(10))[2]), document.querySelector('#mDims [data-caja=dim-4d] .mBarra.on').getAttribute('data-k')]")
  # pulsar la barra de la primera fecha: el desglose de esa fecha en los cinco
  pg.locator("#mDims [data-caja='dim-5d'] .mDimHit").nth(1).click(); pg.wait_for_timeout(300)
  R["fecha"]=q("[document.querySelectorAll('#mDims .mDimP.on').length, [...document.querySelectorAll('#mDims .mDimDes > .sub:first-child')].map(x=>x.innerText.split(':')[0]), [...document.querySelectorAll('#mDims [data-caja=dim-4d] .mDimLista .mBarra')].map(x=>x.getAttribute('data-k')+'='+x.querySelector('.n').textContent)]")
  pg.click("#mDims [data-caja='dim-4d'] .mDimLista .mBarra[data-k='ANIN_4D_Fase']"); pg.wait_for_timeout(300)
  R["desglose"]=q("[document.querySelector('#mDims select[data-dimsel=\"4d\"]').value, document.querySelector('#mDims [data-caja=dim-4d] .mBarra.on').getAttribute('data-k')]")
  pg.click("#mDims [data-caja='dim-4d'] [data-dimfecha]"); pg.wait_for_timeout(250)
  R["ultima"]=q("[document.querySelectorAll('#mDims .mDimP.on').length, document.querySelector('#mDims [data-caja=dim-4d] .mDimDes > .sub:first-child').innerText.indexOf('(la última)')>=0]")
  # ver en grande: la caja se mueve a la ventana y sigue respondiendo
  pg.click("#mDims [data-caja='dim-7d'] [data-zoom]"); pg.wait_for_timeout(250)
  pg.select_option("#mZoomCuerpo select[data-dimsel='7d']", "ANIN_7D_Activo"); pg.wait_for_timeout(300)
  R["zoom"]=q("[getComputedStyle(document.getElementById('mZoom')).display, !!document.querySelector('#mZoomCuerpo [data-caja=dim-7d]'), document.querySelector('#mZoomCuerpo select[data-dimsel=\"7d\"]').value, document.getElementById('mZoomTit').textContent, getComputedStyle(document.getElementById('mZoom')).resize]")
  pg.click("#mZoomCerrar"); pg.wait_for_timeout(200)
  R["zoomFuera"]=q("[getComputedStyle(document.getElementById('mZoom')).display, !!document.querySelector('#mDims [data-caja=dim-7d]'), document.querySelector('#mDims select[data-dimsel=\"7d\"]').value]")
  with pg.expect_download() as d: pg.click("#mDimCsv")
  R["csv"]=open(d.value.path(), encoding="utf-8-sig").read().split("\n")[:14]
  # «Dimensiones»: el administrador las cambia
  pg.click("#mDimCfg"); esp(pg, "document.querySelectorAll('#mDimWin [data-ditem]').length>=6", 20000); pg.wait_for_timeout(200)
  R["win0"]=q("[getComputedStyle(document.getElementById('mDimWin')).display, getComputedStyle(document.getElementById('mDimWin')).resize, [...document.querySelectorAll('#mDimWin .mDimCfg[data-dcfg]')].map(c=>c.querySelector('b').textContent+' | '+c.querySelector('[data-dcuenta]').textContent), !!document.getElementById('mDimGuardar')]")
  pg.fill("#mDimWin input[data-dcont='3d']", "3D, Partida"); pg.wait_for_timeout(200)
  R["vista"]=q("[document.querySelector('#mDimWin [data-dcuenta=\"3d\"]').textContent, [...document.querySelectorAll('#mDimWin [data-dcuerpo=\"3d\"] [data-ditem]')].map(x=>x.getAttribute('data-n'))]")
  pg.fill("#mDimWin input[data-dcont='3d']", "3D"); pg.wait_for_timeout(150)
  pg.click("#mDimWin [data-dcuerpo='4d'] input[data-n='ANIN_4D_Actividad']"); pg.select_option("#mDimWin select[data-dagrega='con']", "Marca"); pg.wait_for_timeout(200)
  cab=pg.locator("#mDimWin .zcab").bounding_box(); pg.mouse.move(cab["x"]+60, cab["y"]+10); pg.mouse.down(); pg.mouse.move(cab["x"]+160, cab["y"]+70, steps=5); pg.mouse.up()
  R["mueve"]=[round(cab["x"]), round(pg.locator("#mDimWin").bounding_box()["x"])]
  pg.screenshot(path=SAL+"/v1.464-dimensiones.png", full_page=False)
  pg.click("#mDimGuardar"); esp(pg, "getComputedStyle(document.getElementById('mDimWin')).display==='none'", 15000); esp(pg, "!!MO.hist && !MO.hist.cargando && MO.hist.cfg && MO.hist.cfg.por", 15000); pg.wait_for_timeout(400)
  R["guardado"]=q("[[...document.querySelectorAll('#mDims select[data-dimsel=\"4d\"] option')].map(o=>o.value), [...document.querySelectorAll('#mDims select[data-dimsel=\"con\"] option')].map(o=>o.value), MO.hist.cfg.dims.find(d=>d.id==='4d').quita, MO.hist.cfg.dims.find(d=>d.id==='con').agrega]")
  # Metrados (en preparacion) y vuelta
  pg.click("#mVerMet"); pg.wait_for_timeout(150)
  R["met"]=q("[getComputedStyle(document.getElementById('mPanMet')).display, getComputedStyle(document.getElementById('mPanGraf')).display, document.getElementById('mPanMet').innerText, document.getElementById('mVerMet').classList.contains('on')]")
  pg.click("#mVerGraf"); pg.wait_for_timeout(150)
  R["graf2"]=q("[getComputedStyle(document.getElementById('mPanGraf')).display, document.getElementById('mVerGraf').classList.contains('on')]")
  # las columnas de los lados se ocultan (y vuelven)
  w0=q("document.getElementById('mCentro').getBoundingClientRect().width")
  pg.click("#mIzqOcultar"); pg.click("#mDerOcultar"); pg.wait_for_timeout(300)
  R["ocultas"]=q("[document.getElementById('mMain').classList.contains('izq-oculta'), document.getElementById('mMain').classList.contains('der-oculta'), getComputedStyle(document.getElementById('mIzq')).display, getComputedStyle(document.getElementById('mDer')).display, getComputedStyle(document.getElementById('mIzqMostrar')).display, getComputedStyle(document.getElementById('mDerMostrar')).display, localStorage.getItem('modelos.der'), Math.round(document.getElementById('mCentro').getBoundingClientRect().width)]")
  R["w0"]=w0
  pg.click("#mDerMostrar"); pg.click("#mIzqMostrar"); pg.wait_for_timeout(300)
  R["vuelven"]=cols()+[localStorage_der for localStorage_der in [q("localStorage.getItem('modelos.der')")]]
  # «Conteo de archivos» (derecha): un tipo -> sus carpetas (se agrandan) -> «Ver» un modelo: sus graficos (la foto del visor la manda la pagina)
  pg.click("#mConteo .kpi[data-dp='01_WIP'][data-dt='RVT']"); pg.wait_for_timeout(300)
  R["carpetas"]=q("[!!document.querySelector('#mConteo #mCarpetas'), [...document.querySelectorAll('#mCarpetas .mfc-tab tbody tr')].map(tr=>tr.querySelectorAll('td')[1].textContent.trim())]")
  pg.click("#mConteo [data-zoom='carpetas']"); pg.wait_for_timeout(250)
  R["zoomCarp"]=q("[getComputedStyle(document.getElementById('mZoom')).display, !!document.querySelector('#mZoomCuerpo #mCarpetas')]")
  pg.click("#mZoomCuerpo [data-ver='KV2']"); esp(pg, "MO.modelo && MO.modelo.k==='KV2' && MO.hist && !MO.hist.cargando && (MO.hist.fotos||[]).length===1", 30000); pg.wait_for_timeout(500)
  R["kv2"]=q("[getComputedStyle(document.getElementById('mZoom')).display, !!document.querySelector('#mConteo #mCarpetas'), document.querySelector('#mDimsCab').innerText, [...document.querySelectorAll('#mDims .mDimCaja')].map(c=>c.querySelector('h2 span').textContent+'='+(c.querySelector('.mDimFila .sub')||c.querySelector('.vacio')||{innerText:''}).innerText), !!document.getElementById('mDimFalta'), document.querySelector('#mModelos .mod.on').getAttribute('data-k')]")
  R["kv2hist"]=pg.evaluate("fetch('/api/modelos/b.p1/historial?k=KV2',{credentials:'include'}).then(r=>r.json()).then(j=>[j.fotos.length, j.falta, j.fotos[0]&&j.fotos[0].dia, j.fotos[0]&&j.fotos[0].total, j.dims.find(d=>d.id==='con').m[0]])")
  # modo oscuro
  pg.click("#mModelos .mod[data-k='ESCB']"); esp(pg, "document.querySelectorAll('#mDims .mDimCaja svg').length===5", 30000); pg.click("#mTema"); pg.wait_for_timeout(400)
  pg.set_viewport_size({"width":1700,"height":1420}); pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(300)
  pg.screenshot(path=SAL+"/v1.464-graficos-oscuro.png", full_page=False)
  pg.set_viewport_size({"width":1700,"height":1000})
  R["oscuro"]=q("[document.documentElement.getAttribute('data-tema'), getComputedStyle(document.querySelector('#mDims path.mDimB')).fill, getComputedStyle(document.querySelector('#mDims polyline.mDimL')).stroke]")
  pg.click("#mTema")
  # un miembro (no administrador): ve las dimensiones pero no las cambia
  ctx2=b.new_context(viewport={"width":1500,"height":950})
  pg2=abre(ctx2, [["/api/acceso/entrar",{"codigo":"MIEMBRO1","clave":"clave-m"}],["/api/__prueba/sesion-autodesk",{"token":"tk-m","nombre":"Ana","portal":True}]])
  pg2.goto(B+"/modelos"); esp(pg2, "!!document.querySelector('#pLista [data-p]')", 30000); pg2.click("#pLista [data-p='b.p1']"); esp(pg2, "!!document.querySelector('#mModelos .mod[data-k=ESCB]')", 30000)
  pg2.click("#mModelos .mod[data-k='ESCB']"); esp(pg2, "document.querySelectorAll('#mDims .mDimCaja svg').length===5", 30000); pg2.click("#mDimCfg"); pg2.wait_for_timeout(600)
  R["miembro"]=pg2.evaluate("[!!document.getElementById('mDimGuardar'), document.querySelector('#mDimWin input[data-dcont=\"4d\"]').disabled, document.querySelector('#mDimWin [data-ditem]') ? document.querySelector('#mDimWin [data-ditem]').disabled : null, /Solo el administrador las cambia/.test(document.getElementById('mDimWinCuerpo').innerText), document.getElementById('mDimCancelar').textContent]")
  pg2.keyboard.press("Escape"); pg2.wait_for_timeout(150)
  R["esc"]=pg2.evaluate("getComputedStyle(document.getElementById('mDimWin')).display")
  print(json.dumps(R)); b.close()
`);
  let r = null;
  if (listo && semilla) { try { r = JSON.parse(cp.execSync('python3 ' + path.join(tmp, 'v.py') + ' ' + path.join(tmp, 'conf.json'), { timeout: 240000 }).toString().trim().split('\n').pop()); } catch (e) { console.log(String(e.stdout || '').slice(-400) + String(e.stderr || '').slice(-1500)); } }
  if (!r) ok(false, 'la pagina abre y se recorre');
  else {
    if (process.env.V464_DEPURA) fs.writeFileSync(process.env.V464_DEPURA, JSON.stringify(r, null, 1));
    ok(!r.err.length, 'sin errores de JavaScript' + (r.err.length ? ': ' + r.err[0] : ''));
    ok(/Elige un proyecto en la columna «Proyectos»/.test(r.inicio[0]) && /Elige un proyecto/.test(r.inicio[1]) && /Elige un proyecto/.test(r.inicio[2]) && r.inicio[3].length === 2 && /^mIzq: Columna desplegable/.test(r.inicio[3][0]) && /^mDer: Columna desplegable/.test(r.inicio[3][1]),
       'al entrar, cada parte dice que hacer; las columnas de los lados dicen que son desplegables (como se ocultan y como vuelven)');
    ok(r.cols[3] && r.cols[4] && r.cols[5] && r.cols[0] >= 250 && r.cols[2] >= 300 && r.cols[1] > r.cols[2], 'tres columnas lado a lado: proyectos (' + r.cols[0] + ' px) | listado y graficos (' + r.cols[1] + ' px) | conteo de archivos (' + r.cols[2] + ' px)');
    ok(/100088 Hospital Modelo/.test(r.arbol[0]) && /3 modelo\(s\) · 2 extraído\(s\)/.test(r.arbol[0]) && r.arbol[1].length === 2 && /^NWD ?HM-ZZ-M3-900\.nwd \(…\/02\.04_BM\/NWD\) v6 extraido/.test(r.arbol[1][0]) && /^RVT ?HM-AR-M3-902\.rvt \(01_WIP\/01\.02_ARQ\) v3 extraido 2026-11-02/.test(r.arbol[1][1]) && r.arbol[2] === true,
       '«Proyectos y modelos extraídos»: Proyecto -> Modelo (Carpeta), por defecto solo los extraidos: ' + JSON.stringify(r.arbol[1]));
    ok(r.todos.join() === 'KX3,ESCB,KV2' && r.plegado[0] && r.plegado[1] === 'none', '   desmarcando «solo los extraídos» salen los 3 (para extraer el que falta); el proyecto se pliega con un clic');
    ok(r.arbol[3] && r.arbol[4] >= 15, '«Conteo de archivos» esta en la columna derecha: cuando se guardo el conteo y los tipos por carpeta');
    const g = r.graf, tit = g[1].map(c => c[0]);
    ok(tit.join() === 'Parámetros 3D,Parámetros 4D,Parámetros 5D,Parámetros 7D,Parámetros Contratista' && g[1].every(c => c[1] === 3 && c[3] === 3 && c[5]), 'cinco graficos (3D, 4D, 5D, 7D y Contratista): 3 fechas de extraccion cada uno, la linea que une lo alto de las barras y ⤢');
    ok(/3 extracción\(es\) registrada\(s\), del 15\/09\/2026 al/.test(g[0]) && JSON.stringify(g[1][1][4]) === JSON.stringify(['Todos los parámetros (2)', 'ANIN_4D_Actividad', 'ANIN_4D_Fase']) && g[1][3][2] === 1 && g[1][1][2] === 3,
       '   la cabecera dice cuantas extracciones y desde cuando; la lista del 4D desglosa sus 2 parametros; el 7D tiene barra solo hoy (antes no existia)');
    ok(/^Última \(\d\d\/\d\d\/\d{4}\): 5 · \+2 vs\. la anterior · 2 de 2 de la librería$/.test(g[1][1][6]), '   cada grafico dice su ultimo valor y cuanto cambio: «' + g[1][1][6] + '»');
    ok(r.rej[0] === 5 && r.rej[1] === 1 && r.rej[2], '   como en la imagen: tres por fila y debajo los otros dos');
    ok(r.detalle[0] !== 'none' && r.detalle[1] && r.detalle[2], 'debajo sigue el detalle de la ultima extraccion (cifras, graficos por categoria, llenado e inventario): nada se pierde');
    ok(r.tip[0] === 'block' && /^\d\d\/\d\d\/\d{4}( · versión \d+)?\n5 parámetros 4D con valor/.test(r.tip[1]) && /\+2 respecto a la extracción anterior/.test(r.tip[1]) && r.tip[2], 'al pasar por una barra: su fecha, el total, cuantos parametros y cuanto cambio (y la barra se resalta)');
    ok(r.sel[0] === 'ANIN_4D_Actividad' && /: 2 · \+1 vs\. la anterior$/.test(r.sel[1]) && /no existía/.test(r.sel[2][0]) && /^1 de 5 elementos con valor/.test(r.sel[2][1]) && r.sel[3] === 'ANIN_4D_Actividad', 'la lista del grafico deja ver un solo parametro (su valor por fecha; en la primera aun no existia)');
    ok(r.fecha[0] === 5 && r.fecha[1].every(x => /^Desglose del 01\/10\/2026 · ver la última/.test(x)) && r.fecha[2].join() === 'ANIN_4D_Fase=2 (40%),ANIN_4D_Actividad=1 (20%)', 'pulsar una barra (la del 01/10) marca esa fecha en los cinco graficos y muestra su desglose por parametro');
    ok(r.desglose[0] === 'ANIN_4D_Fase' && r.desglose[1] === 'ANIN_4D_Fase' && r.ultima[0] === 0 && r.ultima[1], '   pulsar un parametro del desglose lo elige en la lista; «ver la última» vuelve a la ultima fecha');
    ok(r.zoom[0] === 'flex' && r.zoom[1] && r.zoom[2] === 'ANIN_7D_Activo' && r.zoom[3] === 'Parámetros 7D' && r.zoom[4] === 'both' && r.zoomFuera[0] === 'none' && r.zoomFuera[1] && r.zoomFuera[2] === 'ANIN_7D_Activo',
       '⤢ lo agranda en la ventana que se mueve y cambia de tamaño, y alli la lista sigue funcionando; al cerrar vuelve a su sitio');
    const csv = r.csv.join('\n');
    ok(/"Dimensión";"Parámetro";"15\/09\/2026";"01\/10\/2026";"\d\d\/\d\d\/\d{4}"/.test(csv) && /"Parámetros 4D";"\(total de la dimensión\)";"1";"3";"5"/.test(csv) && /"Parámetros 4D";"ANIN_4D_Actividad";"";"1";"2"/.test(csv), '«Exportar CSV»: los cinco graficos por parametro y fecha');
    ok(r.win0[0] === 'flex' && r.win0[1] === 'both' && r.win0[3] && r.win0[2].join(' / ') === 'Parámetros 3D | 1 parámetro(s) de este modelo / Parámetros 4D | 2 parámetro(s) de este modelo / Parámetros 5D | 1 parámetro(s) de este modelo / Parámetros 7D | 1 parámetro(s) de este modelo / Parámetros Contratista | 1 parámetro(s) de este modelo',
       '«Dimensiones» (ventana que se mueve y cambia de tamaño): cada dimension con cuantos parametros del modelo entran');
    ok(r.vista[0] === '2 parámetro(s) de este modelo' && r.vista[1].join() === 'ANIN_3D_Codigo,ANIN_5D_Partida', '   la vista previa sigue al texto al instante («3D, Partida»: 2)');
    ok(r.mueve[1] > r.mueve[0] + 50, '   la ventana se mueve arrastrando su cabecera');
    ok(r.guardado[0].join() === ',ANIN_4D_Fase' && r.guardado[1].join() === ',Contratista_Empresa,Marca' && r.guardado[2].join() === 'ANIN_4D_Actividad' && r.guardado[3].join() === 'Marca', '   al guardar, los graficos se rehacen con las nuevas reglas (4D sin ANIN_4D_Actividad; Contratista con Marca anadido), tambien en las fechas anteriores');
    ok(r.met[0] !== 'none' && r.met[1] === 'none' && /En preparación/.test(r.met[2]) && r.met[3] && r.graf2[0] !== 'none' && r.graf2[1], '«Metrados»: en preparacion (lo estas armando); «Gráficos de parámetros» vuelve');
    ok(r.ocultas[0] && r.ocultas[1] && r.ocultas[2] === 'none' && r.ocultas[3] === 'none' && r.ocultas[4] === 'block' && r.ocultas[5] === 'block' && r.ocultas[6] === 'oculta' && r.ocultas[7] > r.w0 + 500 && r.vuelven[3] && r.vuelven[4] && !r.vuelven[6],
       'las columnas de los lados se ocultan (los graficos ganan ' + Math.round(r.ocultas[7] - r.w0) + ' px; quedan las pestanas para volver; se recuerda) y vuelven');
    ok(r.carpetas[0] && r.carpetas[1].some(x => x.indexOf('HM-AR-M3-902.rvt') === 0) && r.zoomCarp[0] === 'flex' && r.zoomCarp[1], 'en «Conteo de archivos», un tipo muestra sus carpetas, que se agrandan con ⤢');
    ok(r.kv2[0] === 'none' && r.kv2[1] && /1 extracción\(es\) registrada\(s\), del 02\/11\/2026/.test(r.kv2[2]) && !r.kv2[4] && r.kv2[5] === 'KV2' && r.kv2[3].some(x => /^Parámetros Contratista=Última \(02\/11\/2026\): 6$/.test(x)) && r.kv2[3].some(x => /^Parámetros 4D=Última \(02\/11\/2026\): 3 · 1 de 2 de la librería$/.test(x)),
       '«Ver» un modelo desde las carpetas: la ventana se cierra y salen sus graficos; su extraccion del visor quedo registrada por la pagina (Contratista: 4 + Marca 2 = 6)');
    ok(JSON.stringify(r.kv2hist) === JSON.stringify([1, false, '2026-11-02', 4, [4, 2]]), '   en el servidor: la foto del 02/11 con el total de su llenado (4 elementos)');
    ok(r.oscuro[0] === 'oscuro' && r.oscuro[1] !== 'rgb(14, 142, 163)' && /rgb/.test(r.oscuro[2]), 'en modo oscuro los graficos toman los colores del tema');
    ok(r.miembro[0] === false && r.miembro[1] === true && r.miembro[2] === true && r.miembro[3] && r.miembro[4] === 'Cerrar' && r.esc === 'none', 'un miembro ve «Dimensiones» pero no las cambia (sin «Guardar»); Escape cierra la ventana');
  }
  try { pr.kill(); } catch (e) {} try { aps.close(); } catch (e) {}
  try { fs.unlinkSync(envoltorio); } catch (e) {} try { fs.unlinkSync(sdb); } catch (e) {}
  fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(datos, { recursive: true, force: true });
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.464 EN ORDEN ==');
})();
