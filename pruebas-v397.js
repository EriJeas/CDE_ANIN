/*
 * BATERIA v1.396 — ROOM DATA SHEET DE LA CALETA: "ÁREA PROPUESTA" CUANDO AUN NO HAY AREA VALIDADA.
 *
 * Lo que dijo Erick: "en area validada no me aparece nada, esto es porque aun no ha sido validada, pero en estos casos
 * que no tengamos areas validadas debe aparecer 'Area propuesta', que es la que tiene la propuesta de PMA que te cargue".
 * La Caleta no tiene oficio DIRESA: la fila "Validada" de cada ficha salia "—". Ahora, en un proyecto sin areas
 * validadas, esa fila es "Área propuesta" con el area de la propuesta de PMA (el PMA ANTEPROYECTO enviado a DIRESA); si
 * la norma mide el ambiente como unidad con sus anexos, la de la unidad entera, con sus partes. Sechura y Mancora (con
 * oficio) siguen con "Validada".
 *   1. El codigo.   2. Unidad: la ficha y el area propuesta con los datos reales de La Caleta.
 *   3. El servidor REAL y el visor: un modelo de La Caleta, el Auditor PMA (Diresa y Normativo) y el .doc del Room Data Sheet.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const fn = (src, n) => {
  let i = src.indexOf('\nfunction ' + n + '(');
  if (i < 0) throw new Error('no esta ' + n);
  let j = src.indexOf('{', i), prof = 0;
  for (; j < src.length; j++) { if (src[j] === '{') prof++; else if (src[j] === '}' && --prof === 0) break; }
  return src.slice(i + 1, j + 1) + '\n';
};
const cst = (src, inicio) => { const i = src.indexOf('\n' + inicio); if (i < 0) throw new Error('no esta ' + inicio); const j = src.indexOf('\n', i + 1); return src.slice(i + 1, j + 1); };
/** El valor de una fila del cuadro de la ficha (Campo | Valor) en el .doc, para la ficha N (1, 2...). */
function valorEnFicha(doc, n, campo) {
  const partes = doc.split(/<h2 style="page-break-before:always">/);
  const f = partes[n] || '';
  const m = new RegExp('<td>' + campo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</td><td>([^<]*)</td>').exec(f);
  return m ? m[1] : null;
}

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), rds = leer('public/js/rds.js'), html = leer('public/index.html');
  ok(app.includes('function nrSinValidar(proy) {') && app.includes('function nrPropuestaDe(ex) {') && app.includes('const sinValidar = nrSinValidar(NR.proy);') &&
     app.includes("sinValidar: sinValidar, propuesta: sinValidar ? nrPropuestaDe(x.ex).area : null, propTxt: sinValidar ? nrPropuestaDe(x.ex).txt : '',") &&
     app.includes('validada: x.ex.pma && x.ex.pma.validada != null ? x.ex.pma.validada : null,'),
     'app.js: cada fila del auditor sabe si el proyecto aun no tiene areas validadas y cual es su area propuesta (la validada de DIRESA sigue igual)');
  ok(rds.includes('function rdsCols(x) {') && rds.includes("RDS_COLS.slice(0, -1).concat(['\\u00c1rea propuesta'])") && rds.includes("x.sinValidar ? (x.propTxt || n2(x.propuesta)) : n2(x.validada),") &&
     rds.includes('(f.cols || RDS_COLS).map(') && rds.includes('vals: rdsFila(x), cols: rdsCols(x),') &&
     rds.includes("const RDS_COLS = ['Ambiente', 'Nivel', 'Modelo', 'UPS/UPSS', 'Regla (Cuadro)',") && rds.includes("'Tiene', 'Veredicto', 'Norma of.', 'Validada'];"),
     'rds.js: la ficha rotula "Área propuesta" o "Validada" segun el proyecto, con las columnas de siempre');
  ok(/js\/rds\.js\?v=548/.test(html) && /js\/app\.js\?v=548/.test(html) && !/\?v=464/.test(html), 'token de cache 465');

  console.log('--- 2. Unidad: la ficha y el area propuesta ---');
  const S = {};
  vm.createContext(S);
  vm.runInContext(leer('public/js/informe.js') + '\n' + rds + '\nthis.R = { rdsFila, rdsCols, rdsHtml, RDS_COLS };', S);
  const R = S.R;
  const caleta = { amb: 'CE-108 · HALL PUBLICO', nivel: 'Primer Nivel', modelo: 'MD-FED-100022.nwd', subdep: 'UPSS CONSULTA EXTERNA', regla: 'CE-108 Hall Publico', tiene: '117.49', ver: 'NO CUMPLE',
    norma: 19.2, validada: null, sinValidar: true, propuesta: 159.55, propTxt: '159.55' };
  const unidad = Object.assign({}, caleta, { amb: 'CE-012 · CONS. GASTROENTEROLOGIA 01', propuesta: 20.98, propTxt: '20.98 (CE-012 17.27 + CE-012a 3.71)' });
  const sinFila = Object.assign({}, caleta, { amb: 'CI-011 · ESCALERA', propuesta: null, propTxt: '' });
  const sechura = { amb: 'A-237cex · PSICOPROFILAXIS', nivel: 'Primer Nivel', subdep: 'UPSS CONSULTA EXTERNA', regla: 'Psicoprofilaxis', tiene: '33.00', ver: 'NO CUMPLE', norma: 36, validada: 9.4 };
  const fC = R.rdsFila(caleta), cC = R.rdsCols(caleta), fS = R.rdsFila(sechura), cS = R.rdsCols(sechura);
  ok(cC[8] === 'Área propuesta' && fC[8] === '159.55' && fC[7] === '19.20' && cC.length === R.RDS_COLS.length && cC.slice(0, 8).join() === R.RDS_COLS.slice(0, 8).join(),
     'LA CALETA (sin oficio DIRESA): la ultima fila de la ficha es "Área propuesta" con el area de la propuesta (CE-108 Hall Publico: 159.55), no "Validada" vacia');
  ok(R.rdsFila(unidad)[8] === '20.98 (CE-012 17.27 + CE-012a 3.71)' && R.rdsFila(sinFila)[8] === '—' && R.rdsCols(sinFila)[8] === 'Área propuesta',
     '   con su unidad si la norma la mide junto a sus anexos (20.98 = CE-012 17.27 + CE-012a 3.71); sin fila en la propuesta, "—"');
  ok(cS[8] === 'Validada' && fS[8] === '9.40' && R.rdsFila({ amb: 'X' })[8] === '—' && R.rdsCols({ amb: 'X' }) === R.RDS_COLS,
     'SECHURA y MANCORA (con oficio): "Validada", como siempre');
  const doc = R.rdsHtml({ proyecto: 'Hospital La Caleta', categoria: 'III-1', fuente: 'DIRESA (sin oficio aun: propuesta pendiente)', fecha: '12/10/2026' },
    [{ amb: caleta.amb, vals: fC, cols: cC }, { amb: sechura.amb, vals: fS, cols: cS }, { amb: 'vieja', vals: fS }]);
  ok(valorEnFicha(doc, 1, 'Área propuesta') === '159.55' && valorEnFicha(doc, 1, 'Validada') === null && valorEnFicha(doc, 2, 'Validada') === '9.40' &&
     valorEnFicha(doc, 2, 'Área propuesta') === null && valorEnFicha(doc, 3, 'Validada') === '9.40',
     'el .doc: la ficha de La Caleta dice "Área propuesta 159.55"; la de Sechura, "Validada 9.40" (y una ficha sin rotulos propios, los de siempre)');

  // con los datos reales de La Caleta (pma-caleta.js) y el motor del auditor
  const iM = leer('public/js/modo-inmersivo.js');
  const cx = { console, Math, JSON, String, Array, Object, Number, isFinite, parseFloat, Set, Map, RegExp };
  vm.createContext(cx);
  const iST = app.indexOf('const sinTildes = '), iNR = app.indexOf('const NR = {');
  vm.runInContext(leer('public/js/pma-proyectos.js') + '\n' + leer('public/js/pma-caleta.js') + '\n' + leer('public/js/norma-rm045.js') + '\n' +
    app.slice(iST, app.indexOf(';\n', iST) + 1) + '\n' + app.slice(iNR, app.indexOf('};', iNR) + 2) + '\n' +
    ['nrUpssNorm', 'nrMismaUpss', 'nrBonoUpss', 'nrNormaliza', 'nrMatch', 'nrAreaDe', 'nrEvalua', 'pmaProy', 'pmaCodigoDe', 'pmaBusca', 'pmaBuscaDiresa', 'nrExigeDe',
     'nrProyDeCat', 'nrNormaNombre', 'nrEs119', 'nrRotuloFuente', 'nr119Cuadro', 'nr119Notas', 'nr119Regla', 'nrAreaNum', 'nr119MapaModelo', 'nr119ExigeDe', 'nrSinValidar', 'nrPropuestaDe'].map(n => fn(app, n)).join('\n') +
    '\nthis.NR = NR; this.X = { nrExigeDe, nrSinValidar, nrPropuestaDe };', cx);
  const X = cx.X;
  cx.rooms = [{ cod: 'CE-012', label: '101 · CONS. GASTROENTEROLOGIA 01', name: 'CONS. GASTROENTEROLOGIA 01', area: 17.27 }, { cod: 'CE-012a', label: '102 · 1/2 S.H.', name: '1/2 S.H.', area: 3.71 },
    { cod: 'CE-021', label: 'CONS. INFECTOLOGIA', name: 'CONS. INFECTOLOGIA', area: 14.99 }, { cod: 'CE-021a', label: '1/2 S.H.', name: '1/2 S.H.', area: 1.8 },
    { cod: 'CE-108', label: 'HALL PUBLICO', name: 'HALL PUBLICO', area: 117.49 }, { cod: 'CI-011', label: 'ESCALERA 01', name: 'ESCALERA 01', area: 38.33 }];
  const prop = (fuente, cod) => { vm.runInContext("NR.proy = 'caleta'; NR.cat = 'III-1'; NR.fuente = '" + fuente + "'; NR._mapa119 = null;", cx); const r = cx.rooms.find(x => x.cod === cod); return X.nrPropuestaDe(X.nrExigeDe(r)); };
  const d108 = prop('diresa', 'CE-108'), d012 = prop('diresa', 'CE-012'), n012 = prop('normativo', 'CE-012'), n012a = prop('normativo', 'CE-012a'), n021 = prop('normativo', 'CE-021'), dCI = prop('diresa', 'CI-011');
  ok(X.nrSinValidar('caleta') && !X.nrSinValidar('sechura') && !X.nrSinValidar('mancora') &&
     d108.area === 159.55 && d108.txt === '159.55' && d012.area === 17.27 && d012.txt === '17.27',
     'el area propuesta sale de la propuesta cargada (100022-SHYD1-…-000001 R01): CE-108 Hall Publico 159.55, CE-012 17.27; La Caleta es "sin validar", Sechura y Mancora no');
  ok(n012.area === 20.98 && n012.txt === '20.98 (CE-012 17.27 + CE-012a 3.71)' && n012a.area === 3.71 && n021.txt === '17.49 (CE-021 14.99 + CE-021a 2.50)' && dCI.area === 38.33,
     '   con la fuente Normativo (que mide la unidad): CE-012 + su medio bano 20.98, CE-021 + el suyo 17.49 (la propuesta le da 2.50 al medio bano; el modelo 1.80); el anexo, lo suyo');

  console.log('--- 3. El servidor REAL y el visor: el Room Data Sheet de La Caleta ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v397-')), puerto = 42600 + Math.floor(Math.random() * 90);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v397.js');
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
    const sesC = JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [{ id: IFED, name: 'MD-FED-100022.nwd', urn: b64(VFED), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2' }], nav: { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' } });
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SESC: sesC, CAP: process.env.V397_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(150)
  return None
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
def dialogo(d):
  d.accept()
