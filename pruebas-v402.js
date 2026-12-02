/*
 * BATERIA v1.401 — UN MODELO DAÑADO EN AUTODESK NO BLOQUEA A LOS DEMAS (prueba de capacidad y visor).
 *
 * Lo que mostro la prueba de capacidad de La Caleta (v1.400): «...ARQ-E3-010000.rvt» (un anfitrion solo de vinculos) carga
 * con 0 piezas y el visor de Autodesk escribe «Failed to fetch resource: .../geometry_ptrs.hl» y «.../materials_ptrs.hl»;
 * despues de el, a TODOS los modelos siguientes les deja de llegar la geometria. Sin el, los 26 modelos cargaron en 1 min.
 *   1. El codigo.
 *   2. Unidad: la senal (0 piezas + esos errores desde que empezo a cargar), pura, en app.js.
 *   3. El servidor REAL, un Autodesk de mentira como el de verdad y el visor de prueba con un modelo DAÑADO que contamina
 *      la pestana:
 *      D1 prueba de capacidad: la fila dice «DAÑADO en Autodesk» (no «sin geometria»), la ronda se corta y lo dice;
 *         «Quitarlo de la lista» lo saca, queda anotado y «Agregar los de esta carpeta» ya no lo trae; «Olvidar las marcas»;
 *      D2 el visor, federando con el dañado en medio (la contaminacion se va al descargarlo): se quita en el acto, los
 *         demas cargan con su geometria, el aviso lo dice, queda anotado en el navegador y la sesion no lo lleva;
 *      D3 el visor, cuando descargarlo no basta: el aviso dice que los siguientes no terminaron de recibir su geometria
 *         y que se vuelva a federar sin el;
 *      D4 al volver a elegir el archivo anotado en "Modelos": pregunta antes de incluirlo;
 *      D5 (revision independiente) el dañado como PRIMER modelo y los demas con la geometria llegando despacio: el aviso
 *         espera a que termine de llegar y no acusa a nadie.
 */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const MB = 1048576;

