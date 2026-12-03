/*
 * BATERIA v1.398 — LA PRUEBA DE CAPACIDAD (capacidad.html).
 *
 * Lo que dijo Erick, despues de la v1.397 (con 5 modelos la pestana seguia cayendo; La Caleta tiene casi 90): "explicame
 * un poco mas sobre la prueba de capacidad, no quisiera que todo lo que tenemos se vaya a quedar parado por un tiempo" ...
 * "vale vayamos con eso". La prueba MIDE en su PC, con sus modelos, hasta cuantos aguanta una pestana: A) como hoy (con
 * la base de propiedades), B) solo geometria (skipPropertyDb), C) un piso (la carga selectiva de Autodesk).
 *   1. El codigo.
 *   2. Unidad: las piezas puras de capacidad.js (con lo que toma del visor: la matriz de app.js).
 *   3. El servidor REAL y el visor de Autodesk de prueba: el boton en "Memoria" (solo el administrador) abre la pagina en
 *      OTRA pestana; las carpetas; las rondas A, B y C; un modelo que no abre; Detener; cerrar la pestana a mitad; la
 *      caida DE VERDAD de la pestana (se mata su proceso) y lo que se ve al volver; y que el visor y su sesion quedan
 *      como estaban (ni sesion tocada ni aviso de caida).
 * v1.399: el Autodesk de mentira de esta bateria daba derivatives.data.id SIN codificar (el de verdad lo da en base64) y no
 * tenia la "tip" de cada archivo: por eso no se vio que la v1.398 abria cada modelo con el urn de la lista de la carpeta
 * (codificado dos veces: «Error: 400 ()» con los modelos de Erick). Ahora es como el de verdad, el visor de prueba rechaza
 * un urn que no es el de una version (urnEstricto) y la prueba pide el urn de cada modelo como el visor. Token 468.
 * v1.400: «Detener» para en el acto (el que cargaba queda anotado como detenido). Token 469.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const MB = 1048576;
const cerca = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);

(async () => {
  console.log('--- 1. El codigo ---');
  const cap = leer('public/js/capacidad.js'), pag = leer('public/capacidad.html'), idx = leer('public/index.html'), mem = leer('public/js/memoria.js');
  const srv = leer('server.js'), app = leer('public/js/app.js'), aj = leer('public/js/ajustes.js');
  const shim = (h) => (/\/\*VBIM-WS-SHIM v1\.92\*\/[^\n]*/.exec(h) || [''])[0];
  ok(fs.existsSync('public/capacidad.html') && pag.includes("x.open('GET', '/api/lmv', false);") && shim(pag) && shim(pag) === shim(idx) &&
     pag.includes("var B = '/lmv/' + encodeURIComponent(v) + '/';") && pag.includes("document.write('<scr' + 'ipt src=\"' + B + 'viewer3D.min.js\"><\\/scr' + 'ipt>');") &&
     pag.indexOf('js/memoria.js?v=548') < pag.indexOf('js/capacidad-comun.js?v=548') && pag.indexOf('js/capacidad-comun.js?v=548') < pag.indexOf('js/capacidad.js?v=548') &&
     pag.includes('Desarrollo y propiedad de Erick Torres') && pag.includes('name="copyright"'),
     'capacidad.html: la biblioteca de Autodesk por el MISMO camino que el visor (version del servidor, nuestro proxy /lmv y el arreglo del WebSocket); memoria.js, lo del visor y la prueba, con el token 471');
  const minif = leer('herramienta-minifica.js');
  ok(srv.includes("const CAPACIDAD_COMUN = ['prefiereMaestra', 'vistas3D', 'esMaestra', 'pickViewable', 'refPointUtil', 'modoDeEmplazamiento', 'matrizModeloAVisor', 'invAfin', 'aplicaPunto',\n                         'esquinasCaja', 'cajaDePuntos', 'cajaMasOffset'];") &&
     srv.includes("rf.fuentesComunes(CAPACIDAD_COMUN) + '\\n' + rf.fuentesDeArchivo('rds.js', ['rdsPlanos'])") &&
     srv.indexOf("app.get('/js/capacidad-comun.js'") > srv.indexOf('app.use(protegeEstaticos);') && srv.indexOf("app.get('/js/capacidad-comun.js'") > srv.indexOf("app.use(express.static('public', {") &&
     minif.includes("if (a === 'app.js' || a === 'llenado.js' || a === 'portada-mapa.js' || a === 'rds.js') {"),
     "server.js: /js/capacidad-comun.js sirve las MISMAS declaraciones del visor (vista de cada modelo, coordenadas compartidas, la matriz modelo->visor, las cajas; la caja de seccion de rds.js), solo con sesion; el despliegue minificado conserva la fuente de rds.js");
  ok(cap.includes("const nodo = pickViewable(doc, { vistaNombre: it.vista || '' });") && cap.includes('aabox = cajaEnModelo(k, matrizModeloAVisor(i), off, F);') &&
     cap.includes("const F = { invAfin, aplicaPunto, esquinasCaja, cajaDePuntos, cajaMasOffset };") &&
     cap.includes("usar = !!modoDeEmplazamiento(refPointUtil(aec && aec.refPointTransformation), modoFed()).usar;") && cap.includes('Autodesk.Viewing.Document.getAecModelData(doc.getRoot())') &&
     cap.includes("if (r.tipo === 'C' && typeof it.compartidas === 'boolean') usar = it.compartidas;") &&
     cap.includes('rdsPlanos(k.min, k.max, 0).map(q => new THREE.Vector4(q.x, q.y, q.z, q.w))') && cap.includes("env: 'AutodeskProduction2', api: 'streamingV2',") &&
     app.includes("env: 'AutodeskProduction2',\n    api: 'streamingV2',") && cap.includes("if (r.tipo !== 'A') op.skipPropertyDb = true;") &&
     cap.includes("op.filter = { spatial_query: { '$encloses': [{ aabox: it.aabox.slice() }] } };") && cap.includes('W.memoriaVisor.memPiezasDe(m)'),
     'capacidad.js: la vista de cada modelo la elige el visor (pickViewable), la franja va a coordenadas del archivo con la matriz del visor, se ve con su caja de seccion; B y C sin la base de propiedades; C con la carga selectiva');
  const claves = [...cap.matchAll(/const CLAVE[_A-Z]* = '([^']+)'/g)].map(m => m[1]).concat([...cap.matchAll(/CLAVE_[A-Z]+ = '([^']+)'/g)].map(m => m[1]));
  const capCodigo = cap.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');   // sin comentarios: lo que de verdad hace
  ok(claves.length >= 6 && claves.every(k => k.indexOf('pruebaCapacidad') === 0) && !/setItem\('visor_session'|ls\.set\('visor_session'|visor\.cargaPc|cargaPcEmpieza/.test(capCodigo) &&
     capCodigo.includes("ls.get('visor_session')") &&
     aj.includes("const PREFIJOS = ['visor.', 'visor_', 'vbim.', 'seguimiento_bim_v3'];") && !/^(visor\.|visor_|vbim\.)/.test('pruebaCapacidad'),
     'lo que la prueba guarda (' + [...new Set(claves)].join(', ') + ') es de este equipo: no viaja al servidor; no toca la sesion del visor ni su aviso de caida');
  ok(cap.includes('const vigiladas = new Set();') && cap.includes("if (dec === 'caida' && !(r.tab && r.tab === PEST) && ++silencios < 2) dec = 'espera';") &&
     cap.includes("if (ev && ev.key === CLAVE) { if (listoUI) vigilaTodas(); if (!corriendo) pintaTodo(); }") && cap.includes("oculta: !!(D && D.hidden)") &&
     cap.includes('if (corriendo || otraEnCurso()) { alert(') && cap.includes('relojPrep = setTimeout(botones, Math.min.apply(null, quedan) + 100);'),
     'capacidad.js: cada ronda "corriendo" de otra pestana se vigila hasta que termina o se cae (tambien las que empiezan despues); otra pestana se da por caida con dos silencios seguidos (90 s si estaba en segundo plano); no se borra ni se empieza nada con otra ronda en curso');
  const idsPag = new Set([...pag.matchAll(/id="([A-Za-z0-9_-]+)"/g)].map(m => m[1]));
  const refs = [...new Set([...cap.matchAll(/\bel\('([A-Za-z0-9_-]+)'\)/g)].map(m => m[1]))];
  const faltanIds = refs.filter(id => !idsPag.has(id) && !cap.includes('id="' + id + '"'));
  ok(refs.length > 20 && !faltanIds.length && !/(^|[^\w$])\$\('/.test(cap),
     'capacidad.html tiene cada elemento que capacidad.js usa (' + refs.length + ')' + (faltanIds.length ? ': FALTAN ' + faltanIds.join(', ') : ''));
  ok(mem.includes("const esAdmin = () => { try { return typeof ES_ADMIN !== 'undefined' && !!ES_ADMIN; } catch (e) { return false; } };") &&
     mem.includes('if (esAdmin()) h += ') && mem.includes('id="memCapacidad"') && mem.includes("W.open('/capacidad.html', '_blank', 'noopener')"),
     'memoria.js: "Prueba de capacidad" al pie de la ventana Memoria, SOLO para el administrador; se abre en OTRA pestana (noopener: su propio proceso)');
  ok(/js\/memoria\.js\?v=548/.test(idx) && /js\/app\.js\?v=548/.test(idx) && !/\?v=473/.test(idx), 'token de cache 471');

  console.log('--- 2. Unidad ---');
  const U = { console };
  U.window = U;
  vm.createContext(U);
  vm.runInContext(leer('public/js/memoria.js'), U);
  vm.runInContext(cap, U);
  const rf = require('./reporte-forma');
  vm.runInContext(rf.fuentesComunes(['invAfin', 'aplicaPunto', 'esquinasCaja', 'cajaDePuntos', 'cajaMasOffset']) + '\nthis.MAT = { invAfin, aplicaPunto, esquinasCaja, cajaDePuntos, cajaMasOffset };', U);
  const K = U.capacidad;
  const L = [{ urn: 'a', nombre: 'A.rvt', bytes: 5e8 }, { urn: 'b', nombre: 'B.rvt', bytes: 2e9 }, { urn: 'c', nombre: 'C.rvt', bytes: 5e8 }];
  const r0 = K.nuevaRonda('B', L, 'peso', 1000);
  ok(r0.estado === 'preparada' && r0.modelos.length === 3 && r0.modelos[0] !== L[0] && K.ordena(L, 'peso').map(m => m.nombre).join() === 'B.rvt,A.rvt,C.rvt' &&
     K.ordena(L, 'lista').map(m => m.nombre).join() === 'A.rvt,B.rvt,C.rvt',
     'una ronda nueva copia la lista; el orden "del mas pesado" es estable (los de igual peso, como estaban)');
  const rc = Object.assign({}, r0, { estado: 'corriendo', tab: 'p1', inicio: 1000 });
  ok(K.estadoAlVolver(rc, null, 'p1', true, 2000) === 'viva' && K.estadoAlVolver(rc, null, 'p1', false, 6000) === 'caida' &&
     K.estadoAlVolver(rc, { ronda: rc.id, t: 5000 }, 'p1', false, 5500) === 'espera' && K.estadoAlVolver(rc, { ronda: rc.id, t: 5000 }, 'p1', false, 5000 + 2 * K.LATIDO_MS + 1) === 'caida' &&
     K.estadoAlVolver(rc, { ronda: rc.id, t: 5000 }, 'p2', false, 9000) === 'espera' && K.estadoAlVolver(rc, { ronda: rc.id, t: 5000 }, 'p2', false, 5000 + K.PARADA_MS + 1) === 'caida' &&
     K.estadoAlVolver(rc, { ronda: 'otra', t: 99999 }, 'p2', false, 1000 + K.PARADA_MS + 1) === 'caida' &&
     K.estadoAlVolver(rc, { ronda: rc.id, t: 5000, oculta: true }, 'p2', false, 5000 + K.PARADA_MS + 1) === 'espera' &&
     K.estadoAlVolver(rc, { ronda: rc.id, t: 5000, oculta: true }, 'p2', false, 5000 + K.PARADA_OCULTA_MS + 1) === 'caida' && K.estadoAlVolver(Object.assign({}, rc, { estado: 'terminada' }), null, 'p1', false, 2000) === 'nada',
     'al volver: la que contesta sigue viva; la MISMA pestana recargada tras caerse, caida en cuanto su latido lleva 2 tiempos parado (una pestana duplicada con la ronda viva y ocupada, espera); otra pestana: con el latido parado mas de ' + (K.PARADA_MS / 1000) + ' s (' + (K.PARADA_OCULTA_MS / 1000) + ' s si estaba en segundo plano: el navegador frena sus relojes), caida; reciente, se espera');
  const v = (a, b) => K.veredictoCorte(a, b);
  ok(v({ geo: 100 }, { geo: 30 }).tipo === 'corto' && cerca(v({ geo: 100 }, { geo: 30 }).pct, 0.3) && v({ geo: 100 }, { geo: 97 }).tipo === 'todo' && v({ geo: 100 }, { geo: 0 }).tipo === 'nada' &&
     v({ geo: null, piezas: 50 }, { geo: null, piezas: 10 }).tipo === 'corto' && v({ conGeo: 40, piezas: 50 }, { conGeo: 40, piezas: 50 }).tipo === 'todo' &&
     v(null, { geo: 3 }).tipo === 'sin-dato' && v({ geo: 9 }, { estado: 'error' }).tipo === 'error' && v({ piezas: 50 }, { piezas: 50 }).tipo === 'sin-dato' &&
     v({ geo: 100 }, { geo: 100, sinFiltro: true }).tipo === 'sin-filtro',
     'el corte de la ronda C se juzga por la geometria (o las piezas con geometria, o las piezas): corto, no corto (95% o mas), no trajo nada; si solo las piezas dicen "todo", no se puede saber; sin franja calculada, "sin filtro"');
  // la franja a coordenadas del archivo: con la inversa de la matriz modelo->visor de app.js (giro, escala y traslado)
  const ang = 0.6, s = 0.3048, M = [s * Math.cos(ang), s * Math.sin(ang), 0, 0, -s * Math.sin(ang), s * Math.cos(ang), 0, 0, 0, 0, s, 0, 1234.5, -987.25, 42, 1];
  const caja = { min: { x: 1000, y: -1200, z: 40 }, max: { x: 1300, y: -900, z: 45 } };
  const aab = K.cajaEnModelo(caja, M, null, U.MAT);
  let fuera = 0, dentro = 0;
  for (let i = 0; i < 4000; i++) {
    const p = { x: aab[0] + Math.random() * (aab[3] - aab[0]), y: aab[1] + Math.random() * (aab[4] - aab[1]), z: aab[2] + Math.random() * (aab[5] - aab[2]) };
    const q = U.MAT.aplicaPunto(M, p);
    const enCaja = q.x >= caja.min.x && q.x <= caja.max.x && q.y >= caja.min.y && q.y <= caja.max.y && q.z >= caja.min.z && q.z <= caja.max.z;
    if (enCaja) dentro++;
  }
  // y al reves: todo punto de la caja del visor, llevado al archivo, cae en la caja pedida a Autodesk
  for (let i = 0; i < 4000; i++) {
    const q = { x: caja.min.x + Math.random() * 300, y: caja.min.y + Math.random() * 300, z: caja.min.z + Math.random() * 5 };
    const p = U.MAT.aplicaPunto(U.MAT.invAfin(M), q);
    if (!(p.x >= aab[0] - 1e-6 && p.x <= aab[3] + 1e-6 && p.y >= aab[1] - 1e-6 && p.y <= aab[4] + 1e-6 && p.z >= aab[2] - 1e-6 && p.z <= aab[5] + 1e-6)) fuera++;
  }
  const sinM = K.cajaEnModelo(caja, null, { x: 10, y: 20, z: 30 }, U.MAT);
  ok(aab && fuera === 0 && dentro > 0 && cerca(aab[2], (40 - 42) / s, 1e-6) && cerca(aab[5], (45 - 42) / s, 1e-6) &&
     JSON.stringify(sinM) === JSON.stringify([1010, -1180, 70, 1310, -880, 75]),
     'la franja en coordenadas DEL ARCHIVO (las del filtro de Autodesk), con las piezas del visor (invAfin, esquinasCaja, cajaDePuntos, cajaMasOffset): con la inversa de su matriz (giro, pies, traslado) envuelve toda la franja; sin matriz, se suma el globalOffset');
  const base = { globalOffset: { x: 1, y: 2, z: 3 }, unidad: 'ft' };
  const oA0 = K.opcionesDe({ tipo: 'A' }, 0, null, {}, false), oA0c = K.opcionesDe({ tipo: 'A' }, 0, null, {}, true), oA1 = K.opcionesDe({ tipo: 'A' }, 1, base, {}, true), oB1 = K.opcionesDe({ tipo: 'B' }, 1, base, {}, false);
  const oC0 = K.opcionesDe({ tipo: 'C' }, 0, base, { aabox: [1, 2, 3, 4, 5, 6] }, false);
  ok(JSON.stringify(oA0) === '{}' && JSON.stringify(oA0c) === '{"applyRefPoint":true}' && oA1.applyRefPoint === true && !oB1.applyRefPoint && oA1.keepCurrentModels && oA1.applyScaling === 'ft' && oA1.globalOffset.z === 3 && !oA1.skipPropertyDb &&
     oB1.skipPropertyDb === true && !oB1.filter && oC0.skipPropertyDb === true && !oC0.keepCurrentModels && oC0.globalOffset.x === 1 && !oC0.applyScaling &&
     JSON.stringify(oC0.filter) === '{"spatial_query":{"$encloses":[{"aabox":[1,2,3,4,5,6]}]}}',
     'las opciones de carga, como las del visor: coordenadas compartidas solo si el modelo trae punto base util; A con la base de propiedades; B y C sin ella; todos con el desplazamiento y la unidad del primero; C con la caja de su franja');
  const rA = Object.assign(K.nuevaRonda('A', L, 'lista', 2000), { estado: 'caida', inicio: 2000, cargando: { i: 2, nombre: 'C.rvt', bytes: 5e8 },
    filas: [{ i: 1, nombre: 'A.rvt', urn: 'a', bytes: 5e8, acum: 5e8, piezas: 100, geo: 4e7, ms: 3200, estado: 'ok' }, { i: 2, nombre: 'B.rvt', urn: 'b', bytes: 2e9, acum: 2.5e9, piezas: 300, geo: 1.2e8, ms: 9000, estado: 'ok' }] });
  const rC = Object.assign(K.nuevaRonda('C', L.slice(0, 2), 'lista', 3000), { estado: 'terminada', inicio: 3000, compara: rA.id, franja: { desde: 4, hasta: 8 },
    filas: [{ i: 1, nombre: 'A.rvt', urn: 'a', bytes: 5e8, acum: 5e8, piezas: 30, geo: 1.2e7, ms: 1000, estado: 'ok' }, { i: 2, nombre: 'B.rvt', urn: 'b', bytes: 2e9, acum: 2.5e9, piezas: 300, geo: 1.19e8, ms: 1000, estado: 'ok' }] });
  const T = K.textoResultados([rA, rC], { nav: 'Microsoft Edge 141', ram: 8, nucleos: 12, limiteJs: 4294705152 });
  ok(/Equipo: Microsoft Edge 141 · RAM 8 GB o más/.test(T) && /Ronda A — Con la base de propiedades/.test(T) && T.indexOf('Ronda C') < T.indexOf('Ronda A') && /SE CAYÓ cargando el 3\.º modelo: «C\.rvt»/.test(T) &&
     /3\tC\.rvt\t477 MB\t\t\t\t\tAQUÍ SE CAYÓ/.test(T) && /franja de 4\.00 a 8\.00 m/.test(T) && /\tEn la ronda A\tCorte/.test(T) && /\tcortó \(30%\)/.test(T) && /\tno cortó \(trajo casi todo\) \(99%\)/.test(T),
     '"Copiar resultados": el equipo, cada ronda (la mas reciente primero), la fila donde se cayo y, en la C, su comparacion con la ronda de la que salio');

  console.log('--- 3. El servidor REAL y el visor ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v399-')), puerto = 42800 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const ver = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v;
  const MOD = { ARQ01: ['100022-ARQ-01.rvt', 1015, 3], ARQ02: ['100022-ARQ-02.rvt', 300, 2], MEC01: ['100022-MEC-01.rvt', 310, 4], EME01: ['100022-EME-01.rvt', 1520, 5], ROTO01: ['100022-ROTO-01.rvt', 50, 1] };
  const item = (lin) => ({ type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin, attributes: { displayName: MOD[lin][0] }, relationships: { tip: { data: { type: 'versions', id: ver(lin, MOD[lin][2]) } } } });
  const version = (lin) => ({ type: 'versions', id: ver(lin, MOD[lin][2]), attributes: { displayName: MOD[lin][0], versionNumber: MOD[lin][2], storageSize: Math.round(MOD[lin][1] * MB), lastModifiedTime: '2026-10-01T10:00:00Z' },
    relationships: { item: { data: { type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin } }, derivatives: { data: { type: 'derivatives', id: b64(ver(lin, MOD[lin][2])) } } } });   // v1.399: como el de verdad, ya en base64
  const carpeta = (id, nombre) => ({ type: 'folders', id: 'urn:adsk.wipprod:fs.folder:co.' + id, attributes: { name: nombre, displayName: nombre } });
  const pdf = { type: 'items', id: 'urn:adsk.wipprod:dm.lineage:LEEME', attributes: { displayName: 'LEEME.pdf' }, relationships: { tip: { data: { type: 'versions', id: ver('LEEME', 1) } } } };
  const pdfV = { type: 'versions', id: ver('LEEME', 1), attributes: { displayName: 'LEEME.pdf', versionNumber: 1, storageSize: 2 * MB }, relationships: { item: { data: { id: 'urn:adsk.wipprod:dm.lineage:LEEME' } } } };
  const CARPETAS = {
    TOP: { data: [carpeta('ARQ', '01 ARQUITECTURA'), carpeta('INST', '02 INSTALACIONES'), pdf], included: [pdfV] },
    ARQ: { data: [item('ARQ01'), item('ARQ02')], included: [version('ARQ01'), version('ARQ02')] },
    INST: { data: [carpeta('ELEC', 'ELECTRICAS'), item('MEC01')], included: [version('MEC01')] },
    ELEC: { data: [item('EME01'), item('ROTO01')], included: [version('EME01'), version('ROTO01')] },
  };
  const pedidos = [];
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    pedidos.push(u);
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects/b.p2/topFolders') return j({ data: [carpeta('TOP', 'Project Files')], links: {} });
    const m = /^\/data\/v1\/projects\/b\.p2\/folders\/urn:adsk\.wipprod:fs\.folder:co\.(\w+)\/contents$/.exec(u);
    if (m && CARPETAS[m[1]]) return j(Object.assign({ links: {} }, CARPETAS[m[1]]));
    const tip = /^\/data\/v1\/projects\/b\.p2\/items\/urn:adsk\.wipprod:dm\.lineage:(\w+)\/tip$/.exec(u);   // v1.399: la ultima version (la ruta del visor)
    if (tip && MOD[tip[1]]) return j({ data: version(tip[1]) });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v399.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const nav = { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' };
    const dFED = { id: IFED, name: 'MD-FED-100022.nwd', urn: b64(VFED), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2', storageSize: 1536 * MB };
    const SES = JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [dFED], nav });
    // los modelos de la prueba: piezas en 3 pisos de 4 m y "altos" que los atraviesan; colocados con una matriz (giro de 90 grados, escala 0,5, traslado)
    const MATRIZ = [0, 0.5, 0, 0, -0.5, 0, 0, 0, 0, 0, 0.5, 0, 100, 200, 10, 1];
    const PRUEBA = [{ clave: 'ARQ01', piezas: 120, pisos: 3, altos: 2 }, { clave: 'ARQ02', piezas: 60, pisos: 3 }, { clave: 'MEC01', piezas: 45, pisos: 3, altos: 1 }, { clave: 'EME01', piezas: 90, pisos: 3 }];
    const OPC = { modelosPrueba: PRUEBA, bytesPorPieza: 40000, matriz: MATRIZ, docFalla: ['ROTO01'], urnEstricto: true };   // v1.399: urnEstricto, como el de verdad
    const sel4 = ['ARQ01', 'ARQ02', 'MEC01', 'EME01'].map(l => ({ urn: b64(ver(l, MOD[l][2])), nombre: MOD[l][0], bytes: Math.round(MOD[l][1] * MB) }));
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES, OPC, OPC_LENTO: Object.assign({}, OPC, { msGeometria: 1500 }),
      SEL4: JSON.stringify(sel4), CAP: process.env.V399_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,subprocess,os,signal
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
def mata_renderers_propios():
  # SIGKILL a los procesos de pagina que cuelgan de ESTA prueba (no de otras que corran a la vez)
  filas=subprocess.run(["ps", "-eo", "pid=,ppid=,args="], capture_output=True, text=True).stdout.splitlines()
  procs=[]
  for l in filas:
    partes=l.split(None, 2)
    if len(partes) >= 2: procs.append((int(partes[0]), int(partes[1]), partes[2] if len(partes) > 2 else ""))
  desc={os.getpid()}; cambio=True
  while cambio:
    cambio=False
    for pid, ppid, a in procs:
      if ppid in desc and pid not in desc: desc.add(pid); cambio=True
  n=0
  for pid, ppid, a in procs:
    if pid in desc and "--type=renderer" in a:
      try: os.kill(pid, signal.SIGKILL); n+=1
      except Exception: pass
  return n
R={"err":[], "dialogos":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
def dialogo(d):
  R["dialogos"].append(d.type + ": " + d.message[:600])
  try: d.accept()
  except Exception: pass
def pagina(cc):
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return pg
def contexto(b, opc, quien, admin):
  cc=b.new_context(viewport={"width":1500,"height":900}, permissions=["clipboard-read", "clipboard-write"])
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
  cc.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  if admin: cc.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  else: cc.request.post(B+"/api/acceso/entrar", data={"codigo":quien+"@anin.gob.pe","clave":"Clave12345"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  return cc, pagina(cc)
RONDAS="() => { try { return JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []; } catch (e) { return []; } }"
ULTIMA="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); return r[r.length - 1] || null; } catch (e) { return null; } }"
FIN="t => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); const u = r[r.length - 1]; return !!(u && u.tipo === t && u.estado === 'terminada' && window.capacidad && window.capacidad._estado().corriendo === null); } catch (e) { return false; } }"
LISTO="() => !!(typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0)"
CANARIOS="() => Object.keys(localStorage).filter(k => k.indexOf('visor.cargaPc.') === 0).length"
def carpeta_lista(pg):
  return pg.evaluate("() => [...document.querySelectorAll('#capCarpeta .capFila')].map(x => x.innerText.trim())")
def entra_en(pg, nombre):
  pg.evaluate("n => { const d = [...document.querySelectorAll('#capCarpeta [data-carpeta]')].find(x => x.innerText.indexOf(n) >= 0); d.click(); }", nombre)
  espera(pg, "n => !document.querySelector('#capCarpeta').innerText.includes('Leyendo') && document.getElementById('capRuta').innerText.indexOf(n) >= 0", 15000, nombre)
  pg.wait_for_timeout(200)
def ronda(pg, t):
  pg.evaluate("t => { document.querySelector('input[name=capRonda][value=' + t + ']').checked = true; }", t)
  pg.click("#capEmpieza")
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ce=b.new_context()
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    R["invita"]=ce.request.post(B+"/api/acceso/invitar", data={"correo":"nora@anin.gob.pe","nombre":"nora","clave":"Clave12345"}).status
    # ===== K1) el administrador: el boton en "Memoria" abre la prueba en OTRA pestana =====
    ca, pv = contexto(b, C["OPC"], "erick", True)
    pv.goto(B+"/acceso")
    pv.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pv.goto(B+"/?entrar=1&interfaz=nueva")
    R["K1_t"]=espera(pv, LISTO, 90000)
    R["K1_sesAntes"]=pv.evaluate("() => localStorage.getItem('visor_session')")
    pv.click("#btnMemoria")
    espera(pv, "() => !!document.getElementById('memCapacidad')", 15000)
    R["K1_boton"]=pv.evaluate("() => { const b = document.getElementById('memCapacidad'); return b ? { texto: b.textContent, visible: b.offsetWidth > 0, pie: b.closest('#memTabla') !== null } : null; }")
    if CAP:
      try:
        pv.evaluate("() => { const b = document.getElementById('memCapacidad'); b.style.outline = '3px solid #f5a623'; b.style.outlineOffset = '2px'; }")
        pv.locator("#memPanel").screenshot(path=CAP+"/v1.398-memoria.png")
        pv.evaluate("() => { const b = document.getElementById('memCapacidad'); b.style.outline = ''; b.style.outlineOffset = ''; }")
      except Exception as x: R["err"].append("foto0: "+str(x)[:120])
    with ca.expect_page() as nueva:
      pv.click("#memCapacidad")
    pc=nueva.value
    pc.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pc.url or ""))[:420]))
    pc.on("dialog", dialogo)
    pc.wait_for_load_state()
    R["K1_url"]=pc.url
    R["K1_opener"]=pc.evaluate("() => window.opener === null")
    # ===== K2) las carpetas: Forma > el proyecto > sus carpetas, con el peso de cada modelo =====
    espera(pc, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length > 0", 20000)
    R["K2_hub"]=pc.evaluate("() => [document.getElementById('capHub').selectedOptions[0].text, document.getElementById('capProyecto').selectedOptions[0].text]")
    R["K2_raiz"]=carpeta_lista(pc)
    entra_en(pc, "Project Files")
    R["K2_top"]=carpeta_lista(pc)
    entra_en(pc, "01 ARQUITECTURA")
    R["K2_arq"]=carpeta_lista(pc)
    pc.evaluate("() => { const c = [...document.querySelectorAll('#capCarpeta [data-modelo]')][0]; c.checked = true; c.dispatchEvent(new Event('change')); }")
    espera(pc, "() => /^1 modelo/.test(document.getElementById('capCuentaSel').innerText)", 15000)
    R["K2_uno"]=pc.evaluate("() => document.getElementById('capCuentaSel').innerText")
    pc.click("#capAgregaCarpeta")
    espera(pc, "() => /^2 modelo/.test(document.getElementById('capCuentaSel').innerText) && /Se agreg/.test(document.getElementById('capAvisoSel').innerText)", 15000)
    R["K2_dos"]=pc.evaluate("() => document.getElementById('capCuentaSel').innerText")
    pc.evaluate("() => { document.querySelector('#capRuta [data-ruta=\"0\"]').click(); }")
    espera(pc, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length === 2", 15000)
    entra_en(pc, "02 INSTALACIONES")
    pc.click("#capAgregaTodo")
    espera(pc, "() => /Se agregaron 3 modelo/.test(document.getElementById('capAvisoSel').innerText)", 20000)
    R["K2_arbol"]=pc.evaluate("() => document.getElementById('capAvisoSel').innerText")
    R["K2_urns"]=pc.evaluate("() => JSON.parse(localStorage.getItem('pruebaCapacidad.seleccion') || '[]')")
    pc.wait_for_timeout(2800)
    R["K2_sel"]=pc.evaluate("() => ({ cuenta: document.getElementById('capCuentaSel').innerText, lista: [...document.querySelectorAll('#capSeleccion .capFila .n')].map(x => x.innerText) })")
    # ===== K3) ronda A (como hoy): de uno en uno, con la pestana limpia; el que no abre se anota y se sigue =====
    nd=len(R["dialogos"])
    ronda(pc, "A")
    R["K3_t"]=espera(pc, FIN, 60000, "A")
    R["K3_dlg"]=R["dialogos"][nd:]
    R["K3_ronda"]=pc.evaluate(ULTIMA)
    R["K3_cargas"]=pc.evaluate("() => window.__visorFalso.opcionesCarga || []")
    R["K3_tabla"]=pc.evaluate("() => ({ filas: document.querySelectorAll('#capResultado tbody tr').length, estado: document.getElementById('capEstado').innerText })")
    R["K3_visores"]=pc.evaluate("() => window.__visorFalso.viewers")
    # ===== K4) ronda B (solo geometria): sin la base de propiedades =====
    ronda(pc, "B")
    R["K4_t"]=espera(pc, FIN, 60000, "B")
    R["K4_ronda"]=pc.evaluate(ULTIMA)
    R["K4_cargas"]=pc.evaluate("() => window.__visorFalso.opcionesCarga || []")
    # ===== K5) ronda C (un piso): la franja se ve con la caja de seccion y se pide a Autodesk en coordenadas del archivo =====
    espera(pc, "() => !!document.getElementById('capEmpiezaC')", 10000)
    R["K5_alto"]=pc.evaluate("() => document.getElementById('capC').innerText")
    pc.evaluate("() => { document.getElementById('capDesde').value = '1.9'; document.getElementById('capHasta').value = '3.6'; }")
    pc.click("#capVerFranja")
    R["K5_corte"]=pc.evaluate("() => (window.__visorFalso.cortes || []).slice(-1)[0] || null")
    if CAP:
      try: pc.screenshot(path=CAP+"/v1.398-capacidad.png")
      except Exception as x: R["err"].append("foto1: "+str(x)[:120])
    nd=len(R["dialogos"])
    pc.click("#capEmpiezaC")
    R["K5_t"]=espera(pc, FIN, 60000, "C")
    R["K5_dlg"]=R["dialogos"][nd:]
    R["K5_ronda"]=pc.evaluate(ULTIMA)
    R["K5_cargas"]=pc.evaluate("() => window.__visorFalso.opcionesCarga || []")
    R["K5_cortes"]=pc.evaluate("() => (window.__visorFalso.cortes || []).slice(-1)[0] || null")
    R["K5_tabla"]=pc.evaluate("() => [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))")
    R["K5_rondas"]=pc.evaluate(RONDAS)
    # copiar los resultados
    nd=len(R["dialogos"])
    pc.click("#capCopia")
    pc.wait_for_timeout(600)
    R["K5_copia"]=R["dialogos"][nd:]
    try: R["K5_portapapeles"]=pc.evaluate("() => navigator.clipboard.readText()")
    except Exception as x: R["K5_portapapeles"]="(no se pudo leer: " + str(x)[:80] + ")"
    if CAP:
      try: pc.screenshot(path=CAP+"/v1.398-capacidad-C.png")
      except Exception as x: R["err"].append("foto2: "+str(x)[:120])
    # el visor sigue como estaba: su sesion intacta y sin aviso de caida
    R["K5_visor"]=pv.evaluate("() => ({ ses: localStorage.getItem('visor_session'), canarios: Object.keys(localStorage).filter(k => k.indexOf('visor.cargaPc.') === 0).length, modelos: models.length })")
    # el servidor dio lo del visor tal cual (la pagina lo recibio)
    R["K5_comun"]=pc.evaluate("() => fetch('/js/capacidad-comun.js').then(r => r.text())")
    # ===== K6) quien NO es administrador: ni el boton ni la pagina =====
    cn, pn = contexto(b, C["OPC"], "nora", False)
    pn.goto(B+"/acceso")
    pn.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pn.goto(B+"/?entrar=1&interfaz=nueva")
    R["K6_t"]=espera(pn, LISTO, 90000)
    pn.click("#btnMemoria")
    espera(pn, "() => !!document.getElementById('memTabla') && document.getElementById('memTabla').innerText.length > 20", 15000)
    R["K6_boton"]=pn.evaluate("() => !!document.getElementById('memCapacidad')")
    pn.goto(B+"/capacidad.html")
    espera(pn, "() => !document.getElementById('capNoAdmin').classList.contains('hidden')", 15000)
    R["K6_pagina"]=pn.evaluate("() => ({ txt: document.getElementById('capNoAdmin').innerText, oculto: document.getElementById('capTodo').classList.contains('hidden'), visores: (window.__visorFalso || {}).viewers || 0 })")
    cn.close()
    # ===== K7) Detener, cerrar la pestana a mitad y la caida DE VERDAD (con la geometria lenta: 1,5 s por modelo) =====
    cl, pl = contexto(b, C["OPC_LENTO"], "erick2", True)
    pl.goto(B+"/acceso")
    pl.evaluate("s => localStorage.setItem('pruebaCapacidad.seleccion', s)", C["SEL4"])
    pl.goto(B+"/capacidad.html")
    espera(pl, "() => document.querySelectorAll('#capSeleccion .capFila .n').length === 4", 15000)
    ronda(pl, "B")
    espera(pl, "() => { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []).slice(-1)[0]; return !!(r && r.estado === 'corriendo' && r.filas.length >= 1); }", 30000)
    pl.click("#capDetiene")
    R["K7_detTxt"]=pl.evaluate("() => document.getElementById('capDetiene').innerText")
    espera(pl, "() => { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []).slice(-1)[0]; return !!(r && r.estado === 'detenida'); }", 30000)
    R["K7_detenida"]=pl.evaluate(ULTIMA)
    # cerrar (ir a otra pagina) a mitad: "se interrumpio"
    ronda(pl, "B")
    espera(pl, "() => { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []).slice(-1)[0]; return !!(r && r.estado === 'corriendo' && r.cargando); }", 30000)
    pl.goto(B+"/acceso")
    pl.goto(B+"/capacidad.html")
    espera(pl, "() => /interrumpi/.test(document.getElementById('capEstado').innerText)", 15000)
    R["K7_interrumpida"]=pl.evaluate("() => ({ r: (" + ULTIMA + ")(), txt: document.getElementById('capEstado').innerText })")
    # la caida de verdad: se mata el proceso de la pagina mientras carga el 3.er modelo (como "Out of Memory": sin pagehide)
    ronda(pl, "B")
    espera(pl, "() => { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []).slice(-1)[0]; return !!(r && r.estado === 'corriendo' && r.cargando && r.cargando.i === 2); }", 40000)
    R["K7_antes"]=pl.evaluate(ULTIMA)
    R["K7_cayo"]=[]
    pl.on("crash", lambda x: R["K7_cayo"].append(1))
    R["K7_matados"]=mata_renderers_propios()
    time.sleep(1.5)
    # al volver a abrirla desde OTRA pestana: su latido aun es reciente (puede estar ocupada): espera; en cuanto lleva parado
    # mas de 12 s, se marca la caida con la fila donde se cayo
    pz=pagina(cl)
    pz.goto(B+"/capacidad.html")
    espera(pz, "() => !!(window.capacidad) && document.getElementById('capCuentaSel').innerText.length > 0", 15000)
    pz.wait_for_timeout(700)
    R["K7_bloqueado"]=pz.evaluate("() => ({ dis: document.getElementById('capEmpieza').disabled, tit: document.getElementById('capEmpieza').title })")
    R["K7_t"]=espera(pz, "() => /SE CAY/.test(document.getElementById('capEstado').innerText)", 40000)
    pz.wait_for_timeout(300)
    R["K7_libre"]=pz.evaluate("() => document.getElementById('capEmpieza').disabled")
    R["K7_caida"]=pz.evaluate("() => ({ r: (" + ULTIMA + ")(), txt: document.getElementById('capEstado').innerText, filas: [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' ')), latido: localStorage.getItem('pruebaCapacidad.latido') })")
    # y el visor, abierto despues en este navegador, no lo toma como una caida suya
    nd=len(R["dialogos"])
    pz.goto(B+"/?entrar=1&interfaz=nueva")
    pz.wait_for_timeout(4000)
    R["K7_visor"]={ "dlg": R["dialogos"][nd:], "canarios": pz.evaluate(CANARIOS) }
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 900000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) try {
    const Q = RB;
    const seccion = (nombre, f) => { try { f(); } catch (e) { ok(false, 'las comprobaciones del escenario ' + nombre + ' se cortaron (falta lo suyo): ' + ((e && e.message) || e)); } };
    if (process.env.V399_DEBUG) fs.writeFileSync(process.env.V399_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    const PZ = { ARQ01: 122, ARQ02: 60, MEC01: 46, EME01: 90 };   // piezas = elementos + "altos"
    const nombres = ['100022-ARQ-01.rvt', '100022-ARQ-02.rvt', '100022-MEC-01.rvt', '100022-EME-01.rvt'];
    seccion('K1-K2', () => {
      const bt = Q.K1_boton || {};
      ok(Q.invita === 200 && Q.K1_t != null && bt.texto === 'Prueba de capacidad' && bt.visible && bt.pie && /\/capacidad\.html$/.test(Q.K1_url || '') && Q.K1_opener === true,
         'EL ADMINISTRADOR: en el visor, "Memoria" › "Prueba de capacidad" (al pie de la ventana) abre la prueba en OTRA pestana, sin lazo con la del visor');
      const top = (Q.K2_top || []).join(' | '), arq = (Q.K2_arq || []).join(' | ');
      ok(JSON.stringify(Q.K2_hub) === '["ANIN","100022-HOSPITAL LA CALETA"]' && (Q.K2_raiz || []).some(x => /Project Files/.test(x)) &&
         /01 ARQUITECTURA/.test(top) && /02 INSTALACIONES/.test(top) && /1 archivo\(s\) que no son modelos 3D/.test(top) && /100022-ARQ-01\.rvt/.test(arq) && /1,015 MB/.test(arq) && /300 MB/.test(arq),
         'LAS CARPETAS: la cuenta y el proyecto de tu ultima sesion del visor; carpetas de Forma con el peso de cada modelo (' + arq + '); lo que no es modelo 3D se cuenta aparte');
      const s = Q.K2_sel || {};
      ok(/^1 modelo/.test(Q.K2_uno || '') && /^2 modelo/.test(Q.K2_dos || '') && /Se agregaron 3 modelos de 2 carpetas\./.test(Q.K2_arbol || '') &&
         /5 modelo\(s\)/.test(s.cuenta || '') && /3\.12 GB de archivos/.test(s.cuenta || '') && (s.lista || []).length === 5 && (s.lista || [])[4] === '100022-ROTO-01.rvt',
         '   marcar uno, "Agregar los de esta carpeta" y "Agregar esta carpeta y sus subcarpetas" (recorre ELECTRICAS): 5 modelos, 3.12 GB; la lista queda en este equipo');
      // v1.399: cada uno con el urn de su ULTIMA VERSION, pedido por la ruta del visor (no el de la lista, codificado dos veces)
      const linDe = {}; for (const l of Object.keys(MOD)) linDe[MOD[l][0]] = l;
      const us = Q.K2_urns || [];
      ok(us.length === 5 && us.every(m => linDe[m.nombre] && m.urn === b64(ver(linDe[m.nombre], MOD[linDe[m.nombre]][2])) && m.id === 'urn:adsk.wipprod:dm.lineage:' + linDe[m.nombre] && m.proj === 'b.p2'),
         '   v1.399: cada modelo marcado lleva el urn de su ultima version, pedido como lo pide el visor (/api/projects/:proyecto/items/:id/urn), con su archivo y su proyecto');
    });
    seccion('K3', () => {
      const r = Q.K3_ronda || { filas: [] }, f = r.filas || [], cg = Q.K3_cargas || [];
      const okF = f.filter(x => x.estado === 'ok');
      const geoOk = okF.every(x => x.geo === x.piezas * 40000);
      const acum = [1015, 1315, 1625, 3145, 3145].map(x => Math.round(x * MB));   // el que no abre no suma
      const bien = r.estado === 'terminada' && f.length === 5 && nombres.every((n, i) => (f[i] || {}).nombre === n) && (f[4] || {}).nombre === '100022-ROTO-01.rvt' &&
        f[0].piezas === PZ.ARQ01 && f[1].piezas === PZ.ARQ02 && f[2].piezas === PZ.MEC01 && f[3].piezas === PZ.EME01 && f[4].estado === 'error' && /no pudo abrir el documento/.test(f[4].nota || '') &&
        geoOk && f.every((x, i) => Math.abs(x.acum - acum[i]) < 2) && f.every(x => x.ms >= 0) && okF.every(x => x.vista === 'Vista 3D');
      ok(Q.K3_t != null && bien && (Q.K3_dlg || []).some(d => /confirm: Ronda A: Con la base de propiedades/.test(d) && /5 modelo\(s\) \(3\.12 GB de archivos\)/.test(d)) && r.equipo && r.equipo.limiteJs > 0,
         'RONDA A (con la base de propiedades): pregunta, vuelve a cargar la pagina limpia y carga de uno en uno: piezas ' + f.map(x => x.piezas == null ? x.estado : x.piezas).join(', ') +
         ', geometria y acumulado de archivos; el que Autodesk no abre se anota ("no se pudo abrir") y se sigue');
      ok(cg.length === 4 && cg.every(x => !x.sinProps && !x.refPoint && !x.filtro) && (r.filas || []).every(x => x.estado === 'error' || x.compartidas === false) && !cg[0].guarda && cg.slice(1).every(x => x.guarda && x.offset && x.escala === 'm') &&
         Q.K3_visores === 1 && (Q.K3_tabla || {}).filas === 5 && /Terminó sin caerse: cargó 4 de 5 modelo\(s\) \(3\.07 GB de archivos/.test((Q.K3_tabla || {}).estado || '') &&
         /1 no se pudo abrir/.test((Q.K3_tabla || {}).estado || ''),
         '   cada modelo CON su base de propiedades (se espera tambien a ella); los siguientes junto al primero (su desplazamiento y su unidad); sin punto base util, sin coordenadas compartidas (la regla del visor); la tabla y el resumen lo dicen');
    });
    seccion('K4', () => {
      const r = Q.K4_ronda || { filas: [] }, f = r.filas || [], cg = Q.K4_cargas || [];
      ok(Q.K4_t != null && r.estado === 'terminada' && f.length === 5 && cg.length === 4 && cg.every(x => x.sinProps === true && !x.filtro) &&
         f.filter(x => x.estado === 'ok').map(x => x.piezas).join() === [PZ.ARQ01, PZ.ARQ02, PZ.MEC01, PZ.EME01].join() && r.base && r.base.unidad === 'm',
         'RONDA B (solo geometria): los mismos modelos SIN la base de propiedades (opcion skipPropertyDb del visor de Autodesk); la misma geometria');
    });
    seccion('K5', () => {
      const r = Q.K5_ronda || { filas: [] }, f = r.filas || [], cg = Q.K5_cargas || [], corte = Q.K5_corte || [];
      // la franja de 1,9 a 3,6 m sobre la base (10,05 en el visor) = z de 11,95 a 13,65 en el visor = de 3,9 a 7,3 en el archivo (z' = 0,5 z + 10)
      const zs = corte.filter(q => q[2] !== 0);
      const okCorte = corte.length === 6 && zs.some(q => q[2] === 1 && cerca(q[3], -13.67, 1e-6)) && zs.some(q => q[2] === -1 && cerca(q[3], 11.93, 1e-6));   // con 2 cm de holgura
      const okFiltro = cg.length === 4 && cg.every(x => x.sinProps && Array.isArray(x.filtro) && cerca(x.filtro[2], 3.86, 1e-6) && cerca(x.filtro[5], 7.34, 1e-6) && x.offset);
      ok(/Altura del federado: de 0 a 5\.90 m/.test(Q.K5_alto || '') && okCorte && okFiltro,
         'RONDA C: "Ver la franja" corta la vista con la caja de seccion del visor (de 11,93 a 13,67: la franja y 2 cm de holgura); a Autodesk se le pide en coordenadas DEL ARCHIVO (z de 3,86 a 7,34, deshaciendo giro, escala y traslado)');
      const pz = f.map(x => x.piezas).join();
      ok(Q.K5_t != null && r.estado === 'terminada' && f.length === 4 && pz === '40,20,15,30' && r.compara === (Q.K4_ronda || {}).id && Q.K5_cortes && Q.K5_cortes.length === 0 &&
         (Q.K5_tabla || []).length === 4 && (Q.K5_tabla || []).every(t => /cortó \(\d+%\)/.test(t)) && /33%/.test((Q.K5_tabla || [])[0] || '') &&
         (Q.K5_dlg || []).some(d => /confirm: Ronda C: Un piso/.test(d)),
         '   solo lo que cae ENTERO en el 2.º piso: ' + pz + ' piezas (los montantes que atraviesan no); la tabla lo compara con la ronda B ("cortó"); al terminar, la vista sin corte');
      const pp = String(Q.K5_portapapeles || '');
      ok((Q.K5_copia || []).some(d => /alert: Resultados copiados/.test(d)) && /Ronda C — Un piso/.test(pp) && /Ronda B — Solo geometría/.test(pp) && /Ronda A — Con la base de propiedades/.test(pp) && /100022-EME-01\.rvt/.test(pp) && /cortó/.test(pp),
         '   "Copiar resultados" deja las tres rondas en el portapapeles, listas para pegar');
      const vz = Q.K5_visor || {};
      ok(vz.ses === Q.K1_sesAntes && vz.canarios === 0 && vz.modelos === 1,
         'EL VISOR, en su pestana, sigue como estaba durante todo esto: su sesion intacta, su modelo cargado y ningun aviso de caida');
      const cm = String(Q.K5_comun || '');
      const rf2 = require('./reporte-forma');
      ok(['pickViewable', 'matrizModeloAVisor', 'invAfin', 'aplicaPunto'].every(n => cm.includes(rf2.declaracion(app, n))) && cm.includes(rf2.declaracion(leer('public/js/rds.js'), 'rdsPlanos')),
         '   lo que la pagina toma del visor llega TAL CUAL esta en app.js y rds.js (una sola fuente)');
    });
    seccion('K6', () => {
      const p = Q.K6_pagina || {};
      ok(Q.K6_t != null && Q.K6_boton === false && /solo para el administrador/.test(p.txt || '') && p.oculto === true && p.visores === 0,
         'QUIEN NO ES ADMINISTRADOR: no ve el boton en "Memoria"; si escribe la direccion, la pagina se lo dice y no carga nada');
    });
    seccion('K7', () => {
      const d = Q.K7_detenida || { filas: [] }, it = Q.K7_interrumpida || {}, a = Q.K7_antes || {}, c = Q.K7_caida || {}, rc = c.r || {};
      // v1.400: «Detener» para en el acto (antes esperaba a que terminara el modelo que cargaba: con uno atascado, 15 min)
      const ult = (d.filas || [])[d.filas.length - 1] || {};
      ok(/^Deteniendo…$/.test(Q.K7_detTxt || '') && d.estado === 'detenida' && d.filas.length >= 1 && d.filas.length < 4 && (ult.estado === 'detenido' || ult.estado === 'ok'),
         'DETENER: se detiene en el acto; el que estaba cargando queda anotado (' + (d.filas || []).length + ' de 4: ' + (d.filas || []).map(x => x.estado).join(', ') + ')');
      ok((it.r || {}).estado === 'interrumpida' && /se cerró o se recargó/.test((it.r || {}).nota || '') && /Se interrumpió/.test(it.txt || ''),
         'cerrar o recargar la pestana a mitad: queda como "se interrumpio" (no como caida)');
      ok(Q.K7_matados >= 1 && (Q.K7_cayo || []).length > 0 && a.cargando && a.cargando.i === 2 && Q.K7_t != null && rc.estado === 'caida' && rc.filas.length === 2 &&
         rc.cargando && rc.cargando.nombre === '100022-MEC-01.rvt' && /SE CAYÓ cargando el 3\.º modelo: «100022-MEC-01\.rvt» \(310 MB\)\. Aguantó 2 de 4 modelo\(s\) \(1\.28 GB de archivos/.test(c.txt || '') &&
         (c.filas || []).some(t => /AQUÍ SE CAYÓ/.test(t)) && !c.latido,
         'LA CAIDA DE VERDAD (se mata el proceso de la pestana mientras carga el 3.er modelo): al volver a abrirla se ve "SE CAYO cargando el 3.er modelo" y lo que aguanto (2 modelos, 1,28 GB) [' + Q.K7_t + ' s]');
      const bq = Q.K7_bloqueado || {};
      ok(bq.dis === true && /otra pestaña/.test(bq.tit || '') && Q.K7_libre === false,
         '   mientras esa ronda no se sabe si sigue viva, aqui no se puede empezar otra (dos a la vez se repartirian la memoria); resuelta la caida, si');
      const vz = Q.K7_visor || {};
      ok(vz.canarios === 0 && !(vz.dlg || []).some(x => /se cerr/.test(x)),
         '   y el visor, abierto despues en ese navegador, no lo toma como una caida suya: no pregunta nada');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 600) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron: ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.398 EN ORDEN ==');
})();
