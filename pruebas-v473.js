/*
 * BATERIA v1.473 — EL HTML EXPORTADO ES UN DASHBOARD (SE FILTRA AL ABRIRLO) Y EL DASHBOARD DEL AUDITOR DE DISEÑO.
 *
 * Pedido del 17/11/2026: (1) el HTML de «Interferencias integrales» solo se podia mirar: «la idea es seleccionar y que el
 * contenido se actualice (tanto imágenes como resultados) según lo que se seleccione, como cualquier dashboard»;
 * (2) el auditor de diseño, con su «Dashboard», exportable a HTML y con las capturas de cada caso.
 */
'use strict';
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm');
const { VISOR_FALSO, threeMin, b64 } = require('./pruebas-datos/autodesk-de-mentira');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };
const leer = (f) => fs.readFileSync(f, 'utf8');
const SALIDA = process.env.V473_CAPTURAS || '';
const fin = () => { console.log(fallos ? '\n' + fallos + ' FALLO(S)' : '\nTODO OK'); process.exit(fallos ? 1 : 0); };

console.log('--- 0. El codigo ---');
const tab = leer('public/js/tablero-html.js'), dd = leer('public/js/disenio-tablero.js'), inf = leer('public/js/analisis-interferencias-informe.js'), srv = leer('server.js'), html = leer('public/index.html');
const tok = (/js\/disenio\.js\?v=(\d+)/.exec(html) || [])[1];
ok(new RegExp('<script src="js/disenio\\.js\\?v=' + tok + '"></script>\\n<script src="js/disenio-tablero\\.js\\?v=' + tok + '"></script>').test(html) && new RegExp('js/tablero-html\\.js\\?v=' + tok).test(html) && !/id="adDash"/.test(html),
   'el tablero que se exporta va en su archivo (tablero-html.js) y el dashboard del auditor en el suyo; el boton «Dashboard» se pone solo junto a «Exportar CSV»');