def ficha(pg, cod):
  # en el panel del Room Data Sheet: "Cargar captura" del ambiente, como con el raton
  i=pg.evaluate("c => NR.aud.filas.findIndex(f => f.amb.indexOf(c + ' ') === 0)", cod)
  pg.click('#rdsLista button[data-rds-cap="' + str(i) + '"]')
  espera(pg, "i => RDS.fichas.some(f => f.i === i)", 15000, i)
  return i
def genera(pg):
  with pg.expect_download() as dl:
    pg.click("#rdsGen")
  return { "nombre": dl.value.suggested_filename, "doc": open(dl.value.path(), encoding="utf-8-sig").read() }
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ce=b.new_context()
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    R["invita"]=ce.request.post(B+"/api/acceso/invitar", data={"correo":"carla@anin.gob.pe","nombre":"Carla","clave":"Clave12345"}).status
    cc=b.new_context(viewport={"width":1500,"height":900}, accept_downloads=True)
    cc.add_init_script("window.__visorFalsoOpciones = { edificio: true, caleta: true };")
    cc.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
    cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
    cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
    R["entra"]=cc.request.post(B+"/api/acceso/entrar", data={"codigo":"carla@anin.gob.pe","clave":"Clave12345"}).status
    cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-carla","nombre":"Carla","portal":True})
    pg=cc.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", dialogo)
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SESC"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    R["tRooms"]=espera(pg, "() => typeof rooms !== 'undefined' && rooms.length >= 7", 30000)
    pg.evaluate("() => activaModulo('norma')")
    R["tAbre"]=espera(pg, "() => !document.getElementById('nrPanel').classList.contains('hidden')", 10000)
    # ===== fuente Diresa (sin oficio: compara con la propuesta), como en la captura de Erick =====
    pg.evaluate("() => { $('nrFuente').value = 'diresa'; $('nrFuente').dispatchEvent(new Event('change')); }")
    pg.click("#nrTodos"); pg.wait_for_timeout(700)
    R["filasD"]=pg.evaluate("() => NR.aud.filas.map(f => [f.amb.split(' ')[0], f.sinValidar, f.propuesta, f.propTxt, f.validada, f.norma])")
    pg.evaluate("() => document.getElementById('rdsBtn').click()")
    R["tRds"]=espera(pg, "() => !document.getElementById('rdsPanel').classList.contains('hidden') && document.querySelectorAll('#rdsLista button[data-rds-cap]').length > 0", 10000)
    ficha(pg, "CE-012"); ficha(pg, "CQ-005")
    if CAP:
      try: pg.locator("#rdsPanel").screenshot(path=CAP+"/v1.396-rds-panel.png")
      except Exception as x: R["err"].append("foto: "+str(x)[:120])
    R["docD"]=genera(pg)
    # ===== fuente Normativo (NTS 119, que mide la unidad con sus anexos) =====
    pg.evaluate("() => { RDS.fichas = []; $('nrFuente').value = 'normativo'; $('nrFuente').dispatchEvent(new Event('change')); }")
    pg.click("#nrTodos"); pg.wait_for_timeout(700)
    pg.evaluate("() => { rdsAbre(); }")
    pg.wait_for_timeout(300)
    ficha(pg, "CE-012"); ficha(pg, "CE-021")
    R["docN"]=genera(pg)
  except Exception as x:
    R["excepcion"]=str(x)[:900]
  b.close()
