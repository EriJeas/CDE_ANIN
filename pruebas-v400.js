/*
 * BATERIA v1.399 — EL URN DE LOS MODELOS EN LA PRUEBA DE CAPACIDAD.
 *
 * Lo que dijo Erick con la v1.398: "creo que algo esta fallando con la prueba porque probe cargando los 27 modelos y luego 5
 * tanto en opcion A como en B y fallo". Cada fila: "Autodesk no pudo abrir el documento (Error: 400 ())", en 0,1 s.
 * La causa: la prueba abria cada modelo con el "urn" de la lista de la carpeta (mapaContenidos, en el servidor), que viene
 * codificado DOS veces (Autodesk ya da derivatives.data.id en base64). El visor nunca abre con ese: al elegir un archivo le
 * pide al servidor el de su ultima version (/api/projects/:proyecto/items/:id/urn). Y el Autodesk de mentira de
 * pruebas-v399.js daba derivatives.data.id sin codificar: por eso no se vio.
 *   1. El codigo: la prueba pide el urn por la MISMA ruta que el visor; ya no abre nada con el de la lista.
 *   2. Unidad: normalizaUrn con urn como los de Autodesk (el ejemplo de su documentacion) y con lo que da de verdad
 *      mapaContenidos del servidor.
 *   3. El servidor REAL, un Autodesk de mentira COMO EL DE VERDAD (derivatives.data.id en base64; la "tip" de cada archivo,
 *      que tarda) y el visor de prueba ESTRICTO (un urn que no es el de una version: «Error: 400 ()», como el de verdad):
 *      P1 lo que fallo, reproducido: con el urn de la lista, 400; con el del visor, abre;
 *      P2 marcar un modelo: se pide su urn al marcarlo ("preparando…"; "Empezar" espera);
 *      P3 una carpeta y sus subcarpetas: cada modelo con el urn de su ultima version, 4 pedidos a la vez como mucho; uno
 *         que no se puede preparar se dice (con el consejo del visor) y no entra;
 *      P4 una ronda B: todos abren (ninguno 400);
 *      P5 la lista que guardo la v1.398 (urn codificado dos veces) se repara al abrir la pagina y la ronda A abre todos;
 *      P6 "Los de mi ultima sesion": el urn que dio el visor, tal cual, sin pedir nada (y sin repetir los que ya estan);
 *      P5b con la lista reparada, al recorrer sus carpetas cada modelo toma el id de su archivo (misma version) y el de una
 *         version vieja se cambia por la ultima, en su lugar;
 *      P7 cambiar de carpeta mientras se lee: lo de la carpeta anterior ya no se ve ni se agrega (revision independiente).
 * v1.400: el documento se abre con espera(...) para que «Detener» corte tambien ese paso (la comprobacion acepta esa forma). Token 469. v1.401: token 470.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const MB = 1048576;

(async () => {
  console.log('--- 1. El codigo ---');
  const cap = leer('public/js/capacidad.js'), pag = leer('public/capacidad.html'), idx = leer('public/index.html');
  const srv = leer('server.js'), app = leer('public/js/app.js');
  const capCodigo = cap.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');   // sin comentarios: lo que de verdad hace
  ok(capCodigo.includes("const r = await api('/api/projects/' + encodeURIComponent(proj) + '/items/' + encodeURIComponent(id) + '/urn');") &&
     app.includes('`/api/projects/${nav.project}/items/${encodeURIComponent(it.id)}/urn`') && app.includes("picked.push({ id: it.id, name: it.name, urn: r.urn,") &&
     srv.includes("app.get('/api/projects/:project/items/:item/urn', requireAuth, async (req, res) => {"),
     'la prueba pide el urn de cada modelo por la MISMA ruta del servidor que usa el visor al elegir un archivo (app.js, pickModel: la ultima version)');
  ok(!/urn: x\.urn/.test(capCodigo) && capCodigo.includes('const modeloDe = (x, proj, urn) => ({ id: x.id, proj, urn, nombre: x.name, bytes: +x.storageSize || 0 });') &&
     capCodigo.includes('const urn = normalizaUrn(it.urn);') && (capCodigo.includes('const doc = await cargaDoc(urn);') || capCodigo.includes("const doc = await espera(cargaDoc(urn), 'abría el documento');")) &&
     capCodigo.includes("const fila = { i: i + 1, nombre: it.nombre, urn, bytes: +it.bytes || 0, estado: 'ok' };"),
     'ya no abre ningun modelo con el urn de la lista de la carpeta; antes de abrir cada documento, uno que llegara codificado dos veces se repara');
  ok(pag.includes('<div id="capAvisoSel" class="hint hidden"></div>') && pag.indexOf('id="capCuentaSel"') < pag.indexOf('id="capAvisoSel"') && pag.indexOf('id="capAvisoSel"') < pag.indexOf('id="capSeleccion"') &&
     /js\/capacidad\.js\?v=548/.test(pag) && /js\/app\.js\?v=548/.test(idx) && !/\?v=473/.test(idx + pag),
     'capacidad.html: la linea que dice que se preparo (o que no se pudo), bajo la cuenta de los marcados; token de cache 471');

  console.log('--- 2. Unidad ---');
  const U = { console, atob: (s) => Buffer.from(s, 'base64').toString('latin1') };   // (el atob del navegador)
  U.window = U;
  vm.createContext(U);
  vm.runInContext(leer('public/js/memoria.js'), U);
  vm.runInContext(cap, U);
  const K = U.capacidad;
  // el ejemplo de la documentacion de Autodesk (Data Management, la tip de un archivo): la version y su derivatives.data.id
  const V = 'urn:adsk.wipprod:fs.file:vf.pVTvtoHsRkSxNia_mIOUxA?version=1';
  const DER = 'dXJuOmFkc2sud2lwcHJvZDpmcy5maWxlOnZmLnBWVHZ0b0hzUmtTeE5pYV9tSU9VeEE_dmVyc2lvbj0x';
  const rf = require('./reporte-forma');
  const mapaContenidos = new Function('Buffer', rf.declaracion(srv, 'mapaContenidos') + '\nreturn mapaContenidos;')(Buffer);   // la del servidor, tal cual
  const fila = mapaContenidos([{ type: 'items', id: 'urn:adsk.wipprod:dm.lineage:pVTvtoHsRkSxNia_mIOUxA', attributes: { displayName: 'X.rvt' }, relationships: { tip: { data: { type: 'versions', id: V } } } }],
                              [{ type: 'versions', id: V, attributes: { displayName: 'X.rvt', versionNumber: 1 }, relationships: { item: { data: { id: 'urn:adsk.wipprod:dm.lineage:pVTvtoHsRkSxNia_mIOUxA' } }, derivatives: { data: { type: 'derivatives', id: DER } } } }])[0] || {};
  ok(b64(V) === DER && fila.urn === b64(DER) && fila.urn !== DER,
     'LA CAUSA: con un derivatives.data.id como el de verdad (ya en base64), el urn de la lista de la carpeta (mapaContenidos del servidor) sale codificado DOS veces');
  ok(typeof K.normalizaUrn === 'function' && K.normalizaUrn(fila.urn) === DER && K.normalizaUrn(DER) === DER && K.normalizaUrn('urn:' + DER) === DER && K.normalizaUrn('urn:' + fila.urn) === DER &&
     K.normalizaUrn('') === '' && K.normalizaUrn(null) === '' && K.normalizaUrn('abc') === 'abc' && K.normalizaUrn(b64('hola')) === b64('hola') && K.normalizaUrn(b64(b64('hola'))) === b64(b64('hola')),
     'normalizaUrn: el codificado dos veces vuelve al de la version; el bueno (con o sin "urn:") queda igual; lo que no es un urn de Autodesk no se toca');

  console.log('--- 3. El servidor REAL, un Autodesk como el de verdad y el visor estricto ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v400-')), puerto = 42900 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7';
  const ver = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v;
  const MOD = { ARQ01: ['100022-ARQ-01.rvt', 1015, 3], ARQ02: ['100022-ARQ-02.rvt', 300, 2], MEC01: ['100022-MEC-01.rvt', 310, 4], EME01: ['100022-EME-01.rvt', 1520, 5],
                ROTO01: ['100022-ROTO-01.rvt', 50, 1], NUEVO01: ['100022-NUEVO-01.rvt', 80, 1] };
  const SIN_TIP = new Set(['NUEVO01']);   // su ultima version no se puede pedir (como un archivo sin permiso)
  const item = (lin, v) => ({ type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin, attributes: { displayName: MOD[lin][0] }, relationships: { tip: { data: { type: 'versions', id: ver(lin, v || MOD[lin][2]) } } } });
  const version = (lin, v) => ({ type: 'versions', id: ver(lin, v || MOD[lin][2]), attributes: { displayName: MOD[lin][0], versionNumber: v || MOD[lin][2], storageSize: Math.round(MOD[lin][1] * MB), lastModifiedTime: '2026-10-01T10:00:00Z' },
    relationships: { item: { data: { type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin } }, derivatives: { data: { type: 'derivatives', id: b64(ver(lin, v || MOD[lin][2])) } } } });   // como el de verdad: en base64
  const carpeta = (id, nombre) => ({ type: 'folders', id: 'urn:adsk.wipprod:fs.folder:co.' + id, attributes: { name: nombre, displayName: nombre } });
  const pdf = { type: 'items', id: 'urn:adsk.wipprod:dm.lineage:LEEME', attributes: { displayName: 'LEEME.pdf' }, relationships: { tip: { data: { type: 'versions', id: ver('LEEME', 1) } } } };
  const pdfV = { type: 'versions', id: ver('LEEME', 1), attributes: { displayName: 'LEEME.pdf', versionNumber: 1, storageSize: 2 * MB }, relationships: { item: { data: { id: 'urn:adsk.wipprod:dm.lineage:LEEME' } } } };
  const CARPETAS = {
    TOP: { data: [carpeta('ARQ', '01 ARQUITECTURA'), carpeta('INST', '02 INSTALACIONES'), pdf], included: [pdfV] },
    ARQ: { data: [item('ARQ01'), item('ARQ02')], included: [version('ARQ01'), version('ARQ02')] },
    INST: { data: [carpeta('ELEC', 'ELECTRICAS'), item('MEC01'), item('NUEVO01')], included: [version('MEC01'), version('NUEVO01')] },
    ELEC: { data: [item('EME01'), item('ROTO01')], included: [version('EME01'), version('ROTO01')] },
  };
  const tips = [], lentas = new Set(); let enVuelo = 0, maxEnVuelo = 0;
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/__cuenta') return j({ tips, maxEnVuelo });   // (para la prueba)
    if (u.indexOf('/__lenta/') === 0) { lentas.add(u.slice(9)); return j({ ok: true }); }   // (para la prueba: esa carpeta tarda 1,5 s)
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects/b.p2/topFolders') return j({ data: [carpeta('TOP', 'Project Files')], links: {} });
    const m = /^\/data\/v1\/projects\/b\.p2\/folders\/urn:adsk\.wipprod:fs\.folder:co\.(\w+)\/contents$/.exec(u);
    if (m && CARPETAS[m[1]]) return setTimeout(() => j(Object.assign({ links: {} }, CARPETAS[m[1]])), lentas.has(m[1]) ? 1500 : 0);
    const t = /^\/data\/v1\/projects\/b\.p2\/items\/urn:adsk\.wipprod:dm\.lineage:(\w+)\/tip$/.exec(u);   // la ultima version (la ruta del visor); tarda 0,4 s
    if (t) {
      tips.push(t[1]); enVuelo++; maxEnVuelo = Math.max(maxEnVuelo, enVuelo);
      return setTimeout(() => {
        enVuelo--;
        if (!MOD[t[1]]) return j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
        if (SIN_TIP.has(t[1])) return j({ errors: [{ detail: 'sin permiso sobre este archivo (prueba)' }] }, 403);
        j({ data: version(t[1]) });
      }, 400);
    }
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const APS = 'http://127.0.0.1:' + aps.address().port;
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: APS, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v400.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  // la lista que guardo la v1.398 desde una carpeta: el urn de mapaContenidos (el del servidor, tal cual) sobre lo que da Autodesk
  const listaDe = (c) => mapaContenidos(CARPETAS[c].data, CARPETAS[c].included);
  const deLaLista = [].concat(listaDe('ARQ'), listaDe('INST'), listaDe('ELEC'));
  const deLaListaV1 = mapaContenidos([item('ARQ02', 1)], [version('ARQ02', 1)]);   // ARQ02 tal como estaba antes de su version 2
  const vieja = ['ARQ01', 'ARQ02', 'MEC01', 'EME01'].map(l => { const x = (l === 'ARQ02' ? deLaListaV1 : deLaLista).find(y => y.id === 'urn:adsk.wipprod:dm.lineage:' + l); return { urn: x.urn, nombre: x.name, bytes: +x.storageSize || 0 }; });   // (como modeloDe de la v1.398)
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const nav = { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' };
    const dARQ02 = { id: 'urn:adsk.wipprod:dm.lineage:ARQ02', name: MOD.ARQ02[0], urn: b64(ver('ARQ02', 2)), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2', storageSize: 300 * MB };
    const dFED = { name: 'MD-FED-100022.nwd', urn: b64(VFED), project: '100022-HOSPITAL LA CALETA', storageSize: 1536 * MB };   // de una sesion de antes de la v1.155: sin archivo ni proyecto
    const SES = JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [dARQ02, dFED], nav });
    const PRUEBA = [{ clave: 'ARQ01', piezas: 120, pisos: 3, altos: 2 }, { clave: 'ARQ02', piezas: 60, pisos: 3 }, { clave: 'MEC01', piezas: 45, pisos: 3, altos: 1 }, { clave: 'EME01', piezas: 90, pisos: 3 }];
    const OPC = { modelosPrueba: PRUEBA, bytesPorPieza: 40000, docFalla: ['ROTO01'], urnEstricto: true };
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, APS, LIB: libRuta, SES, OPC, VIEJA: JSON.stringify(vieja), CAP: process.env.V400_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,urllib.request
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[], "dialogos":[]}
def cuenta():
  return json.loads(urllib.request.urlopen(C["APS"]+"/__cuenta").read().decode("utf8"))
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def dialogo(d):
  R["dialogos"].append(d.type + ": " + d.message[:600])
  try: d.accept()
  except Exception: pass
def contexto(b, opc, quien):
  cc=b.new_context(viewport={"width":1500,"height":900})
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + ";")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  cc.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return cc, pg
SEL="() => JSON.parse(localStorage.getItem('pruebaCapacidad.seleccion') || '[]')"
ULTIMA="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); return r[r.length - 1] || null; } catch (e) { return null; } }"
FIN="t => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); const u = r[r.length - 1]; return !!(u && u.tipo === t && u.estado === 'terminada' && window.capacidad && window.capacidad._estado().corriendo === null); } catch (e) { return false; } }"
def entra_en(pg, nombre):
  pg.evaluate("n => { const d = [...document.querySelectorAll('#capCarpeta [data-carpeta]')].find(x => x.innerText.indexOf(n) >= 0); d.click(); }", nombre)
  espera(pg, "n => !document.querySelector('#capCarpeta').innerText.includes('Leyendo') && document.getElementById('capRuta').innerText.indexOf(n) >= 0", 15000, nombre)
  pg.wait_for_timeout(150)
def ronda(pg, t):
  pg.evaluate("t => { document.querySelector('input[name=capRonda][value=' + t + ']').checked = true; }", t)
  pg.click("#capEmpieza")
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ca, pc = contexto(b, C["OPC"], "erick")
    pc.goto(B+"/acceso")
    pc.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pc.goto(B+"/capacidad.html")
    espera(pc, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length > 0", 20000)
    # ===== P1) lo que fallo, reproducido: con el urn de la lista de la carpeta, el visor estricto dice «Error: 400 ()»; con el del visor, abre =====
    R["P1"]=pc.evaluate("""async () => {
      const lee = async (f) => (await fetch('/api/hubs/b.h1/projects/b.p2/contents' + (f ? '?folder=' + encodeURIComponent(f) : ''))).json();
      const top = await lee(null), pf = top.find(x => x.type === 'folder');
      const raiz = await lee(pf.id), arq = raiz.find(x => x.type === 'folder' && /ARQUITECTURA/.test(x.name));
      const L = await lee(arq.id), it = L.find(x => /ARQ-01/.test(x.name));
      const r = await (await fetch('/api/projects/b.p2/items/' + encodeURIComponent(it.id) + '/urn')).json();
      const abre = (u) => new Promise(ok => Autodesk.Viewing.Document.load('urn:' + u, () => ok('abre'), (c, m) => ok('falla: ' + m)));
      return { lista: it.urn, visor: r.urn, conLista: await abre(it.urn), conVisor: await abre(r.urn), reparado: window.capacidad.normalizaUrn(it.urn) };
    }""")
    R["P1_tips"]=len(cuenta()["tips"])
    # ===== P2) marcar un modelo: se pide su urn al marcarlo ("preparando…"; "Empezar" espera) =====
    entra_en(pc, "Project Files")
    entra_en(pc, "01 ARQUITECTURA")
    pc.evaluate("() => { const c = [...document.querySelectorAll('#capCarpeta [data-modelo]')][0]; c.checked = true; c.dispatchEvent(new Event('change')); }")
    R["P2_durante"]=pc.evaluate("() => { const c = [...document.querySelectorAll('#capCarpeta [data-modelo]')][0]; return { prep: document.getElementById('capCarpeta').innerText.includes('preparando'), empieza: document.getElementById('capEmpieza').disabled, tit: document.getElementById('capEmpieza').title, dis: c.disabled, marcado: c.checked }; }")
    R["P2_t"]=espera(pc, "() => /^1 modelo/.test(document.getElementById('capCuentaSel').innerText)", 15000)
    R["P2_despues"]=pc.evaluate("() => ({ empieza: document.getElementById('capEmpieza').disabled, sel: (" + SEL + ")(), prep: document.getElementById('capCarpeta').innerText.includes('preparando'), marcado: [...document.querySelectorAll('#capCarpeta [data-modelo]')][0].checked })")
    R["P2_tips"]=len(cuenta()["tips"])
    # ===== P3) la carpeta del proyecto con sus subcarpetas: cada modelo con el urn de su ultima version; uno que no se puede preparar se dice =====
    pc.evaluate("() => { document.querySelector('#capRuta [data-ruta=\"0\"]').click(); }")
    espera(pc, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length === 2", 15000)
    pc.click("#capAgregaTodo")
    pc.wait_for_timeout(120)
    R["P3_durante"]=pc.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, empieza: document.getElementById('capEmpieza').disabled, boton: document.getElementById('capAgregaTodo').disabled, quita: document.getElementById('capQuitaTodos').disabled })")
    R["P3_t"]=espera(pc, "() => /Se agregaron/.test(document.getElementById('capAvisoSel').innerText)", 30000)
    R["P3"]=pc.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, detalle: document.getElementById('capAvisoSel').title, quita: document.getElementById('capQuitaTodos').disabled, mal: document.getElementById('capAvisoSel').classList.contains('capAviso'), cuenta: document.getElementById('capCuentaSel').innerText, sel: (" + SEL + ")(), lista: [...document.querySelectorAll('#capSeleccion .capFila .n')].map(x => x.innerText), empieza: document.getElementById('capEmpieza').disabled, boton: document.getElementById('capAgregaTodo').disabled })")
    R["P3_cuenta"]=cuenta()
    if CAP:
      try: pc.locator("#capPanel").screenshot(path=CAP+"/v1.399-modelos.png")
      except Exception as x: R["err"].append("foto1: "+str(x)[:120])
    # ===== P4) una ronda B con el visor estricto: todos abren (ninguno 400) =====
    nd=len(R["dialogos"])
    ronda(pc, "B")
    R["P4_t"]=espera(pc, FIN, 60000, "B")
    R["P4_dlg"]=R["dialogos"][nd:]
    R["P4"]=pc.evaluate(ULTIMA)
    R["P4_docs"]=pc.evaluate("() => window.__visorFalso.docs || []")
    R["P4_tabla"]=pc.evaluate("() => [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))")
    if CAP:
      try: pc.screenshot(path=CAP+"/v1.399-ronda.png")
      except Exception as x: R["err"].append("foto2: "+str(x)[:120])
    # ===== P6) "Los de mi ultima sesion": el urn que dio el visor, tal cual (sin pedir nada) y sin repetir los que ya estan =====
    antes=len(cuenta()["tips"])
    pc.click("#capAgregaSesion")
    pc.wait_for_timeout(400)
    R["P6"]=pc.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, sel: (" + SEL + ")() })")
    R["P6_tips"]=len(cuenta()["tips"]) - antes
    ca.close()
    # ===== P5) la lista que guardo la v1.398 (urn codificado dos veces) se repara al abrir la pagina; la ronda A abre todos =====
    cv, pv = contexto(b, C["OPC"], "erick2")
    pv.goto(B+"/acceso")
    pv.evaluate("s => localStorage.setItem('pruebaCapacidad.seleccion', s)", C["VIEJA"])
    pv.goto(B+"/capacidad.html")
    R["P5_t"]=espera(pv, "() => /Se repararon/.test(document.getElementById('capAvisoSel').innerText)", 15000)
    R["P5_aviso"]=pv.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, sel: (" + SEL + ")(), lista: [...document.querySelectorAll('#capSeleccion .capFila .n')].map(x => x.innerText) })")
    nd=len(R["dialogos"])
    ronda(pv, "A")
    R["P5_fin"]=espera(pv, FIN, 60000, "A")
    R["P5"]=pv.evaluate(ULTIMA)
    R["P5_docs"]=pv.evaluate("() => window.__visorFalso.docs || []")
    R["P5_otra"]=pv.evaluate("() => document.getElementById('capAvisoSel').innerText")
    # P5b) al recorrer sus carpetas, cada uno toma el id de su archivo (misma version); el de una version vieja se cambia por la ultima
    espera(pv, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length > 0", 20000)
    entra_en(pv, "Project Files")
    entra_en(pv, "01 ARQUITECTURA")
    R["P5_filas"]=pv.evaluate("() => [...document.querySelectorAll('#capCarpeta [data-modelo]')].map(c => c.checked)")
    pv.evaluate("() => { document.querySelector('#capRuta [data-ruta=\"0\"]').click(); }")
    espera(pv, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length === 2", 15000)
    antes5=len(cuenta()["tips"])
    pv.click("#capAgregaTodo")
    espera(pv, "() => /Se agreg|No se agreg/.test(document.getElementById('capAvisoSel').innerText)", 30000)
    R["P5b"]=pv.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, sel: (" + SEL + ")(), lista: [...document.querySelectorAll('#capSeleccion .capFila .n')].map(x => x.innerText) })")
    R["P5b_tips"]=cuenta()["tips"][antes5:]
    cv.close()
    # ===== P7) cambiar de carpeta mientras se lee: lo de la carpeta anterior ya no se ve ni se agrega =====
    cr, p7 = contexto(b, C["OPC"], "erick3")
    p7.goto(B+"/acceso")
    p7.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    p7.goto(B+"/capacidad.html")
    espera(p7, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length > 0", 20000)
    entra_en(p7, "Project Files")
    entra_en(p7, "01 ARQUITECTURA")
    urllib.request.urlopen(C["APS"]+"/__lenta/TOP").read()
    antes7=len(cuenta()["tips"])
    p7.evaluate("() => { document.querySelector('#capRuta [data-ruta=\"0\"]').click(); }")
    p7.click("#capAgregaCarpeta")
    p7.wait_for_timeout(250)
    R["P7_leyendo"]=p7.evaluate("() => ({ carpeta: document.getElementById('capCarpeta').innerText, aviso: document.getElementById('capAvisoSel').innerText, sel: (" + SEL + ")() })")
    R["P7_tips_leyendo"]=len(cuenta()["tips"]) - antes7
    espera(p7, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length === 2", 15000)
    entra_en(p7, "02 INSTALACIONES")
    p7.click("#capAgregaCarpeta")
    espera(p7, "() => /Se agreg/.test(document.getElementById('capAvisoSel').innerText)", 15000)
    R["P7"]=p7.evaluate("() => ({ aviso: document.getElementById('capAvisoSel').innerText, sel: (" + SEL + ")() })")
    cr.close()
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 600000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) try {
    const Q = RB;
    const seccion = (nombre, f) => { try { f(); } catch (e) { ok(false, 'las comprobaciones del escenario ' + nombre + ' se cortaron (falta lo suyo): ' + ((e && e.message) || e)); } };
    if (process.env.V400_DEBUG) fs.writeFileSync(process.env.V400_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    const bueno = (l) => b64(ver(l, MOD[l][2]));   // el urn de la ultima version (el que da la ruta del visor)
    const linDe = {}; for (const l of Object.keys(MOD)) linDe[MOD[l][0]] = l;
    const conSuUrn = (m) => !!(m && linDe[m.nombre] && m.urn === bueno(linDe[m.nombre]) && m.id === 'urn:adsk.wipprod:dm.lineage:' + linDe[m.nombre] && m.proj === 'b.p2');
    seccion('P1', () => {
      const p = Q.P1 || {};
      ok(p.lista === b64(bueno('ARQ01')) && p.visor === bueno('ARQ01') && p.conLista === 'falla: Error: 400 ()' && p.conVisor === 'abre' && p.reparado === p.visor,
         'LO QUE FALLO, REPRODUCIDO: con el urn de la lista de la carpeta (el que usaba la v1.398) el visor estricto dice «Error: 400 ()», como a Erick; con el que da la ruta del visor, abre; normalizaUrn convierte el uno en el otro');
    });
    seccion('P2', () => {
      const d = Q.P2_durante || {}, a = Q.P2_despues || {}, s = a.sel || [];
      ok(d.prep === true && d.dis === true && d.marcado === true && d.empieza === true && /preparando/.test(d.tit || '') && Q.P2_t != null &&
         s.length === 1 && conSuUrn(s[0]) && a.empieza === false && a.prep === false && a.marcado === true && Q.P2_tips - Q.P1_tips === 1,
         'MARCAR UN MODELO: al marcarlo se pide su urn como en el visor (dice "preparando…" y "Empezar" espera); queda con el urn de su ultima version, su archivo y su proyecto');
    });
    seccion('P3', () => {
      const p = Q.P3 || {}, d = Q.P3_durante || {}, s = p.sel || [], c = Q.P3_cuenta || {};
      const pedidos = (c.tips || []).slice(Q.P2_tips || 0);
      ok(Q.P3_t != null && /^Se agregaron 4 modelos de 4 carpetas\. No se pudo preparar 1 modelo: «100022-NUEVO-01\.rvt» \(tu cuenta de Autodesk no tiene permiso sobre este archivo\)\.$/.test(p.aviso || '') &&
         /100022-NUEVO-01\.rvt: APS 403/.test(p.detalle || '') && p.mal === true && /^5 modelo\(s\)/.test(p.cuenta || '') && s.length === 5 && s.every(conSuUrn) &&
         !(p.lista || []).some(n => /NUEVO/.test(n)),
         '"AGREGAR ESTA CARPETA Y SUS SUBCARPETAS": cada modelo con el urn de su ultima version (5); el que no se puede preparar se dice en palabras (sin permiso; el texto de Autodesk queda en el detalle) y no entra');
      ok(pedidos.length === 5 && !pedidos.includes('ARQ01') && c.maxEnVuelo >= 2 && c.maxEnVuelo <= 4 && d.empieza === true && d.boton === true && d.quita === true && p.empieza === false && p.boton === false && p.quita === false &&
         /Recorriendo carpetas|Preparando los modelos/.test(d.aviso || ''),
         '   se piden de ' + c.maxEnVuelo + ' en ' + c.maxEnVuelo + ' (4 como mucho), uno por modelo que falta (el que ya estaba no se vuelve a pedir); mientras, "Empezar", el boton y "Quitar todos" esperan y se ve el avance');
    });
    seccion('P4', () => {
      const r = Q.P4 || { filas: [] }, f = r.filas || [], docs = Q.P4_docs || [];
      const buenos = f.filter(x => x.estado === 'ok');
      ok(Q.P4_t != null && r.estado === 'terminada' && f.length === 5 && buenos.length === 4 && ['ARQ01', 'ARQ02', 'MEC01', 'EME01'].every(l => buenos.some(x => x.urn === bueno(l))) &&
         f.filter(x => x.estado !== 'ok').every(x => x.nombre === '100022-ROTO-01.rvt' && /documento roto \(prueba\)/.test(x.nota || '')) && !f.some(x => /400/.test(x.nota || '')) &&
         docs.length === 5 && docs.every(u => /^urn:dXJu/.test(u)) && ['ARQ01', 'ARQ02', 'MEC01', 'EME01', 'ROTO01'].every(l => docs.includes('urn:' + bueno(l))),
         'RONDA B con el visor estricto: los 4 modelos abren (ninguno «Error: 400»); cada documento se abre con el urn de su version; el que esta roto a proposito sigue saliendo como "no se pudo abrir"');
    });
    seccion('P5', () => {
      const a = Q.P5_aviso || {}, s = a.sel || [], r = Q.P5 || { filas: [] }, f = r.filas || [], docs = Q.P5_docs || [];
      const esperado = (m) => linDe[m.nombre] === 'ARQ02' ? b64(ver('ARQ02', 1)) : bueno(linDe[m.nombre]);   // ARQ02 se guardo con su version 1
      const viejos = vieja.every(m => m.urn !== esperado(m) && m.urn === b64(esperado(m)));
      ok(viejos && Q.P5_t != null && /^Se repararon 4 modelos de tu lista guardada/.test(a.aviso || '') && /Error: 400/.test(a.aviso || '') && s.length === 4 && s.every(m => m.urn === esperado(m)) &&
         (a.lista || []).length === 4,
         'LA LISTA QUE GUARDO LA v1.398 (desde las carpetas: el urn de mapaContenidos, codificado dos veces): al abrir la pagina se repara sola y lo dice');
      ok(Q.P5_fin != null && r.estado === 'terminada' && f.length === 4 && f.every(x => x.estado === 'ok') && docs.length === 4 && docs.every(u => /^urn:dXJu/.test(u)) && !/Se repararon/.test(Q.P5_otra || ''),
         '   y la ronda A abre los 4 (con la base de propiedades); al volver a cargar la pagina ya no hay nada que reparar');
      const b5 = Q.P5b || {}, s5 = b5.sel || [], t5 = (Q.P5b_tips || []).slice().sort().join();
      ok(JSON.stringify(Q.P5_filas) === '[true,false]' && t5 === 'ARQ02,NUEVO01,ROTO01' &&
         /^Se agregó 1 modelo de 4 carpetas \(1 de tu lista guardada se cambió por su última versión\)\. No se pudo preparar 1 modelo: «100022-NUEVO-01\.rvt»/.test(b5.aviso || '') &&
         s5.map(m => m.nombre).join() === '100022-ARQ-01.rvt,100022-ARQ-02.rvt,100022-MEC-01.rvt,100022-EME-01.rvt,100022-ROTO-01.rvt' && s5.every(conSuUrn) && (b5.lista || []).length === 5,
         '   al recorrer sus carpetas, cada uno de la lista reparada toma el id de su archivo (sin volver a pedirlo) y el que se guardo con una version vieja se cambia por la ultima, en su mismo lugar: sin repetidos');
    });
    seccion('P6', () => {
      const p = Q.P6 || {}, s = p.sel || [];
      const fed = s.find(m => m.nombre === 'MD-FED-100022.nwd');
      ok(/^Se agregó 1 modelo de tu última sesión del visor\.$/.test(p.aviso || '') && s.length === 6 && fed && fed.urn === b64(VFED) && !fed.id &&
         s.filter(m => m.nombre === '100022-ARQ-02.rvt').length === 1 && Q.P6_tips === 0,
         '"LOS DE MI ULTIMA SESION": el urn que ya dio el visor, tal cual y sin pedir nada; el que ya estaba en la lista no se repite');
    });
    seccion('P7', () => {
      const l = Q.P7_leyendo || {}, p = Q.P7 || {}, s = p.sel || [];
      ok(/Leyendo la carpeta/.test(l.carpeta || '') && /^Espera a que se termine de leer la carpeta/.test(l.aviso || '') && (l.sel || []).length === 0 && Q.P7_tips_leyendo === 0 &&
         /^Se agregó 1 modelo\. No se pudo preparar 1 modelo: «100022-NUEVO-01\.rvt»/.test(p.aviso || '') && s.length === 1 && conSuUrn(s[0]) && s[0].nombre === '100022-MEC-01.rvt',
         'CAMBIAR DE CARPETA MIENTRAS SE LEE: lo de la carpeta anterior ya no se ve ni se agrega ("Espera a que se termine de leer la carpeta"); ya leida, se agregan los suyos, con su proyecto');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 600) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron: ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.399 EN ORDEN ==');
})();