ok(/function axiHtmlTrozos\(D, caps\) \{ return tabHtmlTrozos\(axiTablero\(D\), caps\); \}/.test(inf) && /tabCliente\.toString\(\)/.test(tab) && /adEnfoca\(f\)/.test(dd) && /tomaCaptura\(900, 540\)/.test(dd) && /urlEsVacia\(u\)/.test(dd) &&
   /adAnalizaBandejas\(AD\.filas/.test(dd) && !/claude/i.test(tab + dd) && !/did[aá]ctic/i.test(tab + dd) && !/https?:\/\//.test(tab),
   'el HTML de interferencias y el del auditor salen del mismo tablero; la captura del auditor es su propio enfoque (seleccion, caja de seccion y regla) con el pantallazo del visor; nada de fuera');

console.log('--- 1. Las funciones puras ---');
const C = { Math, JSON, String, Array, Object, Number, isFinite, Set, Map, Float64Array, Int32Array, Date, RegExp, console, parseInt };
vm.createContext(C);
vm.runInContext(tab + '\n' + dd.slice(0, dd.indexOf('/* ---------- con el visor ---------- */')) + '\nthis.F = { tabHtml, tabHtmlTrozos, tabCompacta, tabJson, ddDatos, ddElige, ddRangoCm, ddRangoAltura };', C);
const F = C.F;
{
  const c = F.tabCompacta([['a', 'x', 1.5], ['b', 'x', null], ['a', 'y', 2]], [2]);
  ok(c.dic.join() === 'a,x,b,y' && JSON.stringify(c.filas) === '[[0,1,1.5],[2,1,null],[0,3,2]]' && F.tabJson({ t: '</script><b>' }) === '{"t":"\\u003c/script>\\u003cb>"}',
     'los datos van compactos (cada texto una vez) y ningun texto puede cerrar el script del archivo');
  const D = { titulo: 'T <x>', lineas: ['L1 <y>', ''], dic: c.dic, filas: c.filas, num: [2], sev: { f: 0, valores: [{ v: 'a', col: '#f00' }, { v: 'b', col: '#0f0' }] }, dims: [{ t: 'D', f: [1] }], mats: [], cols: [{ t: 'C', f: 1 }] };
  const T = F.tabHtmlTrozos(D, [{ n: 1, img: 'data:image/jpeg;base64,AAAA' }, { n: 2, img: null }, { n: 3, img: 'javascript:alert(1)' }, { n: 3, img: 'data:image/jpeg;base64,BB"onerror="x' }]);
  ok(T.length === 3 && /^<!doctype html>/.test(T[0]) && /<h1>T &lt;x&gt;<\/h1><p>L1 &lt;y&gt;<\/p><\/header>/.test(T[0]) && T[1] === '<script>C[1]="data:image/jpeg;base64,AAAA";</' + 'script>' && /^<script>\(function tabCliente\(\)/.test(T[2]) && F.tabHtml(D, []) === T[0] + T[2],
     'el archivo: cabecera y datos, una captura por trozo (solo imagenes de verdad: lo que no lo es no entra) y el programa que lo pinta');
  ok(F.ddRangoCm(0.003) === 'menos de 5 cm' && F.ddRangoCm(0.12) === '10 a 20 cm' && F.ddRangoCm(0.31) === '30 cm o más' && F.ddRangoAltura(2.95) === '2.90 a 3.00 m' && F.ddRangoAltura(3) === '3.00 a 3.10 m' && F.ddRangoAltura(null) === 'sin medir' &&
     JSON.stringify(F.ddElige(7, 'primeras', 3)) === '[0,1,2]' && F.ddElige(7, 'todas', 0).length === 7 && F.ddElige(7, 'ninguna', 5).length === 0 && F.ddElige(2, 'primeras', 20).length === 2,
     'el auditor: rangos de separacion y de altura, y que casos llevan captura (ninguno, los N primeros, todos)');
  const cab = { proyecto: 'P', federado: 'F.nwd', fecha: 'hoy' };
  const B = F.ddDatos('bandejas', [{ a: { nombre: 'Bandeja E1' }, b: { nombre: 'Bandeja D1' }, d: 0, falta: 0.3, toca: true, malla: true }, { a: { nombre: 'Bandeja E1' }, b: { nombre: 'Bandeja D2' }, d: 0.12, falta: 0.18, toca: false, malla: true },
    { a: { nombre: 'Bandeja E2' }, b: { nombre: 'Bandeja D2' }, d: 0.2, falta: 0.1, toca: false, malla: false }], { nA: 10, nB: 8, lim: 0.3, parteA: 'EE.nwc', parteB: 'DT.nwc' }, [{ tono: 'malo', texto: 'Tres <pares>' }], cab);
  const val = (D2, r, f) => D2.num.indexOf(f) >= 0 ? r[f] : D2.dic[r[f]];
  const Fc = F.ddDatos('fcr', [{ cielo: { nombre: 'FCR 1' }, suelo: { nombre: 'Piso 1' }, h: 2.85, dif: -0.15, ok: false, porNivel: true }, { cielo: { nombre: 'FCR 2' }, suelo: null, h: null, dif: null, ok: false, nota: 'sin suelo debajo' },
    { cielo: { nombre: 'FCR 3' }, suelo: { nombre: 'Piso 1' }, h: 3.02, dif: 0.02, ok: true }], { nS: 5, nC: 3, obj: 3, tol: 0.02, parte: 'AR.nwc' }, [], cab);
  ok(B.filas.map(r => val(B, r, 0)).join() === 'Se tocan,Menos de la mitad del mínimo,Bajo el mínimo' && val(B, B.filas[1], 3) === 0.12 && val(B, B.filas[2], 6) === 'por caja (sin malla)' && B.dims.length === 5 && B.cap.ea === 'Eléctrica' &&
     /Tres &lt;pares&gt;/.test(B.extras[0].html) && /mínimo 0\.30 m/.test(B.lineas[3]) && Fc.filas.map(r => val(Fc, r, 0)).join() === 'No cumple,Sin evaluar,Cumple' && val(Fc, Fc.filas[1], 3) === null && val(Fc, Fc.filas[1], 2) === '(sin suelo)' &&
     val(Fc, Fc.filas[0], 5) === '2.80 a 2.90 m' && Fc.sev.valores[2].v === 'Cumple' && !Fc.extras.length,
     'el dashboard del auditor: bandejas (se tocan / menos de la mitad del minimo / bajo el minimo, rango, como se midio) y FCR (no cumple / sin evaluar / cumple, altura libre), con su lectura');
}

(async () => {
  console.log('--- 2. De punta a punta: el visor real ---');
  const tres = threeMin();
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'v473-')), puerto = 47720 + Math.floor(Math.random() * 150);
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
    PRUEBA_SESION: '1', SESSION_SECRET: 'secreto-de-sesion-de-prueba-v473' });
  for (const k of ['GH_TOKEN', 'GH_REPO', 'VISOR_ACCESO', 'GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'IA_PROVEEDOR', 'DATOS_CLAVE']) delete envBase[k];
  const envoltorio = path.join(process.cwd(), '_srv-prueba-v473.js');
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
import json,sys,time,atexit
C=json.load(open(sys.argv[1])); B=C["B"]; LIB=open(C["LIB"]).read(); CAP=C.get("CAP") or ""; DIR=C["DIR"]
R={"err":[]}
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
  ctx.add_init_script("window.__visorFalsoOpciones = { edificio: true, choques: true, especialidades: true, mallasCaja: true, codigos900: true };")
  ctx.add_init_script("try { localStorage.setItem('visor-inmersivo-pregunta-planos', 'no'); if (!localStorage.getItem('visor.modulos.disponibles')) localStorage.setItem('visor.modulos.disponibles', JSON.stringify(['filtros','sectores','clash','planos','gis','cronograma','aconex','modelos','integral'])); if (!localStorage.getItem('vbim.interfaz.componentes')) localStorage.setItem('vbim.interfaz.componentes', JSON.stringify(['filtros','integral'])); } catch (e) {}")
  ctx.route("**/lmv/**", lambda rt: rt.fulfill(status=200, content_type=("text/css" if rt.request.url.endswith(".css") else "application/javascript"), body=("" if rt.request.url.endswith(".css") else LIB)))
  ctx.route("https://cdnjs.cloudflare.com/**", lambda rt: rt.fulfill(status=200, content_type="application/javascript", body="/* sin red */"))
  ctx.request.post(B+"/api/acceso/admin", data={"usuario":"admin","clave":"clave-de-prueba"})
  ctx.request.post(B+"/api/__prueba/sesion-autodesk", data={"token":"tk-erick","nombre":"Erick","portal":True})
  try:
    pg=ctx.new_page()
    pg.on("pageerror", lambda x: R["err"].append(str(x)[:300]))
    pg.on("dialog", lambda d: d.accept())
    pg.goto(B+"/acceso"); pg.evaluate("s => localStorage.setItem('visor_session', s)", C["SES"])
    pg.goto(B+"/?entrar=1&interfaz=nueva")
    R["tIndice"]=espera(pg, LISTO, 90000)
    pg.wait_for_timeout(1500)
    bajadas=[]
    pg.on("download", lambda d: bajadas.append(d))
    def baja(nombre):
      pg.wait_for_timeout(900)
      d=bajadas[-1]; d.save_as(DIR+"/"+nombre); return d.suggested_filename
    LEE="""() => ({ kpis: [...document.querySelectorAll('.kpi b')].map(e => e.textContent.trim()), filas: document.querySelectorAll('table.lst tbody tr').length, caps: [...document.querySelectorAll('.cap img')].map(i => i.naturalWidth > 0 && /^data:image\\/jpeg/.test(i.src)).length,
      capTit: (document.querySelector('#caps small') || {}).textContent || '', chips: [...document.querySelectorAll('.chip')].map(c => c.textContent).join('|'), barras: [...document.querySelectorAll('.grid .card:not(#quita)')].map(c => c.querySelectorAll('.bar').length),
      mat: [...document.querySelectorAll('table.mat td[data-p]')].map(t => t.textContent), matt: document.querySelectorAll('table.matt td[data-p]').length })"""
    # A) INTERFERENCIAS: el HTML exportado, abierto SIN el visor, es un dashboard
    pg.click('#modulos .mod[data-m="integral"]')
    espera(pg, "() => !!document.getElementById('axCats') && !document.getElementById('axVentana').classList.contains('hidden')", 20000)
    R["t1"]=analiza(pg)
    espera(pg, "() => !!document.querySelector('#axIA h5')", 20000)
    pg.evaluate("() => document.querySelector('#axVentana [data-ax=exporta]').click()"); pg.wait_for_timeout(300)
    pg.evaluate("() => document.querySelector('#axExp input[data-axe=modo][value=todas]').click()"); pg.wait_for_timeout(200)
    pg.evaluate("() => document.querySelector('#axExp [data-axe=html]').click()")
    R["tHtml"]=espera(pg, "() => !axInforme.AXE.corriendo && /listo/.test(axInforme.AXE.estado)", 180000)
    R["nomA"]=baja("interferencias.html")
    pg.evaluate("() => document.querySelector('#axExp [data-axe=cerrar]').click()")
    p2=ctx.new_page(); e2=[]
    p2.on("pageerror", lambda x: e2.append(str(x)[:300]))
    p2.on("request", lambda rq: e2.append("pide: "+rq.url[:120]) if rq.url.startswith("http") else None)
    p2.goto("file://"+DIR+"/interferencias.html"); p2.wait_for_timeout(600)
    R["a0"]=p2.evaluate(LEE)
    foto(p2, "v1.473-html-interferencias.png")
    p2.evaluate("() => [...document.querySelectorAll('table.mat td[data-p]')].find(t => /IS/.test(t.getAttribute('data-p'))).click()"); p2.wait_for_timeout(200)
    R["aMat"]=p2.evaluate(LEE)
    if CAP:
      p2.evaluate("() => document.getElementById('caps').scrollIntoView()"); p2.wait_for_timeout(300); foto(p2, "v1.473-html-filtrado.png")
    p2.evaluate("() => document.querySelector('.chip').click()"); p2.wait_for_timeout(200)
    p2.evaluate("() => document.querySelectorAll('.kpi.clic')[0].click()"); p2.wait_for_timeout(200)
    R["aGrave"]=p2.evaluate(LEE)
    p2.evaluate("() => [...document.querySelectorAll('.grid .card')].find(c => /Categorías/.test(c.querySelector('h3').textContent) && !/Parejas/.test(c.querySelector('h3').textContent)).querySelector('.bar[data-v=Conductos]').click()"); p2.wait_for_timeout(200)
    R["aBarra"]=p2.evaluate(LEE)
    p2.evaluate("() => document.querySelector('[data-quita=\"*\"]').click()"); p2.wait_for_timeout(200)
    p2.fill("#q", "desague"); p2.wait_for_timeout(700)
    R["aBusca"]=p2.evaluate(LEE)
    p2.fill("#q", ""); p2.wait_for_timeout(700)
    p2.evaluate("() => document.querySelector('table.matt td[data-p]').click()"); p2.wait_for_timeout(200)
    R["aTipo"]=p2.evaluate(LEE)
    p2.evaluate("() => document.querySelector('[data-quita=\"*\"]').click()"); p2.wait_for_timeout(200)
    p2.evaluate("() => { const c = document.getElementById('soloCap'); c.click(); }"); p2.wait_for_timeout(200)
    R["aFin"]=p2.evaluate(LEE)
    R["errA"]=e2[:]
    p2.close()
    # B) AUDITOR DE DISEÑO: su Dashboard (con un resultado puesto a mano: pares de elementos del modelo de prueba)
    pg.evaluate("""() => { const caja = (e) => { const b = cajaElemento(e.mi, e.id); return { x1: b.min.x, y1: b.min.y, z1: b.min.z, x2: b.max.x, y2: b.max.y, z2: b.max.z }; };
      const E = AX.res.els, el = (i) => ({ mi: E[i].mi, id: E[i].id, k: E[i].k, nombre: E[i].fam + ' : ' + E[i].tip, caja: caja(E[i]) });
      AD.tipo = 'bandejas'; AD.filas = AX.res.filas.map((f, i) => { const a = el(f.a), b = el(f.b), d = i === 0 ? 0 : 0.03 * i;
        return { a, b, d, falta: 0.3 - d, toca: i === 0, malla: i !== 3, p: [a.caja.x1, a.caja.y1, a.caja.z1], q: [b.caja.x1, b.caja.y1, b.caja.z1] }; });
      AD.meta = { nA: 40, nB: 30, lim: 0.3, parteA: 'H-ZZ-MD-IE-900013.nwc', parteB: 'H-ZZ-MD-CO-900014.nwc', sinMalla: 1 }; AD.sel = -1;
      document.getElementById('axVentana').classList.add('hidden'); document.getElementById('adPanel').classList.remove('hidden'); adPinta(); }""")
    pg.wait_for_timeout(300)
    R["boton"]=pg.evaluate("() => { const b = document.getElementById('adDash'), c = document.getElementById('adCsvBtn'); return [!!b, b && b.textContent, b && b.nextSibling === c]; }")
    pg.evaluate("() => document.getElementById('adDash').click()"); pg.wait_for_timeout(900)
    fr=pg.frame_locator("#ddMarco")
    R["b0"]=pg.frames[-1].evaluate(LEE)
    R["caja0"]=caja(pg, "#ddVentana")
    arrastra(pg, "#ddVentana .cab", 80, 30); pg.wait_for_timeout(150)
    R["caja1"]=caja(pg, "#ddVentana")
    pg.frames[-1].evaluate("() => document.querySelectorAll('table.lst tbody tr')[2].click()"); pg.wait_for_timeout(500)
    R["bFila"]=pg.evaluate("() => [AD.sel, AD_MED.activa]")
    pg.frames[-1].evaluate("() => document.querySelectorAll('.kpi.clic')[0].click()"); pg.wait_for_timeout(200)
    R["bToca"]=pg.frames[-1].evaluate(LEE)
    foto(pg, "v1.473-auditor-dashboard.png", "#ddVentana")
    pg.evaluate("() => { const i = document.querySelector('#ddVentana input[data-dd=n]'); i.value = '3'; i.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_timeout(200)
    R["bTxt"]=pg.evaluate("() => document.getElementById('ddBarra').textContent")
    pg.evaluate("() => document.querySelector('#ddVentana [data-dd=html]').click()")
    R["tAud"]=espera(pg, "() => !ddTablero.DD.corriendo && /listo/.test(ddTablero.DD.estado)", 120000)
    R["estAud"]=pg.evaluate("() => [ddTablero.DD.estado, ddTablero.DD.caps.length, AD_MED.activa]")
    R["nomB"]=baja("auditor.html")
    pg.wait_for_timeout(600)
    R["bCon"]=pg.frames[-1].evaluate(LEE)
    foto(pg, "v1.473-auditor-capturas.png", "#ddVentana")
    p3=ctx.new_page(); e3=[]
    p3.on("pageerror", lambda x: e3.append(str(x)[:300]))
    p3.goto("file://"+DIR+"/auditor.html"); p3.wait_for_timeout(600)
    R["c0"]=p3.evaluate(LEE)
    p3.evaluate("() => document.getElementById('soloCap').click()"); p3.wait_for_timeout(200)
    R["cCap"]=p3.evaluate(LEE)
    R["cTit"]=p3.evaluate("() => [document.querySelector('h1').textContent, document.querySelector('.cap h4').textContent, document.querySelector('.cap .ra').textContent, !!document.querySelector('.extra li')]")
    R["errB"]=e3[:]
    p3.close()
    pg.evaluate("() => document.querySelector('#ddVentana [data-dd=cerrar]').click()")
  except Exception as x:
    import traceback; R["err"].append("py: "+traceback.format_exc()[-900:])
  b.close()
`);
  const corre = (args, ms) => new Promise((res) => { const h = cp.spawn('python3', args); let o = '', e2 = ''; h.stdout.on('data', t => { o += t; }); h.stderr.on('data', t => { e2 += t; }); const t = setTimeout(() => { h.kill(); }, ms); h.on('close', () => { clearTimeout(t); res({ o, e: e2 }); }); });
  const sal = await corre([path.join(datos, 'v.py'), path.join(datos, 'conf.json')], 900000);
  let R = null; try { R = JSON.parse(sal.o.trim().split('\n').pop()); } catch (e) { console.log(sal.o.slice(-1500) + sal.e.slice(-3000)); }
  if (!R) ok(false, 'el recorrido en el navegador corre');
  else {
    if (process.env.V473_DEPURA) fs.writeFileSync(process.env.V473_DEPURA, JSON.stringify(R, null, 1));
    if (SALIDA) { for (const f of ['interferencias.html', 'auditor.html']) try { fs.copyFileSync(path.join(datos, f), path.join(SALIDA, 'prueba-' + f)); } catch (e) {} }
    const a0 = R.a0 || {}, am = R.aMat || {}, ag = R.aGrave || {}, ab = R.aBarra || {}, aq = R.aBusca || {}, at = R.aTipo || {}, af = R.aFin || {};
    ok(R.tIndice != null && R.t1 != null && R.tHtml != null && /^analisis-interferencias-.*\.html$/.test(R.nomA || '') && a0.kpis[0] === '7' && a0.kpis[1] === '3' && a0.kpis[2] === '4' && a0.filas === 7 && a0.caps === 7 &&
       (a0.mat || []).length === 3 && a0.matt >= 4 && (a0.barras || []).length === 5 && /7 de las 7 a la vista/.test(a0.capTit),
       'A1. el HTML de interferencias, abierto sin el visor: cifras (7: 3 graves, 4 medias), la matriz por especialidad, la matriz por tipo, 5 graficos, la lista y las 7 capturas');
    ok(/^2 de 7/.test(am.kpis[0]) && am.kpis[1] === '2' && am.filas === 2 && am.caps === 2 && /2 de las 2 a la vista/.test(am.capTit) && /ARQ × IS/.test(am.chips),
       'A2. pulsar la celda ARQ×IS de la matriz actualiza TODO: 2 interferencias, 2 filas y sus 2 capturas; el filtro se ve arriba con su ×');
    ok(/^3 de 7/.test(ag.kpis[0]) && ag.filas === 3 && ag.caps === 3 && /Criticidad: Grave/.test(ag.chips) && /^1 de 7/.test(ab.kpis[0]) && ab.filas === 1 && ab.caps === 1 && /Categorías: Conductos/.test(ab.chips) && /Criticidad: Grave/.test(ab.chips),
       'A3. la cifra «Graves» filtra (3, con sus 3 capturas) y una barra se suma al filtro (Conductos: 1)');
    ok(/^2 de 7/.test(aq.kpis[0]) && aq.filas === 2 && aq.caps === 2 && /Buscar: desague/.test(aq.chips) && at.filas >= 1 && at.filas < 7 && at.caps === at.filas && af.filas === 7 && af.caps === 7 && /Solo con captura/.test(af.chips),
       'A4. el buscador («desague»: 2), una celda de la matriz por tipo y «ver solo las que tienen captura» tambien filtran lista, cifras e imagenes');
    ok(!(R.errA || []).length, 'A5. el archivo no pide nada a internet y no da errores' + ((R.errA || []).length ? ': ' + R.errA.join(' | ').slice(0, 300) : ''));
    const b0 = R.b0 || {}, bt = R.bToca || {}, bc = R.bCon || {}, c0 = R.caja0 || [], c1 = R.caja1 || [];
    ok(JSON.stringify(R.boton) === '[true,"Dashboard",true]' && b0.kpis[0] === '7' && b0.kpis[1] === '1' && b0.filas === 7 && b0.caps === 0 && (b0.barras || []).length === 5 &&
       c0[4] === 'fixed' && c0[5] === 'both' && Math.abs(c1[0] - c0[0] - 80) < 4 && Math.abs(c1[1] - c0[1] - 30) < 4,
       'B1. el auditor de diseño trae «Dashboard» junto a «Exportar CSV»: una ventana (se mueve y se estira) con las cifras, 5 graficos y la lista entera del analisis corrido');
    ok(JSON.stringify(R.bFila) === '[2,true]' && /^1 de 7/.test(bt.kpis[0]) && bt.filas === 1 && /Estado: Se tocan/.test(bt.chips),
       'B2. pulsar una fila del dashboard lleva al caso en el modelo (con su regla); pulsar «Se tocan» filtra el dashboard');
    const est = R.estAud || [];
    ok(/3 captura\(s\)/.test(R.bTxt || '') && R.tAud != null && /HTML listo, con 3 captura/.test(est[0] || '') && est[1] === 3 && est[2] === false && bc.caps >= 1 && /^auditor-de-diseno-bandejas-.*\.html$/.test(R.nomB || ''),
       'B3. «Exportar HTML» con los 3 primeros casos: toma sus capturas (y deja el modelo como estaba), las muestra en el dashboard y baja el archivo');
    const d0 = R.c0 || {}, dc = R.cCap || {}, ct = R.cTit || [];
    ok(d0.kpis[0] === '7' && d0.filas === 7 && d0.caps === 3 && /^3 de 7/.test(dc.kpis[0]) && dc.filas === 3 && dc.caps === 3 && /Separación entre bandejas/.test(ct[0]) && /Nº 1 · Se tocan · 0\.000 m/.test(ct[1]) && ct[2] === 'Eléctrica' && ct[3] && !(R.errB || []).length,
       'B4. el HTML del auditor, abierto sin el visor: los 7 casos, las 3 capturas (cada una con su estado y su medida), la lectura, y se filtra igual');
    ok(!(R.err || []).length, 'sin errores de JavaScript' + ((R.err || []).length ? ': ' + R.err.join(' | ').slice(0, 600) : ''));
  }
  cierra();
  fin();
})();
