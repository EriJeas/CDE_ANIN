/*
 * BATERIA v1.480 — TABLAS DE PLANIFICACION: columnas que se ordenan a gusto y HTML que llega hasta el elemento.
 *
 * Pedido del 02/12/2026 (con la v1.479 ya en uso, sobre un modelo de 3.8 millones de elementos):
 *  1. Poder mover TODAS las columnas de la tabla para ordenarlas segun la necesidad (por ejemplo «Unidad» antes de «Elementos»).
 *  2. El HTML exportado no mostraba los elementos (por eso en «Tipo» decia «(varios)»): con mas de 20,000 elementos no llevaba el detalle.
 *
 *  1. Los encabezados se arrastran. El orden vale en pantalla, CSV, Excel, HTML y PDF, y se guarda con la tabla (campo «orden»: claves de columna).
 *  2. El HTML lleva los elementos de cada fila del ultimo nivel aparte y sin pintar (valores sin repetir + indices): se pintan al abrir la fila o al
 *     filtrar. Topes: 20,000 elementos por fila y 250,000 en total; lo que pasa (lo tipico: «(sin valor)») se dice en la cabecera del archivo.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V480_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };


console.log('--- 0. El codigo ---');
const srv = leer('server.js');
{
  const tp = leer('public/js/tablas-plan.js'), ex = leer('public/js/exporta-anin.js'), tc = leer('public/js/tablas-plan-calculo.js'), html = leer('public/index.html');
  ok(/const COLK = /.test(tp) && /const permDe = /.test(tp) && /th\.draggable = true/.test(tp) && /id="tvOrd"/.test(tp) && /const colsExp = \(\) => ord\(/.test(tp) && /const filaNodo = \(x\) => ord\(/.test(tp) && /const filaElem = \(x, f\) => ord\(/.test(tp) && /const totalVista = \(\) => ord\(/.test(tp),
     'las columnas tienen clave propia y un orden elegido; el encabezado se arrastra; columnas, filas, elementos y total de TODAS las exportaciones pasan por ese orden');
  ok((tp.match(/orden: t\.orden \|\| \[\]/g) || []).length === 2 && /r\.orden = ordenC/.test(tc) && /orden\.length \? \{ pestanas, grupos, cantidades, excluye, orden \}/.test(srv), 'el orden se guarda con la tabla (al crearla y al guardar cambios); el servidor y el calculo lo conservan');
  ok(/const TOPE_FILA = 20000, TOPE_HTML = 250000;/.test(tp) && /traeElementos = async \(avisa, cual\)/.test(tp) && /const desglose = \(sinElem\)/.test(tp) && /id="' \+ id \+ '-d"/.test(ex) && /data-d=/.test(ex) && /class="bot csvd"/.test(ex) && /tr\.className = 'el'/.test(ex),
     'el HTML pide los elementos de las filas del ultimo nivel (con topes) y los lleva aparte; el archivo los pinta al abrir la fila o al filtrar, y trae «CSV con elementos»');
  ok(/js\/tablas-plan\.js\?v=547/.test(html) && /js\/exporta-anin\.js\?v=547/.test(html), 'token 547');
  const C = {}; vm.createContext(C); vm.runInContext(tc + '\nthis.F = { tpReceta };', C);
  const r1 = C.F.tpReceta({ grupos: [{ tipo: 'dim', dim: 'cat' }], orden: ['n', 'modelo', 'n', '', null, 'q:Volumen'] }), r2 = C.F.tpReceta({ grupos: [{ tipo: 'dim', dim: 'cat' }], orden: [] }), r3 = C.F.tpReceta({ grupos: [{ tipo: 'dim', dim: 'cat' }], orden: 'x' });
  ok(r1.orden.join() === 'n,modelo,q:Volumen' && !('orden' in r2) && !('orden' in r3), 'la receta limpia el orden (sin repetidos ni vacios) y no lo pone si no hay uno elegido');
}
(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v480-')), puerto = 47520 + Math.floor(Math.random() * 150);
  const VFED = 'urn:adsk.wipprod:fs.file:vf.ITEMFED?version=7', IFED = 'urn:adsk.wipprod:dm.lineage:ITEMFED';
  const aps = http.createServer((req, res) => { req.resume(); req.on('end', () => {
    const u = decodeURIComponent(req.url.split('?')[0]), j = (x, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (u === '/project/v1/hubs') return j({ data: [{ type: 'hubs', id: 'b.h1', attributes: { name: 'ANIN' } }], links: {} });
    if (u === '/project/v1/hubs/b.h1/projects') return j({ data: [{ type: 'projects', id: 'b.p1', attributes: { name: '900417-CENTRO DE SALUD PRUEBA' } }], links: {} });
    j({ errors: [{ detail: 'no existe en el APS de mentira' }] }, 404);
  }); });
  await new Promise(r => aps.listen(0, '127.0.0.1', r));
  // la IA de mentira: contesta en lugar de Gemini; con el archivo "falla" presente, falla
  const IA = path.join(datos, 'ia-de-prueba.js'), IA_LOG = path.join(datos, 'ia-pedidos.json'), IA_FALLA = path.join(datos, 'falla');
  fs.writeFileSync(IA, String.raw`const orig = globalThis.fetch; const fs = require('fs');
globalThis.fetch = async (url, op) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return orig(url, op);
  const b = JSON.parse(op.body); let log = []; try { log = JSON.parse(fs.readFileSync(${JSON.stringify(IA_LOG)}, 'utf8')); } catch (e) {}
  log.push(b); fs.writeFileSync(${JSON.stringify(IA_LOG)}, JSON.stringify(log));
  if (fs.existsSync(${JSON.stringify(IA_FALLA)})) return new Response(JSON.stringify({ error: { message: 'cuota agotada de prueba' } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  const t = b.contents.map(c => c.parts.map(p => p.text).join('')).join('\n'), m = /"total":(\d+)/.exec(t);
  const texto = '## Resumen\nHay **' + (m ? m[1] : '?') + ' interferencias** confirmadas. <script>alert(1)</script>\n- Muros contra tuberías: revisar pases.\n\n## Prioridades\n1. Las sanitarias contra arquitectura.\n2. El ducto del fondo.';
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};`);
  const envBase = Object.assign({}, process.env, { DATOS_DIR: datos, HORA_CIERRE: '24', HORA_APERTURA: '0', ADMIN_USER: 'admin', ADMIN_PASS: 'clave-de-prueba', APS_API_BASE: 'http://127.0.0.1:' + aps.address().port,
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v480' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v480.js');
  fs.writeFileSync(envoltorio, srv.replace("const API_BASE = 'https://developer.api.autodesk.com';", "const API_BASE = process.env.APS_API_BASE || 'https://developer.api.autodesk.com';"));
  const arranca = (port, extra, conIA) => { const pr = cp.spawn(process.execPath, (conIA ? ['--require', IA] : []).concat([envoltorio]), { env: Object.assign({}, envBase, { PORT: String(port) }, extra), cwd: process.cwd() });
    pr.log = ''; pr.stdout.on('data', t => { pr.log += t; }); pr.stderr.on('data', t => { pr.log += t; }); return pr; };
  const pr = arranca(puerto, { GEMINI_API_KEY: 'clave-de-prueba', IA_PROVEEDOR: 'gemini' }, true), pr2 = arranca(puerto + 1, {}, false);
  const cliente = (port) => { let jar = ''; return (m, rt, cuerpo, sinSesion) => new Promise((resv) => {
    const q = http.request({ host: '127.0.0.1', port, path: rt, method: m, timeout: 30000, agent: false, headers: Object.assign({ Accept: 'application/json' }, jar && !sinSesion ? { Cookie: jar } : {}, cuerpo ? { 'Content-Type': 'application/json' } : {}) }, (x) => {
      let b = ''; x.on('data', t => { b += t; }); x.on('end', () => { const c = (x.headers['set-cookie'] || []).map(v => v.split(';')[0]); if (c.length && !sinSesion) jar = c.join('; '); let jj = null; try { jj = JSON.parse(b); } catch (e) {} resv({ s: x.statusCode, j: jj }); }); });
    q.on('error', (e) => resv({ s: 0, b: String(e && e.message) })); q.on('timeout', () => { q.destroy(); resv({ s: 0 }); }); if (cuerpo) q.write(JSON.stringify(cuerpo)); q.end(); }); };
  const pide = cliente(puerto), pide2 = cliente(puerto + 1);
  process.on('exit', () => { for (const p of [pr, pr2]) try { p.kill(); } catch (e) {} });   // (si algo revienta a mitad, que no queden servidores sueltos)
  const cierra = () => { for (const p of [pr, pr2]) try { p.kill(); } catch (e) {} try { aps.close(); } catch (e) {} try { fs.unlinkSync(envoltorio); } catch (e) {} fs.rmSync(datos, { recursive: true, force: true }); };
  let listo = false;
  for (let i = 0; i < 80 && !listo; i++) { await new Promise(r => setTimeout(r, 500)); listo = (await pide('GET', '/acceso')).s === 200 && (await pide2('GET', '/acceso')).s === 200; }
  if (!listo) { ok(false, 'el servidor arranca'); console.log(pr.log.slice(-1500)); cierra(); return fin(); }
  await pide('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
  await pide2('POST', '/api/acceso/admin', { usuario: 'admin', clave: 'clave-de-prueba' });
  await pide('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
  await pide2('POST', '/api/__prueba/sesion-autodesk', { token: 'tk-prueba', nombre: 'Erick', portal: true });
  if (!tres) { ok(false, 'falta three.js r71 para el Autodesk de mentira'); cierra(); return fin(); }
  const libRuta = path.join(datos, 'viewer3D.min.js'); fs.writeFileSync(libRuta, tres + '\n;\n' + VISOR_FALSO);
  const sesion = JSON.stringify({ project: '900417-CENTRO DE SALUD PRUEBA', docs: [{ id: IFED, name: 'MD-FED-900010.nwd', urn: b64(VFED), project: '900417-CENTRO DE SALUD PRUEBA', proj: 'b.p1' }],
    nav: { hub: 'b.h1', project: 'b.p1', projectName: '900417-CENTRO DE SALUD PRUEBA' } });
  fs.writeFileSync(path.join(datos, 'conf.json'), JSON.stringify({ B: 'http://127.0.0.1:' + puerto, LIB: libRuta, SES: sesion, CAP: SALIDA, DIR: datos }));
  fs.writeFileSync(path.join(datos, 'v.py'), String.raw`from playwright.sync_api import sync_playwright
import json,sys,time,atexit,os
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; DIR=C["DIR"]
R={"err":[]}
DIALOGOS=[]; RESP=[]
atexit.register(lambda: print(json.dumps(R)))
LISTO="() => typeof props !== 'undefined' && props.byParam && props.byParam.get(CANON_PREFIX + 'Categoria') && !indiceEnMarcha && models.length > 0"
FIN="() => typeof AX !== 'undefined' && !AX.corriendo && AX.vista === 'resultado' && !!document.getElementById('axListaCard')"
MODO="() => GHOST_MODES[clashGhost].mode"
FILAS="() => AX.res.filas.map(f => { const A = AX.res.els[f.a], B = AX.res.els[f.b]; return [A.cat, B.cat, A.esp, B.esp, f.c, Math.round(f.d * 1000) / 10]; }).sort()"
def espera(pg, js, ms):
  t0=time.time()
  while time.time()-t0 < ms/1000.0:
    try:
      if pg.evaluate(js): return round(time.time()-t0, 2)
    except Exception: pass
    pg.wait_for_timeout(120)
  return None
def foto(pg, nombre, sel=None):
  if not CAP: return
  try:
    if sel: pg.locator(sel).screenshot(path=CAP+"/"+nombre)
    else: pg.screenshot(path=CAP+"/"+nombre)
  except Exception as x: R["err"].append("foto: "+str(x)[:160])
def arrastra(pg, sel, dx, dy):
  r=pg.evaluate("s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top]; }", sel)
  pg.mouse.move(r[0]+60, r[1]+12); pg.mouse.down(); pg.mouse.move(r[0]+60+dx, r[1]+12+dy, steps=6); pg.mouse.up()
def caja(pg, sel):
  return pg.evaluate("s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), st = getComputedStyle(e); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height), st.position, st.resize, st.display]; }", sel)
def analiza(pg):
  pg.evaluate("() => document.querySelector('#axVentana [data-ax=analizar]').click()")
  pg.wait_for_timeout(300)
  return espera(pg, FIN, 120000)
with sync_playwright() as p:
  b=p.chromium.launch()
  ctx=b.new_context(viewport={"width":1600,"height":1000}, device_scale_factor=2 if CAP else 1, accept_downloads=True)
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true, cronograma: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral','tablas','lookahead'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral','tablas','lookahead'])); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
  try:
    pg=ctx.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", lambda d: (DIALOGOS.append(d.type+": "+d.message[:200]), d.accept(RESP.pop(0)) if (d.type == "prompt" and RESP) else d.accept()))
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1500)
    pg.click('#modulos .mod[data-m="tablas"]')
    espera(pg, "() => !!document.getElementById('tpLista') && !document.getElementById('tpVentana').classList.contains('hidden') && !/Cargando/.test(document.getElementById('tpLista').textContent)", 20000)
    pg.click('#tpAuto')
    espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]')", 30000)
    LEE = """() => { const T = document.getElementById('tvTabla'), fila = (tr) => [...tr.children].map(td => td.textContent.trim()), g = document.getElementById('tvGuardar'), o = document.getElementById('tvOrd');
      return { cab: fila(T.rows[0]).map(x => x.replace(/\\s*✕$/, '')), f1: fila(T.querySelector('tr[data-r]')), total: fila(T.querySelector('tr[data-total]')), elem: [...T.querySelectorAll('tr.tpel')].slice(0, 2).map(fila), guardar: g ? g.textContent + (g.classList.contains('oculto') ? ' (oculto)' : '') : null, ord: o ? !o.classList.contains('oculto') : null, arrastra: [...T.rows[0].cells].every(th => th.draggable) }; }"""
    R["c0"]=pg.evaluate(LEE)
    # arrastrar encabezados: «Elementos» delante de «Modelo»; «Tipo» al final
    pg.drag_and_drop('#tvTabla th[data-ci="6"]', '#tvTabla th[data-ci="1"]', target_position={"x": 3, "y": 8}); pg.wait_for_timeout(500)
    R["c1"]=pg.evaluate(LEE)
    ult = pg.evaluate("() => { const c = document.getElementById('tvTabla').rows[0].cells, th = c[c.length - 1]; return { ci: th.dataset.ci, w: Math.round(th.getBoundingClientRect().width) }; }")
    pg.drag_and_drop('#tvTabla th[data-ci="5"]', '#tvTabla th[data-ci="'+ult["ci"]+'"]', target_position={"x": ult["w"] - 3, "y": 8}); pg.wait_for_timeout(500)
    # abrir hasta el elemento: sus celdas van en el mismo orden
    for i in range(3):
        pg.evaluate("() => { const m = [...document.querySelectorAll('#tvTabla tr[data-r] .tpmas')].find(x => x.textContent === '+'); if (m) m.click(); }"); pg.wait_for_timeout(700)
    espera(pg, "() => !!document.querySelector('#tvTabla tr.tpel')", 15000)
    R["c2"]=pg.evaluate(LEE)
    foto(pg, "v1.480-columnas-movidas.png", "#tpVentana")
    # las exportaciones siguen el orden
    with pg.expect_download() as dl:
        pg.click('#tvCsv')
    p1 = os.path.join(CAP or DIR, 'v480-tabla.csv'); dl.value.save_as(p1); R["csv"] = open(p1, encoding='utf-8-sig').read().split('\n')[0].strip()
    with pg.expect_download(timeout=60000) as dl:
        pg.click('#tvXls')
    R["xlsx"] = os.path.join(CAP or DIR, 'v480-tabla.xlsx'); dl.value.save_as(R["xlsx"])
    with pg.expect_download(timeout=90000) as dl:
        pg.click('#tvHtml')
    fh = os.path.join(CAP or DIR, 'v480-tabla.html'); dl.value.save_as(fh); R["htmlB"] = os.path.getsize(fh)
    with pg.expect_download(timeout=90000) as dl:
        pg.click('#tvPdf')
    R["pdf"] = os.path.join(CAP or DIR, 'v480-tabla.pdf'); dl.value.save_as(R["pdf"])
    # el HTML: hasta el elemento
    q = ctx.new_page(); q.set_viewport_size({"width": 1500, "height": 950}); q.on("pageerror", lambda e: R["err"].append("exportado: "+str(e))); q.goto('file://' + fh); q.wait_for_timeout(700)
    R["h"]=q.evaluate("""async () => { const B = document.querySelector('.tabla'), T = B.querySelector('table.dato'), D = JSON.parse(document.getElementById('t1-d').textContent), espera = (ms) => new Promise(r => setTimeout(r, ms || 350)), cab = [...T.tHead.rows[0].cells].map(c => c.textContent), ci = (n) => cab.indexOf(n);
      const fijas = [...T.tBodies[0].rows].filter(r => !r.classList.contains('tot')), vis = () => [...T.tBodies[0].rows].filter(r => !r.hidden && !r.classList.contains('tot')).length, els = () => [...T.querySelectorAll('tr.el:not(.mas)')];
      const o = { cab, ctx: [...document.querySelectorAll('.ctx li')].map(x => x.textContent), fijas: fijas.length, conD: fijas.filter(r => r.hasAttribute('data-d')).length, bloques: D.b.length, elementos: D.b.reduce((n, b) => n + b.length, 0), valores: D.v.length, el0: els().length, vis0: vis(), cta0: B.querySelector('.cta').textContent, total: [...T.querySelector('tr.tot').cells].map(c => c.textContent), csvd: !B.querySelector('.csvd').hidden };
      /* abrir la primera fila hasta su ultimo nivel y luego sus elementos */
      for (let k = 0; k < 4; k++) { const r = [...T.tBodies[0].rows].find(r => !r.hidden && !r.classList.contains('el') && r.querySelector('.tg') && r.querySelector('.tg').textContent === '▸'); if (!r) break; r.querySelector('.tg').click(); await espera(60); if (els().length) { o.hoja = [...r.cells].map(c => c.textContent.replace(/^[▾▸]/, '')); break; } }
      const E = els(); o.el1 = E.length; o.elem = E.slice(0, 2).map(r => [...r.cells].map(c => c.textContent)); o.tipoHoja = o.hoja ? o.hoja[ci('Tipo')] : null; o.nHoja = o.hoja ? o.hoja[ci('Elementos')] : null;
      /* buscar un elemento por su ID: aparece con sus niveles aunque estuviera cerrado */
      const ult = D.b[D.b.length - 1], id = String(D.v[ult[ult.length - 1][ci('ID del elemento')]]); B.querySelector('.con').click(); await espera(60); o.contraido = vis();
      const q = B.querySelector('.q'); q.value = id; q.dispatchEvent(new Event('input')); await espera(); const E2 = els(); o.busca = { id, n: E2.length, ids: E2.map(r => r.cells[ci('ID del elemento')].textContent), vis: vis(), cta: B.querySelector('.cta').textContent }; q.value = ''; q.dispatchEvent(new Event('input')); await espera();
      const fi = T.querySelectorAll('tr.fil input')[ci('ID del elemento')]; fi.value = id; fi.dispatchEvent(new Event('input')); await espera(); o.filtroId = { n: els().length, fijasVis: fijas.filter(r => !r.hidden).length }; fi.value = ''; fi.dispatchEvent(new Event('input')); await espera();
      B.querySelector('.exp').click(); await espera(200); o.expandido = { el: els().length, mas: T.querySelectorAll('tr.mas').length, fijasVis: fijas.filter(r => !r.hidden).length }; return o; }""")
    with q.expect_download(timeout=20000) as dl:
        q.click('.tabla .csvd')
    fc = os.path.join(CAP or DIR, 'v480-tabla-con-elementos.csv'); dl.value.save_as(fc); L = open(fc, encoding='utf-8-sig').read().split('\n'); R["csvd"] = { "lineas": len(L), "cab": L[0], "elem": len([x for x in L if x.startswith('Elemento,')]) }
    q.evaluate("() => { document.querySelector('.con').click(); const T = document.querySelector('table.dato'); for (let k = 0; k < 4; k++) { const r = [...T.tBodies[0].rows].find(r => !r.hidden && !r.classList.contains('el') && r.querySelector('.tg') && r.querySelector('.tg').textContent === '▸'); if (!r) break; r.querySelector('.tg').click(); if (T.querySelector('tr.el')) break; } }"); q.wait_for_timeout(300)
    q.screenshot(path=os.path.join(CAP or DIR, 'v1.480-html-con-elementos.png')); q.close()
    # guardar la tabla: el orden queda con ella
    RESP.append("Tabla con orden propio")
    pg.click('#tvGuardar')
    espera(pg, "() => /Guardada/.test(document.getElementById('tvGuardar').textContent)", 15000)
    R["guardada"]=pg.evaluate("async () => (await api('/api/tablas-plan?proyecto=' + encodeURIComponent(tpProyecto()))).tablas.map(t => ({ nombre: t.nombre, orden: t.orden || null }))")
    pg.click('#tvVolver'); espera(pg, "() => !!document.querySelector('#tpLista [data-abre]')", 15000)
    pg.click('#tpLista button[data-abre]'); espera(pg, "() => !!document.querySelector('#tvTabla tr[data-total]')", 30000)
    R["c3"]=pg.evaluate(LEE)
    pg.click('#tvOrd'); pg.wait_for_timeout(500)
    R["c4"]=pg.evaluate(LEE)
    # una columna agregada trae su «Unidad»: se lleva delante de «Elementos»
    R["col"]=pg.evaluate("""async () => { document.getElementById('tvMasCol').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('.selparam [data-como=columna]').click(); await new Promise(r => setTimeout(r, 600));
      const L = [...document.querySelectorAll('.selparam .o')], ops = L.slice(0, 40).map(x => x.textContent.trim().slice(0, 60) + ' {' + [...x.attributes].map(a => a.name).join(',') + '}'), el = L.find(x => /Área|Area|Volumen|Longitud/i.test(x.textContent) && !x.dataset.como); if (el) el.click();
      for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 100)); const c = document.getElementById('tvTabla'); if (c && c.rows[0] && /Unidad/.test(c.rows[0].textContent) && document.querySelector('#tvTabla tr[data-total]')) break; } return { ops, elegido: el ? el.textContent.trim().slice(0, 80) : null }; }""")
    R["c5"]=pg.evaluate(LEE)
    ult = pg.evaluate("() => { const c = [...document.getElementById('tvTabla').rows[0].cells], th = c.find(x => x.textContent.trim() === 'Unidad'); return th ? th.dataset.ci : null; }")
    if ult:
        pg.drag_and_drop('#tvTabla th[data-ci="'+ult+'"]', '#tvTabla th[data-ci="6"]', target_position={"x": 3, "y": 8}); pg.wait_for_timeout(600)
    R["c6"]=pg.evaluate(LEE)
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V480_DEPURA) fs.writeFileSync(process.env.V480_DEPURA, JSON.stringify(R, null, 1));
    const c0 = R.c0 || {}, c1 = R.c1 || {}, c2 = R.c2 || {}, c3 = R.c3 || {}, c4 = R.c4 || {}, h = R.h || {}, NAT = 'Nivel de la tabla|Modelo|Categoría › Familia › Tipo|ID del elemento|Familia|Tipo|Elementos|Área (m²)|Perímetro|Volumen|Longitud|Diámetro', MOV = 'Nivel de la tabla|Elementos|Modelo|Categoría › Familia › Tipo|ID del elemento|Familia|Área (m²)|Perímetro|Volumen|Longitud|Diámetro|Tipo';
    console.log('--- A. Mover las columnas ---');
    ok(c0.cab.join('|') === NAT && c0.arrastra === true && c0.ord === false && c1.cab.join('|') === NAT.replace('Modelo|Categoría › Familia › Tipo|ID del elemento|Familia|Tipo|Elementos', 'Elementos|Modelo|Categoría › Familia › Tipo|ID del elemento|Familia|Tipo') && c1.f1[1] === c0.f1[6] && c1.f1[2] === c0.f1[1] && c1.total[1] === c0.total[6] && c1.total[3] === 'Total' && c1.ord === true,
       'A1. arrastrar «Elementos» y soltarlo delante de «Modelo» mueve la columna entera: encabezado, filas y total; aparece «↺ Orden original de columnas»');
    ok(c2.cab.join('|') === MOV && c2.f1[11] === c0.f1[5] && c2.elem.length === 2 && c2.elem[0][0] === 'Elemento' && c2.elem[0][1] === '1' && /\.nwc$/.test(c2.elem[0][2]) && /^\d+$/.test(c2.elem[0][4]), 'A2. «Tipo» se lleva al final soltándolo a la derecha de la última; las filas de elementos siguen el mismo orden');
    let xl = {}; try { const X = require('./public/vendor/xlsx.full.min.js'), wb = X.read(fs.readFileSync(R.xlsx)), M = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }), i = M.findIndex(f => f.includes('Nivel de la tabla')); xl = { cab: M[i].filter(x => x !== ''), f1: M[i + 1].filter((x, j) => M[i][j] !== '') }; } catch (e) { xl = { error: e.message }; }
    const pdfB = (() => { try { const b = fs.readFileSync(R.pdf); return b.slice(0, 5).toString() === '%PDF-' ? b.length : 0; } catch (e) { return 0; } })();
    ok(R.csv.replace(/"/g, '').split(';').join('|') === MOV && !xl.error && xl.cab.join('|') === MOV && String(xl.f1[1]) === c0.f1[6] && h.cab.join('|') === MOV && h.total[1] === c0.total[6] && pdfB > 8000, 'A3. CSV, Excel, HTML y PDF salen con las columnas en el orden elegido' + (xl.error ? ' — ' + xl.error : ''));
    const g = (R.guardada || [])[0] || {};
    ok(g.nombre === 'Tabla con orden propio' && (g.orden || []).join() === 'nivel,n,modelo,grupo,id,fam,a:Área,a:Perímetro,a:Volumen,a:Longitud,a:Diámetro,tip' && c3.cab.join('|') === MOV && c3.ord === true && /oculto/.test(c3.guardar) && c4.cab.join('|') === NAT && c4.ord === false && c4.guardar === 'Guardar cambios' && c4.f1.join('|') === c0.f1.join('|'),
       'A4. al guardar la tabla el orden queda con ella: al reabrirla desde «Tablas guardadas» vuelve igual; «↺ Orden original de columnas» lo deshace y ofrece «Guardar cambios»');
    const c5 = R.c5 || {}, c6 = R.c6 || {};
    ok(c5.cab.slice(-2).join('|') === 'Área|Unidad' && c6.cab.join('|') === NAT.replace('Tipo|Elementos', 'Tipo|Unidad|Elementos') + '|Área' && c6.f1[6] === 'm²' && c6.f1[7] === c0.f1[6] && c6.total[6] === 'm²' && c6.total[7] === c0.total[6] && c6.ord === true,
       'A5. una columna agregada trae su «Unidad» como columna aparte: se arrastra sola y queda delante de «Elementos», con sus valores en filas y total');
    console.log('--- B. El HTML llega hasta el elemento ---');
    ok(h.elementos === Number(c0.total[6]) && h.bloques === h.conD && h.conD === 29 && h.el0 === 0 && /^Detalle elemento por elemento: 892 elemento\(s\) en 29 fila\(s\) del último nivel/.test(h.ctx[3]) && /y 892 elemento\(s\)$/.test(h.cta0) && R.htmlB < 400000,
       'B1. el archivo trae los ' + h.elementos + ' elementos de la tabla, repartidos en sus ' + h.conD + ' filas del último nivel, sin pintarlos de entrada (' + Math.round(R.htmlB / 1024) + ' KB); la cabecera dice cuántos lleva');
    ok(h.el1 === 200 && h.nHoja === '544' && h.elem[0][0] === 'Elemento' && h.elem[0][1] === '1' && /^\d+$/.test(h.elem[0][4]) && h.elem[1][3] === 'Primer Nivel', 'B2. al abrir una fila del último nivel salen sus elementos, uno por fila, con su ID y su nombre (de 200 en 200, con «Ver más»)');
    ok(h.busca.n >= 1 && h.busca.ids.every(x => x === h.busca.id) && h.busca.vis < 12 && h.filtroId.n === h.busca.n && h.filtroId.fijasVis >= 3 && h.contraido === 16, 'B3. buscar un ID (o filtrar su columna) encuentra el elemento aunque su fila esté cerrada, y lo muestra con sus niveles');
    ok(h.expandido.fijasVis === h.fijas && h.expandido.el > 200 && R.csvd.lineas === 1 + h.fijas + h.elementos + 1 && R.csvd.elem === h.elementos && R.csvd.cab.split(',').slice(0, 2).join() === 'Nivel de la tabla,Elementos' && h.csvd === true,
       'B4. «Expandir todo» abre todos los niveles; «CSV con elementos» baja la tabla completa (' + R.csvd.lineas + ' líneas: filas, elementos y total)');
    ok(!(R.err || []).length, 'sin errores de JavaScript, tampoco en el archivo exportado' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
