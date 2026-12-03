/*
 * BATERIA v1.402 — EL INDICE LIVIANO (el "federado liviano", paso 2 del plan para La Caleta).
 *
 * La prueba de capacidad lo midio: el visor de Autodesk carga los 26 modelos del hospital en un minuto sin caerse. Lo que
 * tumbaba la pestana era el indice que ESTE visor arma encima (una copia de todas las propiedades de todos los elementos).
 * Con un federado grande el indice pasa a liviano: solo las propiedades utiles, pedidas a Autodesk con propFilter; las
 * demas quedan pendientes y se leen de la base de Autodesk al elegirlas en un filtro.
 *   1. El codigo.
 *   2. Unidad: cuando es liviano (decideLiviano) y que nombres entran (nombresLivianos), con las piezas de app.js.
 *   3. El servidor REAL y el visor de prueba (su getBulkProperties2 respeta propFilter y cuenta lo entregado):
 *      L1 7 modelos: liviano. Los lotes van con propFilter (sin "ColorRaro"), se entregan muchas menos propiedades, el
 *         indice tiene los campos ● y los esenciales, "ColorRaro" (no esencial) queda pendiente y en el desplegable
 *         ("se lee al elegirla"); al elegir "ColorRaro" en un filtro se lee de Autodesk (lotes con propFilter ["ColorRaro"])
 *         y el filtro se llena; el filtro por sectores sigue funcionando; el cartel y la ventana Memoria lo dicen;
 *      L2 2 modelos: completo, como siempre (sin propFilter; "ColorRaro" indexado de entrada);
 *      L3 el ajuste manda: "completo" con 7 modelos no es liviano; "liviano siempre" con 2 modelos si;
 *      L5 (revision independiente) anadir un modelo a la sesion con un filtro bajo demanda puesto: la propiedad vuelve a
 *         pendiente y el filtro se relee con los 8 modelos conservando lo marcado; quitar un modelo lo deja en pie;
 *         "Indexar TODO" desde el liviano deja el indice completo y sin pendientes.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const MB = 1048576;

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), mem = leer('public/js/memoria.js'), idx = leer('public/index.html');
  ok(app.includes('const LIVIANO_MODELOS = 6;') && app.includes('const LIVIANO_BYTES = 1.5e9;') && app.includes('const LIVIANO_ENTRADAS = 8e6;') && app.includes('function decideLiviano(est, modo) {') &&
     app.includes("const liviano = !indiceCompleto && decideLiviano({ modelos: models.length, bytes: pesoFederado(), entradas: (from ? entradasIndice() : 0) + todas }, indiceModo());") &&
     app.includes('const opLote = propFilter ? { needsExternalId: false, propFilter: propFilter, ignoreHidden: false } : { needsExternalId: false };') &&
     app.includes("if (!indiceCompleto && !liviano && decideEsenciales(util, yaHay, topeEnt)) soloEsenciales = true;"),
     'app.js: con un federado grande (6 modelos, 1,5 GB o 8 millones de entradas estimadas, o por el ajuste) el indice es liviano: solo lo esencial y pedido a Autodesk con propFilter');
  ok(app.includes('function cargaParamBajoDemanda(label) {') && app.includes("m.getBulkProperties2(x.ids, { needsExternalId: false, propFilter: [pend.nombre], ignoreHidden: false }, (res) => {") &&
     app.includes("if (!vals && esPendiente(f.param)) {") && app.includes("const list = (lista0 || []).filter(p => props.byParam.has(p) || esPendiente(p));") &&
     app.includes("props.params = (props.params || []).filter(p => props.byParam.has(p) || esPendiente(p));") && app.includes('function sueltaDemanda() {') &&
     mem.includes('id="memIndiceModo"') && mem.includes("W.localStorage.setItem('visor.indiceModo', im.value)") && /js\/app\.js\?v=547/.test(idx) && !/\?v=473/.test(idx),
     'app.js: las demas propiedades quedan pendientes, siguen en el desplegable y se leen de la base de Autodesk al elegirlas (y se sueltan las que nadie usa); Memoria › Indice elige el modo; token 471');

  console.log('--- 2. Unidad ---');
  const rf = require('./reporte-forma');
  const U = { console }; vm.createContext(U);
  vm.runInContext(rf.fuentesComunes(['INTERNAL_TAB', 'CANON_PREFIX', 'CANON', 'ESENCIALES', 'esEsencial', 'LIVIANO_MODELOS', 'LIVIANO_BYTES', 'LIVIANO_ENTRADAS', 'decideLiviano', 'nombresLivianos']) +
                 '\nthis.decideLiviano = decideLiviano; this.nombresLivianos = nombresLivianos;', U);
  ok(U.decideLiviano({ modelos: 6, bytes: 1e8, entradas: 1e5 }, 'auto') === true && U.decideLiviano({ modelos: 5, bytes: 1e8, entradas: 1e5 }, 'auto') === false &&
     U.decideLiviano({ modelos: 2, bytes: 1.6e9, entradas: 1e5 }, 'auto') === true && U.decideLiviano({ modelos: 2, bytes: 1e8, entradas: 9e6 }, 'auto') === true &&
     U.decideLiviano({ modelos: 26, bytes: 6.2e9, entradas: 5e7 }, 'completo') === false && U.decideLiviano({ modelos: 1, bytes: 1e6, entradas: 1e3 }, 'liviano') === true,
     'decideLiviano: 6 modelos, 1,5 GB u 8 millones de entradas -> liviano; el ajuste "completo" o "liviano" manda');
  const card = new Map([['Category\u0000__category__', 1], ['Nivel\u0000Elemento', 1], ['CGM_Sector\u0000Datos', 1], ['ColorRaro\u0000Datos', 1], ['Comentarios\u0000Datos', 1], ['Marca\u0000Datos', 1], ['Type Name\u0000Item', 1]]);
  const nl = U.nombresLivianos(card);
  ok(nl.includes('Category') && nl.includes('Nivel') && nl.includes('CGM_Sector') && nl.includes('Comentarios') && nl.includes('Marca') && nl.includes('Type Name') && !nl.includes('ColorRaro') && nl.length === 6,
     'nombresLivianos: lo que alimenta los campos normalizados, los sectores, los CGM/ANIN, nombres y marcas entra; "ColorRaro" no (queda pendiente)');

  console.log('--- 3. El servidor REAL y el visor de prueba ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v403-')), puerto = 43200 + Math.floor(Math.random() * 90);
  const ver = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v;
  const LIN = ['ARQ01', 'ARQ02', 'EST01', 'EME01', 'MEC01', 'CIV01', 'ELE01', 'PAI01'];
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v403.js');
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
    const doc = (l) => ({ id: 'urn:adsk.wipprod:dm.lineage:' + l, name: '100022-' + l + '.rvt', urn: b64(ver(l, 1)), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2', storageSize: 50 * MB });
    const PROPS = [['CGM_Sector', 'S#%3'], ['ColorRaro', 'Rojo#%2'], ['Comentarios', 'C#'], ['Marca', 'M#']];
    const PRUEBA = LIN.map(l => ({ clave: l, piezas: 60, pisos: 3, props: PROPS }));
    const OPC = { modelosPrueba: PRUEBA, bytesPorPieza: 40000, urnEstricto: true };
    const ses = (n) => JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: LIN.slice(0, n).map(doc), nav });
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, OPC, SES7: ses(7), SES8: ses(8), SES2: ses(2), CAP: process.env.V403_CAPTURAS || '' }));
    fs.writeFileSync(path.join(datosDir, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""
R={"err":[], "dialogos":[]}
def espera(pg, js, ms, arg=None):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js, arg): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(100)
  return None
def dialogo(d):
  R["dialogos"].append(d.type + ": " + d.message[:400])
  try: d.accept()
  except Exception: pass
def contexto(b, quien, modo):
  cc=b.new_context(viewport={"width":1500,"height":900})
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(C["OPC"]) + ";")
  cc.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); " + ("localStorage.setItem('visor.indiceModo', '" + modo + "');" if modo else "") + " } catch (e) {}")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  cc.request.post(B+"/api/acceso/entrar", data={"codigo":quien+"@anin.gob.pe","clave":"Clave12345"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return cc, pg
LISTO="() => !!(typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0)"
ESTADO="""() => ({ modelos: models.length, liviano: indiceLiviano, params: props.params.slice(), enIndice: [...props.byParam.keys()], pendientes: props.pendientes ? [...props.pendientes.keys()] : null,
  lotes: (window.__visorFalso.lotes || []).map(l => l.filtro ? l.filtro.slice().sort().join('|') : 'TODO'), entregadas: window.__visorFalso.propsEntregadas || 0,
  hint: document.getElementById('paramHint').innerText, categorias: props.byParam.get(CANON_PREFIX + 'Categoria').size, sector: props.byParam.get('CGM_Sector') ? props.byParam.get('CGM_Sector').size : null,
  grupoSector: paramsDeGrupo(GRUPOS_VIRT[0]).slice(), total: props.total })"""
def federa(b, quien, modo, ses):
  cc, pg = contexto(b, quien, modo)
  pg.goto(B+"/acceso")
  pg.evaluate("s => localStorage.setItem('visor_session', s)", ses)
  pg.goto(B+"/?entrar=1&interfaz=nueva")
  t=espera(pg, LISTO, 120000)
  pg.wait_for_timeout(800)
  return cc, pg, t
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ce=b.new_context()
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    for q in ["nora", "raul", "sara", "tomas"]: ce.request.post(B+"/api/acceso/invitar", data={"correo":q+"@anin.gob.pe","nombre":q,"clave":"Clave12345"})
    ce.close()
    # ===== L1) 7 modelos: liviano =====
    c1, p1, R["L1_t"] = federa(b, "nora", "", C["SES7"])
    R["L1"]=p1.evaluate(ESTADO)
    R["L1_opciones"]=p1.evaluate("() => { const h = paramOptions(''); return { colorRaro: /ColorRaro \(se lee al elegirla\)/.test(h), sector: /CGM_Sector \(3\)/.test(h) }; }")
    # elegir "ColorRaro" en un filtro: se lee de Autodesk
    p1.evaluate("() => { try { document.getElementById('btnFiltros') && document.getElementById('btnFiltros').click(); } catch (e) {} addFilter('ColorRaro'); }")
    R["L1_leyendo"]=p1.evaluate("() => { const f = filters.find(x => x.param === 'ColorRaro'); return { leyendo: !!(f && f.leyendo), txt: [...document.querySelectorAll('#filters .hint')].map(x => x.textContent).filter(t => /Leyendo/.test(t)).join(' | ') }; }")
    R["L1_d_t"]=espera(p1, "() => { const f = filters.find(x => x.param === 'ColorRaro'); return !!(f && !f.leyendo && f.values.length === 2); }", 30000)
    R["L1_demanda"]=p1.evaluate("""() => { const f = filters.find(x => x.param === 'ColorRaro'); return { valores: f.values.map(v => v.value + ':' + v.ids.length).sort(), pendiente: props.pendientes.has('ColorRaro'), enIndice: props.byParam.has('ColorRaro'),
      lotes: (window.__visorFalso.lotes || []).slice(-2).map(l => l.filtro), params: props.params.includes('ColorRaro') }; }""")
    # el filtro por sectores sigue
    p1.evaluate("() => alternaGrupo('sector')")
    p1.wait_for_timeout(300)
    R["L1_sector"]=p1.evaluate("() => { const f = filters.find(x => x.grupo === 'sector'); return f ? f.values.map(v => v.value + ':' + v.ids.length).sort() : null; }")
    # marcar un valor y ANADIR un modelo a la sesion: la propiedad vuelve a pendiente y el filtro se relee con los 8 modelos
    p1.evaluate("() => { const f = filters.find(x => x.param === 'ColorRaro'); f.selected.add('Rojo1'); }")
    p1.evaluate("d => loadModels([d], true)", json.loads(C["SES8"])["docs"][7])
    R["L5_t"]=espera(p1, "() => { const f = filters.find(x => x.param === 'ColorRaro'); return !!(f && !indiceEnMarcha && models.length === 8 && !f.leyendo && f.values.length === 2 && f.values.every(v => v.ids.length === 240)); }", 60000)
    R["L5"]=p1.evaluate("() => { const f = filters.find(x => x.param === 'ColorRaro'); return { modelos: models.length, total: props.total, valores: f.values.map(v => v.value + ':' + v.ids.length).sort(), marcados: [...f.selected], pendiente: props.pendientes.has('ColorRaro'), enIndice: props.byParam.has('ColorRaro'), liviano: indiceLiviano }; }")
    # quitar un modelo: el filtro sigue en pie
    p1.evaluate("() => quitaModelos([0])")
    R["L5q_t"]=espera(p1, "() => !indiceEnMarcha && models.length === 7", 60000)
    p1.wait_for_timeout(500)
    R["L5q"]=p1.evaluate("() => { const f = filters.find(x => x.param === 'ColorRaro'); return { modelos: models.length, param: f ? f.param : null, valores: f ? f.values.map(v => v.value + ':' + v.ids.length).sort() : null, params: props.params.includes('ColorRaro'), enIndice: props.byParam.has('ColorRaro') }; }")
    # Indexar TODO desde el liviano
    espera(p1, "() => !!document.getElementById('btnIndexAll')", 15000)
    p1.evaluate("() => document.getElementById('btnIndexAll').click()")
    R["L5i_t"]=espera(p1, "() => !indiceEnMarcha && !indiceLiviano && props.byParam.has('ColorRaro') && props.byParam.has('Comentarios')", 90000)
    R["L5i"]=p1.evaluate("() => ({ liviano: indiceLiviano, pendientes: props.pendientes ? props.pendientes.size : null, colorRaro: props.byParam.get('ColorRaro') ? props.byParam.get('ColorRaro').size : null, hint: document.getElementById('paramHint').innerText })")
    # la ventana Memoria
    p1.click("#btnMemoria")
    espera(p1, "() => !!document.getElementById('memIndiceModo')", 15000)
    R["L1_memoria"]=p1.evaluate("() => ({ modo: document.getElementById('memIndiceModo').value, txt: document.getElementById('memIndiceLinea').innerText })")
    if CAP:
      try: p1.locator("#memPanel").screenshot(path=CAP+"/v1.402-memoria.png")
      except Exception as x: R["err"].append("foto1: "+str(x)[:120])
    c1.close()
    # ===== L2) 2 modelos: completo =====
    c2, p2, R["L2_t"] = federa(b, "raul", "", C["SES2"])
    R["L2"]=p2.evaluate(ESTADO)
    c2.close()
    # ===== L3) el ajuste manda =====
    c3, p3, R["L3_t"] = federa(b, "sara", "completo", C["SES7"])
    R["L3"]=p3.evaluate(ESTADO)
    c3.close()
    c4, p4, R["L4_t"] = federa(b, "tomas", "liviano", C["SES2"])
    R["L4"]=p4.evaluate(ESTADO)
    c4.close()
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
    if (process.env.V403_DEBUG) fs.writeFileSync(process.env.V403_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    seccion('L1', () => {
      const s = Q.L1 || {}, lotes = s.lotes || [], conFiltro = lotes.filter(l => l !== 'TODO');
      ok(Q.L1_t != null && s.modelos === 7 && s.liviano === true && conFiltro.length >= 7 && conFiltro.every(l => /Category/.test(l) && /CGM_Sector/.test(l) && /Nivel/.test(l) && !/ColorRaro/.test(l)) &&
         s.categorias >= 2 && s.sector === 3 && s.total === 420 && (s.enIndice || []).includes('CGM_Sector') && (s.enIndice || []).includes('Marca') && !(s.enIndice || []).includes('ColorRaro'),
         'INDICE LIVIANO con 7 modelos: los lotes de propiedades van con propFilter (Category, Nivel, CGM_Sector, Marca...; "ColorRaro" no), el indice tiene ● Categoria, CGM_Sector (3), Marca y los 420 elementos; lo no esencial (ColorRaro) no esta en la pestana');
      ok((s.pendientes || []).join() === 'ColorRaro' && (s.params || []).includes('ColorRaro') &&
         (Q.L1_opciones || {}).colorRaro === true && (Q.L1_opciones || {}).sector === true && /Indice liviano: \d+ elementos/.test(s.hint || '') && /las demas propiedades se leen al elegirlas/.test(s.hint || ''),
         '   esa queda PENDIENTE: sigue en el desplegable de filtros ("se lee al elegirla") y el cartel dice "Indice liviano"');
      const d = Q.L1_demanda || {}, l = Q.L1_leyendo || {};
      ok(l.leyendo === true && /Leyendo «ColorRaro» de la base de Autodesk/.test(l.txt || '') && Q.L1_d_t != null && (d.valores || []).join() === 'Rojo0:210,Rojo1:210' && d.pendiente === false && d.enIndice === true &&
         (d.lotes || []).every(f => Array.isArray(f) && f.length === 1 && f[0] === 'ColorRaro') && d.params === true,
         '   al elegir "ColorRaro" en un filtro se lee de la base de Autodesk (lotes con propFilter ["ColorRaro"], mientras la tarjeta dice "Leyendo…") y el filtro se llena: Rojo0 (210), Rojo1 (210)');
      ok(Array.isArray(Q.L1_sector) && Q.L1_sector.join() === 'S0:140,S1:140,S2:140' && (s.grupoSector || []).join() === 'CGM_Sector',
         '   el filtro por SECTORES sigue igual (CGM_Sector es esencial: S0, S1, S2 con 140 cada uno)');
      const m = Q.L1_memoria || {};
      ok(m.modo === 'auto' && /Ahora: completo/.test(m.txt || ''),
         '   Memoria › "Indice de propiedades": automatico (y, tras "Indexar TODO", dice que ahora es completo)');
    });
    seccion('L5', () => {
      const a = Q.L5 || {}, q = Q.L5q || {}, t = Q.L5i || {};
      ok(Q.L5_t != null && a.modelos === 8 && a.total === 480 && a.liviano === true && (a.valores || []).join() === 'Rojo0:240,Rojo1:240' && (a.marcados || []).join() === 'Rojo1' && a.pendiente === false && a.enIndice === true,
         'ANADIR UN MODELO a la sesion con un filtro bajo demanda puesto: la propiedad se vuelve a leer con los 8 modelos (Rojo0 240, Rojo1 240) y lo marcado se conserva (Rojo1)');
      ok(Q.L5q_t != null && q.modelos === 7 && q.param === 'ColorRaro' && (q.valores || []).join() === 'Rojo0:210,Rojo1:210' && q.params === true && q.enIndice === true,
         '   quitar un modelo deja el filtro en pie (7 modelos: 210 y 210)');
      ok(Q.L5i_t != null && t.liviano === false && (t.pendientes === 0 || t.pendientes === null) && t.colorRaro === 2 && !/liviano/i.test(t.hint || ''),
         '   "Indexar TODO" desde el liviano: el indice queda completo, sin pendientes');
    });
    seccion('L2', () => {
      const s = Q.L2 || {};
      ok(Q.L2_t != null && s.modelos === 2 && s.liviano === false && (s.lotes || []).length > 0 && (s.lotes || []).every(l => l === 'TODO') && (s.enIndice || []).includes('ColorRaro') && s.pendientes === null &&
         /Indice al dia|elementos - \d+ propiedades/.test(s.hint || '') && !/liviano/i.test(s.hint || ''),
         'CON 2 MODELOS, COMPLETO como siempre: sin propFilter, "ColorRaro" indexado de entrada, sin pendientes; entrego ' + ((s.entregadas || 0) / Math.max(1, s.total)).toFixed(1) + ' propiedades por elemento contra ' + (((Q.L1 || {}).entregadas || 0) / Math.max(1, (Q.L1 || {}).total || 1)).toFixed(1) + ' del liviano');
    });
    seccion('L3', () => {
      const a = Q.L3 || {}, c = Q.L4 || {};
      ok(a.modelos === 7 && a.liviano === false && (a.lotes || []).every(l => l === 'TODO') && c.modelos === 2 && c.liviano === true && (c.lotes || []).some(l => l !== 'TODO') && (c.pendientes || []).includes('ColorRaro'),
         'EL AJUSTE MANDA: "completo" con 7 modelos no es liviano; "liviano siempre" con 2 modelos si');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 600) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron: ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.402 EN ORDEN ==');
})();