print(json.dumps(R, default=str))
`);
    const corre = (args, ms) => new Promise((res4) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res4({ o, e: e2 }); }); });
    const sal = await corre([path.join(datosDir, 'v.py'), path.join(datosDir, 'conf.json')], 600000);
    try { RB = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  }
  if (RB) {
    const Q = RB;
    if (process.env.V397_DEBUG) fs.writeFileSync(process.env.V397_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    const fD = (c) => (Q.filasD || []).find(f => f[0] === c) || [];
    ok(Q.invita === 200 && Q.entra === 200 && Q.tRooms != null && Q.tAbre != null && fD('CE-012')[1] === true && fD('CE-012')[2] === 17.27 && fD('CE-012')[4] == null &&
       fD('CQ-005')[2] === 65.54 && fD('CI-011')[2] === 38.33,
       'EL VISOR con un modelo de La Caleta, fuente Diresa (sin oficio): cada ambiente auditado lleva su area propuesta (CE-012 17.27, CQ-005 65.54) y ninguna validada');
    const dD = (Q.docD || {}).doc || '', dN = (Q.docN || {}).doc || '';
    ok((Q.docD || {}).nombre === 'Room-data-sheet.doc' && /Fuente de areas:<\/td><td>DIRESA \(sin oficio aun: propuesta pendiente\)/.test(dD) &&
       valorEnFicha(dD, 1, 'Área propuesta') === '17.27' && valorEnFicha(dD, 2, 'Área propuesta') === '65.54' && valorEnFicha(dD, 1, 'Validada') === null && valorEnFicha(dD, 2, 'Validada') === null &&
       /CE-012/.test((dD.split('<h2 style="page-break-before:always">')[1] || '').slice(0, 120)) && /CQ-005/.test((dD.split('<h2 style="page-break-before:always">')[2] || '').slice(0, 120)),
       'EL ROOM DATA SHEET (.doc, "Generar" en el panel): la fila es "Área propuesta" con el area de la propuesta (CE-012 17.27; CQ-005 65.54), ya no "Validada —"');
    ok(valorEnFicha(dN, 1, 'Área propuesta') === '20.98 (CE-012 17.27 + CE-012a 3.71)' && valorEnFicha(dN, 1, 'Tiene') === '20.98' &&
       valorEnFicha(dN, 2, 'Área propuesta') === '17.49 (CE-021 14.99 + CE-021a 2.50)' && valorEnFicha(dN, 2, 'Tiene') === '16.79',
       '   con la fuente Normativo, la de la unidad que mide la NTS 119, junto a lo que tiene el modelo (CE-012: 20.98 y 20.98; CE-021: 17.49 propuesta y 16.79 en el modelo)');
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 400) : ''));
  } else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.396 EN ORDEN ==');
})();