(async () => {
  console.log('--- 1. El codigo ---');
  const app = leer('public/js/app.js'), cap = leer('public/js/capacidad.js'), pag = leer('public/capacidad.html'), idx = leer('public/index.html'), aj = leer('public/js/ajustes.js');
  ok(app.includes("const ES_ERROR_PTRS = /Failed to fetch resource.*(geometry|materials)_ptrs\\.hl/i;") && app.includes('function esModeloDanado(piezas, errores, desde) {') &&
     app.includes("cargaModeloNodo(doc, node, opts, it, refPoint).then(m => compruebaDanado(m, it, desdeCarga)).then(m => {") && app.includes('    descargaModeloVisor(m);\n    anotaDanado(it);\n    return null;') &&
     app.includes("if (danadoConocido({ urn: r.urn, id: it.id })) {") && app.includes("const DANADOS_CLAVE = 'visorModelosDanados';") && !/^(visor\.|visor_|vbim\.)/.test('visorModelosDanados') &&
     aj.includes("const PREFIJOS = ['visor.', 'visor_', 'vbim.', 'seguimiento_bim_v3'];"),
     'app.js: al federar, un modelo con 0 piezas y esos errores de Autodesk se quita por el MISMO camino que "Quitar modelo" (descargaModeloVisor) antes de seguir con el siguiente; queda anotado en este navegador (no viaja al servidor) y se pregunta al volver a elegirlo');
  ok(cap.includes("const CLAVE_DAN = 'pruebaCapacidad.danados';") && cap.includes("fila.estado = danado ? 'danado' : 'vacio';") && cap.includes("if (danado) { anotaDanado(it); fin = 'danada'; r.nota = it.nombre; }") &&
     cap.includes('data-quita-danado=') && cap.includes("if (esDanado(m)) { agrega.danados++; continue; }") && pag.includes('<div id="capDanados" class="hint capAviso hidden"></div>') &&
     /js\/capacidad\.js\?v=545/.test(pag) && /js\/app\.js\?v=545/.test(idx) && !/\?v=473/.test(idx + pag),
     'capacidad.js: la fila «DAÑADO en Autodesk» corta la ronda; «Quitarlo de la lista» lo anota y no se vuelve a agregar con la carpeta; token de cache 471');

  console.log('--- 2. Unidad ---');
  const rf = require('./reporte-forma');
  const U = {}; vm.createContext(U);
  vm.runInContext(rf.fuentesComunes(['ES_ERROR_PTRS', 'esModeloDanado']) + '\nthis.esModeloDanado = esModeloDanado;', U);
  const E = (t, txt) => ({ t, txt });
  const errs = [E(100, 'Failed to fetch resource: https://cdn.derivative.autodesk.com/modeldata/file/urn:adsk.fluent:fs.file:x/2/output/Resource/Vista 3D/abc/materials_ptrs.hl'), E(101, 'undefined'),
                E(101, 'Failed to fetch resource: https://cdn.derivative.autodesk.com/.../geometry_ptrs.hl')];
  ok(U.esModeloDanado(0, errs, 50) === true && U.esModeloDanado(0, errs, 500) === false && U.esModeloDanado(8079, errs, 50) === false && U.esModeloDanado(0, [E(100, 'Failed to fetch resource: .../otra_cosa.bin')], 50) === false &&
     U.esModeloDanado(0, [], 50) === false,
     'la senal, pura: 0 piezas Y los errores de sus tablas (geometry_ptrs.hl / materials_ptrs.hl) desde que empezo a cargar; con piezas no; con errores viejos no; con otros errores no (una vista vacia de verdad no es "dañado")');

  console.log('--- 3. El servidor REAL, un Autodesk como el de verdad y el visor de prueba con un modelo dañado ---');
  const datosDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v402-')), puerto = 43100 + Math.floor(Math.random() * 90);
  const ver = (lin, v) => 'urn:adsk.wipprod:fs.file:vf.' + lin + '?version=' + v;
  const MOD = { ARQ01: ['100022-SHYD1-000-ZZZ-MBM-ARQ-E3-000002.rvt', 280, 3], DAN01: ['100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000.rvt', 798, 2], MEC01: ['100022-SHYD1-000-ZZZ-MBM-MEC-E3-000201.rvt', 310, 4], EME01: ['100022-SHYD1-000-ZZZ-MBM-EME-E3-000100.rvt', 531, 5] };
  const item = (lin) => ({ type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin, attributes: { displayName: MOD[lin][0] }, relationships: { tip: { data: { type: 'versions', id: ver(lin, MOD[lin][2]) } } } });
  const version = (lin) => ({ type: 'versions', id: ver(lin, MOD[lin][2]), attributes: { displayName: MOD[lin][0], versionNumber: MOD[lin][2], storageSize: Math.round(MOD[lin][1] * MB), lastModifiedTime: '2026-10-01T10:00:00Z' },
    relationships: { item: { data: { type: 'items', id: 'urn:adsk.wipprod:dm.lineage:' + lin } }, derivatives: { data: { type: 'derivatives', id: b64(ver(lin, MOD[lin][2])) } } } });
  const carpeta = (id, nombre) => ({ type: 'folders', id: 'urn:adsk.wipprod:fs.folder:co.' + id, attributes: { name: nombre, displayName: nombre } });
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p2', attributes: { name: '100022-HOSPITAL LA CALETA' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects/b.p2/topFolders') return j({ data: [carpeta('TOP', 'Project Files')], links: {} });
    if (u === '/data/v1/projects/b.p2/folders/urn:adsk.wipprod:fs.folder:co.TOP/contents') return j({ data: [carpeta('ARQ', '01 ARQUITECTURA')], included: [], links: {} });
    if (u === '/data/v1/projects/b.p2/folders/urn:adsk.wipprod:fs.folder:co.ARQ/contents') return j({ data: [item('ARQ01'), item('DAN01'), item('MEC01'), item('EME01')], included: [version('ARQ01'), version('DAN01'), version('MEC01'), version('EME01')], links: {} });
    const t = /^\/data\/v1\/projects\/b\.p2\/items\/urn:adsk\.wipprod:dm\.lineage:(\w+)\/tip$/.exec(u);
    if (t && MOD[t[1]]) return j({ data: version(t[1]) });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r0 => aps.listen(0, '127.0.0.1', r0));
  const env = Object.assign({}, process.env, { PORT: String(puerto), DATOS_DIR: datosDir, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port, PRUEBA_SESION: '1' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'GH_API', 'DATOS_CLAVE']) delete env[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v402.js');
  fs.writeFileSync(envoltorio, leer('server.js').replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const pr = cp.spawn(process.execPath, [envoltorio], { env, cwd: process.cwd() }); let log = ''; pr.stdout.on('data', t => { log += t; }); pr.stderr.on('data', t => { log += t; });
  const vivo = () => new Promise((res3) => { const q = http.get({ host: '127.0.0.1', port: puerto, path: '/acceso', timeout: 5000 }, (x) => { x.resume(); res3(x.statusCode === 200); }); q.on('error', () => res3(false)); });
  let listo = false; for (let i = 0; i < 60 && !listo; i++) { await new Promise(r0 => setTimeout(r0, 500)); listo = await vivo(); }
  ok(listo, 'el servidor arranca'); if (!listo) console.log(log.slice(-1500));
  const tres = threeMin();
  if (!tres) { console.log('FALTA three.js r71 para la biblioteca de mentira (sin red a npm)'); fallos++; }
  let RB = null;
  const doc = (l) => ({ id: 'urn:adsk.wipprod:dm.lineage:' + l, name: MOD[l][0], urn: b64(ver(l, MOD[l][2])), project: '100022-HOSPITAL LA CALETA', proj: 'b.p2', storageSize: Math.round(MOD[l][1] * MB) });
  if (listo && tres) {
    const libRuta = path.join(datosDir, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
    const PRUEBA = [{ clave: 'ARQ01', piezas: 120, pisos: 3 }, { clave: 'DAN01', vacia: true, pisos: 3 }, { clave: 'MEC01', piezas: 45, pisos: 3 }, { clave: 'EME01', piezas: 90, pisos: 3 }];
    const base = { modelosPrueba: PRUEBA, bytesPorPieza: 40000, urnEstricto: true, progreso: true, danado: ['DAN01'] };
    const nav = { hub: 'b.h1', project: 'b.p2', projectName: '100022-HOSPITAL LA CALETA' };
    const SES = JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [doc('ARQ01'), doc('DAN01'), doc('MEC01'), doc('EME01')], nav });
    const sel = (L) => JSON.stringify(L.map(l => Object.assign({ nombre: MOD[l][0], bytes: Math.round(MOD[l][1] * MB) }, doc(l))));
    fs.writeFileSync(path.join(datosDir, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, CAP: process.env.V402_CAPTURAS || '',
      O1: Object.assign({}, base, { contamina: 'hasta-descargar' }), S1: sel(['ARQ01', 'DAN01', 'MEC01', 'EME01']), SES,
      O3: Object.assign({}, base, { contamina: 'siempre' }),
      O5: Object.assign({}, base, { contamina: 'hasta-descargar', msGeometria: 6000 }), SES5: JSON.stringify({ project: '100022-HOSPITAL LA CALETA', docs: [doc('DAN01'), doc('ARQ01'), doc('MEC01')], nav }) }));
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
  R["dialogos"].append(d.type + ": " + d.message[:700])
  try:
    if d.type == "confirm" and "DAÑADO en Autodesk la ultima vez" in d.message and R.get("rechaza"): d.dismiss()
    else: d.accept()
  except Exception: pass
def contexto(b, opc, quien, parado, admin=True):
  cc=b.new_context(viewport={"width":1500,"height":900})
  cc.add_init_script("window.__visorFalsoOpciones = " + json.dumps(opc) + "; window.__capParadoMs = " + str(parado) + ";")
  cc.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros', 'sectores', 'clash', 'planos', 'gis', 'cronograma', 'aconex', 'modelos', 'norma'])); } catch (e) {}")
  cc.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  cc.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  # (cada usuario con su propia sesion en el servidor: los ajustes -y visor_session- se sincronizan por usuario)
  if admin: cc.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  else: cc.request.post(B+"/api/acceso/entrar", data={"codigo":quien+"@anin.gob.pe","clave":"Clave12345"})
  cc.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-"+quien,"nombre":quien,"portal":True})
  pg=cc.new_page()
  pg.on("pageerror", lambda x: R["err"].append((str(x) + " @ " + (pg.url or ""))[:420]))
  pg.on("dialog", dialogo)
  return cc, pg
ULTIMA="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); return r[r.length - 1] || null; } catch (e) { return null; } }"
FIN="() => { try { const r = (JSON.parse(localStorage.getItem('pruebaCapacidad') || '{}').rondas || []); const u = r[r.length - 1]; return !!(u && u.estado !== 'corriendo' && u.estado !== 'preparada' && window.capacidad && window.capacidad._estado().corriendo === null); } catch (e) { return false; } }"
SEL="() => JSON.parse(localStorage.getItem('pruebaCapacidad.seleccion') || '[]').map(m => m.nombre)"
LISTO="() => !!(typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0)"
def entra_en(pg, nombre):
  pg.evaluate("n => { const d = [...document.querySelectorAll('#capCarpeta [data-carpeta]')].find(x => x.innerText.indexOf(n) >= 0); d.click(); }", nombre)
  espera(pg, "n => !document.querySelector('#capCarpeta').innerText.includes('Leyendo') && document.getElementById('capRuta').innerText.indexOf(n) >= 0", 15000, nombre)
  pg.wait_for_timeout(150)
VISOR="() => ({ cargas: window.__visorFalso.cargas || [], docsPedidos: window.__visorFalso.docs || [], busy: (document.getElementById('busyText') || {}).textContent, modelos: models.length, docs: (session.docs || []).map(d => d.name), descargas: window.__visorFalso.descargas || [], danadosLog: window.__visorFalso.danados || [], anotados: JSON.parse(localStorage.getItem('visorModelosDanados') || '[]').map(x => x.name), piezas: models.map(m => m.getFragmentList().getCount()), listos: models.map(m => m.isLoadDone()) })"
with sync_playwright() as p:
  b=p.chromium.launch()
  try:
    ce=b.new_context()
    ce.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
    for q in ["nora", "raul", "sara"]: ce.request.post(B+"/api/acceso/invitar", data={"correo":q+"@anin.gob.pe","nombre":q,"clave":"Clave12345"})
    ce.close()
    # ===== D1) la prueba de capacidad =====
    c1, p1 = contexto(b, C["O1"], "erick", 3000)
    p1.goto(B+"/acceso")
    p1.evaluate("s => localStorage.setItem('pruebaCapacidad.seleccion', s)", C["S1"])
    p1.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    p1.goto(B+"/capacidad.html")
    espera(p1, "() => !!window.capacidad && !document.getElementById('capEmpieza').disabled", 20000)
    R["D1_danadosAntes"]=p1.evaluate("() => document.getElementById('capDanados').classList.contains('hidden')")
    p1.evaluate("() => { document.querySelector('input[name=capRonda][value=B]').checked = true; }")
    p1.click("#capEmpieza")
    R["D1_t"]=espera(p1, FIN, 60000)
    R["D1"]=p1.evaluate(ULTIMA)
    R["D1_estado"]=p1.evaluate("() => document.getElementById('capEstado').innerText")
    R["D1_tabla"]=p1.evaluate("() => [...document.querySelectorAll('#capResultado tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' '))")
    R["D1_cargas"]=p1.evaluate("() => (window.__visorFalso.cargas || []).length")
    if CAP:
      try:
        p1.set_viewport_size({"width": 1500, "height": 2000}); p1.wait_for_timeout(300)
        bb=p1.evaluate("() => { const a = document.getElementById('capEstado').getBoundingClientRect(), b = document.getElementById('capResultado').getBoundingClientRect(); return { x: Math.max(0, a.left - 6), y: Math.max(0, a.top - 36), w: Math.max(a.width, b.width) + 12, h: b.bottom - a.top + 46 }; }")
        p1.screenshot(path=CAP+"/v1.401-danado.png", clip={"x": bb["x"], "y": bb["y"], "width": bb["w"], "height": bb["h"]})
        p1.set_viewport_size({"width": 1500, "height": 900})
      except Exception as x: R["err"].append("foto1: "+str(x)[:120])
    p1.click("#capResultado [data-quita-danado]")
    p1.wait_for_timeout(300)
    R["D1_quitado"]=p1.evaluate("() => ({ sel: (" + SEL + ")(), aviso: document.getElementById('capAvisoSel').innerText, danados: document.getElementById('capDanados').innerText, oculto: document.getElementById('capDanados').classList.contains('hidden'), guardado: JSON.parse(localStorage.getItem('pruebaCapacidad.danados') || '[]').map(x => x.nombre) })")
    if CAP:
      try: p1.locator("#capPanel").screenshot(path=CAP+"/v1.401-marcado.png")
      except Exception as x: R["err"].append("foto2: "+str(x)[:120])
    # agregar la carpeta: el dañado no entra
    espera(p1, "() => document.querySelectorAll('#capCarpeta [data-carpeta]').length > 0", 20000)
    entra_en(p1, "Project Files")
    entra_en(p1, "01 ARQUITECTURA")
    p1.evaluate("() => { document.getElementById('capQuitaTodos').click(); }")
    p1.click("#capAgregaCarpeta")
    espera(p1, "() => /Se agreg/.test(document.getElementById('capAvisoSel').innerText)", 20000)
    R["D1_carpeta"]=p1.evaluate("() => ({ sel: (" + SEL + ")(), aviso: document.getElementById('capAvisoSel').innerText })")
    # olvidar las marcas
    p1.click("#capOlvidaDanados")
    p1.wait_for_timeout(300)
    R["D1_olvido"]=p1.evaluate("() => ({ oculto: document.getElementById('capDanados').classList.contains('hidden'), guardado: localStorage.getItem('pruebaCapacidad.danados') })")
    c1.close()
    # ===== D2) el visor: federar con el dañado en medio (descargarlo basta) =====
    c2, p2 = contexto(b, C["O1"], "nora", 3000, False)
    p2.goto(B+"/acceso")
    p2.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    nd=len(R["dialogos"])
    p2.goto(B+"/?entrar=1&interfaz=nueva")
    R["D2_t"]=espera(p2, LISTO, 90000)
    t0=time.time()
    while time.time()-t0 < 60 and not any("Autodesk no tiene la geometria" in x for x in R["dialogos"][nd:]): p2.wait_for_timeout(200)
    p2.wait_for_timeout(1500)
    R["D2"]=p2.evaluate(VISOR)
    R["D2_dlg"]=R["dialogos"][nd:]
    # D4) al volver a elegir el archivo anotado: pregunta (y Cancelar lo deja fuera)
    R["rechaza"]=True
    nd=len(R["dialogos"])
    R["D4"]=p2.evaluate("""async () => { const it = { id: 'urn:adsk.wipprod:dm.lineage:DAN01', name: '100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000.rvt', type: 'file', storageSize: 1 }; const antes = picked.length; const r = await pickFile(it); return { r, agrego: picked.length - antes }; }""")
    R["D4_dlg"]=R["dialogos"][nd:]
    R["rechaza"]=False
    nd=len(R["dialogos"])
    R["D4b"]=p2.evaluate("""async () => { const it = { id: 'urn:adsk.wipprod:dm.lineage:DAN01', name: '100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000.rvt', type: 'file', storageSize: 1 }; const antes = picked.length; const r = await pickFile(it); return { r, agrego: picked.length - antes, anotados: JSON.parse(localStorage.getItem('visorModelosDanados') || '[]').length }; }""")
    R["D4b_dlg"]=R["dialogos"][nd:]
    c2.close()
    # ===== D3) el visor, cuando descargarlo no basta =====
    c3, p3 = contexto(b, C["O3"], "raul", 3000, False)
    R["D3_consola"]=[]
    p3.on("console", lambda m: R["D3_consola"].append(m.text[:200]) if ("[federacion]" in m.text or "[danado]" in m.text or "No se pudo" in m.text or "[precision]" in m.text) else None)
    p3.goto(B+"/acceso")
    p3.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    nd=len(R["dialogos"])
    p3.goto(B+"/?entrar=1&interfaz=nueva")
    R["D3_t"]=espera(p3, LISTO, 90000)
    t0=time.time()
    while time.time()-t0 < 60 and not any("Autodesk no tiene la geometria" in x for x in R["dialogos"][nd:]): p3.wait_for_timeout(200)
    p3.wait_for_timeout(1500)
    R["D3"]=p3.evaluate(VISOR)
    R["D3_dlg"]=R["dialogos"][nd:]
    c3.close()
    # ===== D5) el dañado PRIMERO y la geometria de los demas llegando despacio (6 s): el aviso espera y no acusa a nadie =====
    c5, p5 = contexto(b, C["O5"], "sara", 3000, False)
    p5.goto(B+"/acceso")
    p5.evaluate("s => localStorage.setItem('visor_session', s)", C["SES5"])
    nd=len(R["dialogos"])
    t5=time.time()
    p5.goto(B+"/?entrar=1&interfaz=nueva")
    R["D5_t"]=espera(p5, LISTO, 90000)
    while time.time()-t5 < 60 and not any("Autodesk no tiene la geometria" in x for x in R["dialogos"][nd:]): p5.wait_for_timeout(200)
    R["D5_seg"]=round(time.time()-t5, 1)
    p5.wait_for_timeout(500)
    R["D5"]=p5.evaluate(VISOR)
    R["D5_dlg"]=R["dialogos"][nd:]
    c5.close()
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
    if (process.env.V402_DEBUG) fs.writeFileSync(process.env.V402_DEBUG, JSON.stringify(Q, null, 1));
    if (Q.excepcion) ok(false, 'la prueba en el navegador se corto: ' + Q.excepcion.slice(0, 500));
    const DAN = MOD.DAN01[0], urnDan = 'urn:' + b64(ver('DAN01', 2));
    seccion('D1', () => {
      const r = Q.D1 || { filas: [] }, f = r.filas || [], q = Q.D1_quitado || {}, c = Q.D1_carpeta || {}, o = Q.D1_olvido || {};
      ok(Q.D1_t != null && r.estado === 'danada' && r.nota === DAN && f.map(x => x.estado).join() === 'ok,danado' && Q.D1_cargas === 2 && /^Autodesk no tiene su geometría traducida/.test((f[1] || {}).nota || '') &&
         /DAÑADO en Autodesk/.test((Q.D1_tabla || [])[1] || '') && /Quitarlo de la lista/.test((Q.D1_tabla || [])[1] || '') && /^Se cortó por un modelo DAÑADO en Autodesk \(«100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000\.rvt»\)/.test((Q.D1_estado || '').split('\n').pop()) &&
         /Quítalo de la lista \(en su fila\) y vuelve a correr la ronda/.test(Q.D1_estado || ''),
         'PRUEBA DE CAPACIDAD: el modelo con 0 piezas Y los errores de Autodesk sale «DAÑADO en Autodesk» (no «sin geometria»), la ronda se corta ahi (no carga los 2 que faltaban) y dice que hacer');
      ok(Q.D1_danadosAntes === true && (q.sel || []).length === 3 && !(q.sel || []).includes(DAN) && /se quitó de la lista y queda anotado como dañado/.test(q.aviso || '') && q.oculto === false && /1 modelo marcado como dañado/.test(q.danados || '') && (q.guardado || []).join() === DAN,
         '   «Quitarlo de la lista»: sale de la lista, queda anotado en este navegador y aparece la linea "marcado como dañado" con "Olvidar las marcas"');
      ok((c.sel || []).length === 3 && !(c.sel || []).includes(DAN) && /Se agregaron 3 modelos \(1 marcado como dañado no entró\)\./.test(c.aviso || '') && o.oculto === true && o.guardado === null,
         '   «Agregar los de esta carpeta» ya no lo trae (y lo dice); «Olvidar las marcas» lo borra');
    });
    seccion('D2', () => {
      const v = Q.D2 || {}, d = (Q.D2_dlg || []).join('\n');
      ok(Q.D2_t != null && v.modelos === 3 && (v.docs || []).join() === [MOD.ARQ01[0], MOD.MEC01[0], MOD.EME01[0]].join() && (v.descargas || []).includes(urnDan) && (v.danadosLog || []).length === 1 &&
         (v.piezas || []).join() === '120,45,90' && (v.listos || []).every(x => x === true) && (v.anotados || []).join() === DAN,
         'EL VISOR, federando con el dañado en medio: se quita en el acto (por "Quitar modelo"), los 2 de despues cargan con su geometria (45 y 90 piezas), la sesion no lo lleva y queda anotado en el navegador');
      ok(/alert: Autodesk no tiene la geometria de:\n\n  • 100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000\.rvt\n\nEs un modelo anfitrion que solo trae vinculos/.test(d) && !/OJO: aun asi/.test(d) && !/No se pudieron cargar/.test(d),
         '   el aviso dice cual es, por que y que pedir; como los demas si trajeron su geometria, no pide volver a federar');
    });
    seccion('D3', () => {
      const v = Q.D3 || {}, d = (Q.D3_dlg || []).join('\n');
      ok(Q.D3_t != null && v.modelos === 3 && (v.descargas || []).includes(urnDan) && (v.listos || []).join() === 'true,false,false' &&
         /OJO: aun asi, 2 modelo\(s\) cargados despues no terminaron de recibir su geometria \(100022-SHYD1-000-ZZZ-MBM-MEC-E3-000201\.rvt, 100022-SHYD1-000-ZZZ-MBM-EME-E3-000100\.rvt\)\. Si no aparecen en pantalla, vuelve a federar sin ese archivo\./.test(d),
         '   y cuando descargarlo no basta (la pestana sigue contaminada): el aviso dice que los 2 de despues no terminaron de recibir su geometria y que se vuelva a federar sin el');
    });
    seccion('D4', () => {
      const a = Q.D4 || {}, b2 = Q.D4b || {}, d = (Q.D4_dlg || []).join('\n'), d2 = (Q.D4b_dlg || []).join('\n');
      ok(/confirm: "100022-SHYD1-000-ZZZ-MBM-ARQ-E3-010000\.rvt" salio DAÑADO en Autodesk la ultima vez/.test(d) && a.r === false && a.agrego === 0 &&
         /confirm: .*salio DAÑADO/.test(d2) && b2.r === true && b2.agrego === 1 && b2.anotados === 0,
         'AL VOLVER A ELEGIRLO en "Modelos": pregunta; Cancelar lo deja fuera; Aceptar lo incluye y olvida la marca (si sigue dañado, se vuelve a anotar al cargar)');
    });
    seccion('D5', () => {
      const v = Q.D5 || {}, d = (Q.D5_dlg || []).join('\n');
      ok(Q.D5_t != null && v.modelos === 2 && (v.docs || []).join() === [MOD.ARQ01[0], MOD.MEC01[0]].join() && (v.piezas || []).join() === '120,45' && (v.listos || []).every(x => x === true) &&
         /Autodesk no tiene la geometria de/.test(d) && !/OJO: aun asi/.test(d) && Q.D5_seg >= 5,
         'EL DAÑADO COMO PRIMER MODELO y la geometria de los demas llegando despacio: los 2 siguientes cargan (el primero sano manda el origen) y el aviso espera a que termine de llegar (' + Q.D5_seg + ' s) sin acusar a nadie');
    });
    const errs = (Q.err || []).filter(e => !/favicon|net::ERR|Failed to load resource/.test(e));
    ok(errs.length === 0, 'sin errores de JavaScript' + (errs.length ? ': ' + JSON.stringify(errs).slice(0, 600) : ''));
  } catch (e) { ok(false, 'las comprobaciones del navegador se cortaron: ' + ((e && e.message) || e)); }
  else if (listo && tres) ok(false, 'la prueba en el navegador no devolvio resultados');
  pr.kill(); aps.close();
  try { fs.unlinkSync(envoltorio); } catch (e) {}
  try { fs.rmSync(datosDir, { recursive: true, force: true }); } catch (e) {}
  if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
  console.log('\n== v1.401 EN ORDEN ==');
})();
